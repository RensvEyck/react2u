import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { brancheLabel, faseLabel, FASE_UIT_SELLBIRD, INTENT_LABELS, POSITIEVE_INTENTS, type Fase } from "./acquisitie";

/**
 * Sellbird-webhooks: de handtekening en wat een event betekent.
 *
 * Geschreven naar het protocol in Sellbird's docs/events.md (api_version
 * 2026-11-22), niet naar zijn code: Sellbird valt onder AGPL-3.0, en de
 * koppeling loopt alleen via wat het over de lijn stuurt.
 *
 * - Header `Sellbird-Signature: t=<unix>,v1=<hex>`: v1 is HMAC-SHA256 van
 *   "<t>.<ruwe body>" met het gedeelde geheim (SELLBIRD_WEBHOOK_SECRET).
 *   Vergelijken in constante tijd, en een tijdstempel van meer dan vijf
 *   minuten oud (of in de toekomst) weigeren, zodat een onderschept verzoek
 *   niet later opnieuw af te spelen is.
 * - Header `Sellbird-Delivery`: het event-id, gelijk bij elke herhaalpoging.
 *   Het id in de body is hetzelfde; dat is wat we opslaan.
 * - Events: lead.created, reply.received, meeting.booked, stage.changed, en
 *   test.ping vanaf de knop "Send a test event". Sellbird probeert opnieuw
 *   tot hij binnen tien seconden een 2xx krijgt.
 */

export const SIGNATURE_HEADER = "sellbird-signature";

/**
 * Een Sellbird-geheim uit de omgeving, zonder witruimte eromheen. Plak je een
 * waarde in Vercel vanuit een bestand (`openssl rand -hex 32 > f`, `pbcopy < f`),
 * dan komt het regeleinde mee; Sellbird en het script gebruiken het geheim
 * zonder. Leeg of alleen witruimte telt als niet gezet.
 */
export function sellbirdGeheim(naam: "SELLBIRD_WEBHOOK_SECRET" | "SELLBIRD_SYNC_TOKEN"): string | undefined {
  return process.env[naam]?.trim() || undefined;
}
export const TOLERANTIE_SECONDEN = 300;

/** Is `header` een geldige handtekening van `body`, gemaakt met `geheim`, niet ouder dan vijf minuten? */
export function handtekeningGeldig(geheim: string, body: string, header: string | null | undefined, nu = Date.now()): boolean {
  if (!geheim || !header) return false;
  const delen = new Map<string, string>();
  for (const stuk of header.split(",")) {
    const i = stuk.indexOf("=");
    if (i > 0) delen.set(stuk.slice(0, i).trim(), stuk.slice(i + 1).trim());
  }
  const t = delen.get("t") || "";
  const v1 = delen.get("v1") || "";
  if (!/^\d{1,12}$/.test(t) || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  if (Math.abs(nu / 1000 - Number(t)) > TOLERANTIE_SECONDEN) return false;
  const verwacht = createHmac("sha256", geheim).update(`${t}.`).update(body, "utf8").digest();
  const gekregen = Buffer.from(v1, "hex");
  return gekregen.length === verwacht.length && timingSafeEqual(gekregen, verwacht);
}

/** Een handtekening maken zoals Sellbird dat doet. Voor tests en voor het testscript. */
export function onderteken(geheim: string, body: string, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac("sha256", geheim).update(`${t}.${body}`, "utf8").digest("hex")}`;
}

/** sha-256 van een e-mailadres zoals de blokkadelijst het bewaart (gelijk aan de SQL in 0068). */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase(), "utf8").digest("hex");
}

/* ---------- het event ---------- */

export type Persoon = {
  id: string;
  email: string | null;
  naam: string | null;
  functie: string | null;
  bedrijf: string | null;
  stage: string | null;
  bron: string | null;
  telefoon: string | null;
  linkedin_url: string | null;
  /** Sellbird's oordeel over het adres: verified, risky, guess of leeg. */
  email_status: string | null;
};

/** Het bedrijf zoals Sellbird het sinds 14 dec 2026 meestuurt (`data.company`). */
export type BedrijfUitSellbird = {
  naam: string | null;
  website: string | null;
  plaats: string | null;
  branche: string | null;
  telefoon: string | null;
};

export type SellbirdEvent = {
  id: string;
  type: string;
  created_at: string;
  data: Record<string, unknown>;
  persoon: Persoon | null;
  bedrijf: BedrijfUitSellbird | null;
};

const tekst = (v: unknown, max = 500): string | null => {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
};

/** Een webadres zoals het bedrijf het publiceert; alleen http(s), hooguit 200 tekens. */
const webadres = (v: unknown): string | null => {
  const s = tekst(v, 200);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? s : null;
  } catch {
    return null;
  }
};

/** Een telefoonnummer: cijfers, plus, spaties en streepjes, hooguit 40 tekens. */
const telefoonTekst = (v: unknown): string | null => {
  const s = tekst(v, 40);
  return s && /^[+\d][\d\s()./-]{5,}$/.test(s) ? s : null;
};

/** Sellbird's eigen functienamen in het Nederlands; de rest zoals de site van het bedrijf hem noemt. */
const FUNCTIES: Record<string, string> = { "general inbox": "Algemene postbus", "general inbox (sales)": "Algemene postbus (sales)" };
const functieTekst = (v: unknown): string | null => {
  const s = tekst(v, 200);
  return s ? FUNCTIES[s.toLowerCase()] ?? s : null;
};

/** "Venlo, Netherlands" wordt "Venlo": het land voegt op een Nederlands bord niets toe. */
const plaatsTekst = (v: unknown): string | null => {
  const s = tekst(v, 120);
  return s ? s.replace(/,\s*(the )?netherlands$|,\s*nederland$|,\s*nl$/i, "").trim().slice(0, 120) || null : null;
};

/** Leest de body. Null als het geen bruikbaar Sellbird-event is. */
export function leesEvent(body: string): SellbirdEvent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = tekst(r.id, 100);
  const type = tekst(r.type, 60);
  if (!id || !type) return null;
  const data = r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : {};
  const p = data.person && typeof data.person === "object" ? (data.person as Record<string, unknown>) : null;
  const pid = p ? tekst(p.id, 100) : null;
  const email = p ? tekst(p.email, 254)?.toLowerCase() ?? null : null;
  const persoon: Persoon | null = p && pid
    ? {
        id: pid,
        email: email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null,
        naam: tekst(p.name, 200),
        functie: functieTekst(p.title),
        bedrijf: tekst(p.company, 200),
        stage: tekst(p.stage, 40),
        bron: tekst(p.source, 60),
        telefoon: telefoonTekst(p.phone),
        linkedin_url: webadres(p.linkedin_url),
        email_status: tekst(p.email_status, 20),
      }
    : null;
  const c = data.company && typeof data.company === "object" ? (data.company as Record<string, unknown>) : null;
  const bedrijf: BedrijfUitSellbird | null = c
    ? {
        naam: tekst(c.name, 200),
        website: webadres(c.website) ?? (tekst(c.domain, 190) ? `https://${tekst(c.domain, 190)}` : null),
        plaats: plaatsTekst(c.location),
        branche: brancheLabel(tekst(c.industry, 200)),
        telefoon: telefoonTekst(c.phone),
      }
    : null;
  const created = tekst(r.created_at, 40);
  // Sellbird stuurt UTC zonder tijdzone ("2026-03-10T15:02:11").
  const op = created && !Number.isNaN(Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(created) ? created : `${created}Z`))
    ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(created) ? created : `${created}Z`).toISOString()
    : new Date().toISOString();
  return { id, type, created_at: op, data, persoon, bedrijf };
}

/* ---------- wat het event betekent ---------- */

export type Plan = {
  /** Wat er in de tijdlijn komt, per soort hooguit één regel. */
  activiteiten: { soort: "aangemaakt" | "antwoord" | "afspraak" | "fasewijziging" | "afmelding"; inhoud: string }[];
  /** De fase waar Sellbird de lead heen wil hebben; of het mag, beslist sellbirdMagNaar. */
  naarFase: Fase | null;
  positief: boolean;
  optOut: boolean;
  campagne: string | null;
  volgendeOpvolging: string | null;
};

/**
 * Wat een event met de lead doet. Puur: de verwerking (sellbirdVerwerken.ts)
 * zoekt de lead op en voert het uit.
 *
 * - lead.created: de lead staat erin, fase benaderd;
 * - reply.received: het antwoord in de tijdlijn. Positief (interested,
 *   accepted_offer): naar gereageerd en klaar om toe te wijzen. Afgemeld
 *   (unsubscribe): opt-out op het contact en naar afgewezen;
 * - meeting.booked: naar afspraak, met de datum als volgende opvolging;
 * - stage.changed: naar de bijbehorende fase.
 */
export function planVoor(e: SellbirdEvent): Plan {
  const plan: Plan = { activiteiten: [], naarFase: null, positief: false, optOut: false, campagne: null, volgendeOpvolging: null };
  const d = e.data;
  switch (e.type) {
    case "lead.created": {
      const via = tekst(d.found_via, 120);
      plan.activiteiten.push({ soort: "aangemaakt", inhoud: `Toegevoegd in Sellbird${via ? ` (gevonden via ${via})` : ""}.` });
      plan.naarFase = "benaderd";
      break;
    }
    case "reply.received": {
      const intent = tekst(d.intent, 40) || "";
      const label = INTENT_LABELS[intent] || intent || "onbekend";
      const antwoord = tekst(d.text, 4500);
      const extra = d.needs_you === true ? " Sellbird vraagt om een mens." : "";
      plan.activiteiten.push({ soort: "antwoord", inhoud: `Antwoord (${label}).${extra}${antwoord ? `\n\n${antwoord}` : ""}` });
      plan.campagne = tekst(d.campaign_id, 200);
      if (POSITIEVE_INTENTS.has(intent)) {
        plan.positief = true;
        plan.naarFase = "gereageerd";
      }
      if (intent === "unsubscribe") {
        plan.optOut = true;
        plan.naarFase = "afgewezen";
        plan.activiteiten.push({ soort: "afmelding", inhoud: "Afgemeld via Sellbird. Deze persoon komt niet meer in een export." });
      }
      break;
    }
    case "meeting.booked": {
      const m = d.meeting && typeof d.meeting === "object" ? (d.meeting as Record<string, unknown>) : {};
      const start = tekst(m.starts_at, 40);
      const datum = start && !Number.isNaN(Date.parse(start)) ? start.slice(0, 10) : null;
      const notitie = tekst(m.note, 500);
      plan.activiteiten.push({
        soort: "afspraak",
        inhoud: `Afspraak geboekt${datum ? ` op ${datum.split("-").reverse().join("-")}${start && start.length > 10 ? ` om ${start.slice(11, 16)}` : ""}` : " (datum nog onbekend)"}.${notitie ? ` ${notitie}` : ""}`,
      });
      plan.naarFase = "afspraak";
      plan.volgendeOpvolging = datum;
      break;
    }
    case "stage.changed": {
      const naar = FASE_UIT_SELLBIRD[tekst(d.to, 40) || ""] ?? null;
      plan.naarFase = naar;
      break;
    }
  }
  return plan;
}

/** De toelichting bij een fasewijziging door Sellbird. */
export function sellbirdToelichting(e: SellbirdEvent): string {
  if (e.type !== "stage.changed") return "Sellbird";
  const door = tekst(e.data.by, 40);
  const reden = tekst(e.data.reason, 200);
  return ["Sellbird", door && door !== "sellbird" ? `door ${door}` : null, reden].filter(Boolean).join(", ");
}

export { faseLabel };
