/**
 * De salesmail (api/cron/klantenbord, naast de ochtendmail): elke werkdag om
 * zeven uur één mail aan sales@react2u.nl met de stand van zaken en de leads.
 * Waar de ochtendmail per collega zegt wat hij of zij vandaag moet doen, is
 * dit het overzicht voor het gedeelde postvak: hoeveel werkgevers er in elke
 * kolom van het bord staan en wat er schoof, wat er via de site binnenkwam,
 * wie er op de site rondkeek, wat klanten deden en wat er opgevolgd moet
 * worden (Rens, 11 dec 2026: "zorg voor mailing in de ochtend van de stand
 * van zaken en leads naar sales@react2u.nl").
 *
 * Puur: de cron haalt de rijen op en verstuurt (lib/mail.ts `sendSalesmail`),
 * dit bepaalt de inhoud. In tegenstelling tot de ochtendmail gaat deze ook op
 * een rustige dag: "niets nieuws" is ook een stand van zaken.
 *
 * Het venster is "sinds de vorige mail": 24 uur, en op maandag 72 uur, zodat
 * wat vrijdag na zevenen en in het weekend binnenkwam niet verdwijnt.
 */

import { werkgeverTelling } from "./concern";
import { herkomstLabel } from "./herkomst";
import { interesseNaastFormulier, type InteresseSignaal } from "./interesse";
import { KLANT_STATUS, statusInfo, type Gesprek, type Klant, type KlantStatus } from "./klanten";
import { actieRegels, belRegel, kaartHref, klantRegels, opvolgRegels, type OchtendDeel, type OchtendRegel } from "./ochtendmail";
import { waardeTekst, type Signaal, type Verkoopcijfers } from "./opvolgen";
import type { ContactMessage } from "./types";
import type { Level } from "./companies";

const UUR = 3_600_000;
const TZ = "Europe/Amsterdam";

/* ---------- het venster ---------- */

/** De weekdag in Nederland, 0 = zondag. */
function weekdagNL(nu: Date): number {
  const d = nu.toLocaleDateString("sv-SE", { timeZone: TZ });
  return new Date(`${d}T12:00:00Z`).getUTCDay();
}

/**
 * Sinds wanneer de mail telt: de vorige werkdag om dezelfde tijd. Op maandag
 * is dat vrijdag, dus 72 uur; anders 24 uur.
 */
export function salesVenster(nu = new Date()): { sinds: string; periode: string } {
  const maandag = weekdagNL(nu) === 1;
  return {
    sinds: new Date(nu.getTime() - (maandag ? 72 : 24) * UUR).toISOString(),
    periode: maandag ? "sinds vrijdagochtend" : "sinds gisterochtend",
  };
}

/** "vandaag 06:40", "gisteren 14:32", "vrijdag 16:05" of "3 dec 10:00", in Nederlandse tijd. */
export function momentTekst(iso: string, nu = new Date()): string {
  const dag = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
  const t = new Date(iso);
  const tijd = t.toLocaleTimeString("nl-NL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  const verschil = Math.round((Date.parse(`${dag(nu)}T00:00:00Z`) - Date.parse(`${dag(t)}T00:00:00Z`)) / (24 * UUR));
  if (verschil === 0) return `vandaag ${tijd}`;
  if (verschil === 1) return `gisteren ${tijd}`;
  if (verschil > 1 && verschil < 7) return `${t.toLocaleDateString("nl-NL", { timeZone: TZ, weekday: "long" })} ${tijd}`;
  return `${t.toLocaleDateString("nl-NL", { timeZone: TZ, day: "numeric", month: "short" }).replace(".", "")} ${tijd}`;
}

/** "rens@react2u.nl" → "Rens", "cindy.faro@…" → "Cindy"; "automatisch" blijft "automatisch". */
export function voornaamUit(door: string | null | undefined): string | null {
  if (!door) return null;
  if (!door.includes("@")) return door;
  const eerste = door.split("@")[0].split(/[._-]/)[0];
  return eerste ? eerste[0].toUpperCase() + eerste.slice(1) : null;
}

/* ---------- aanvragen via de site ---------- */

export type BerichtKern = Pick<ContactMessage, "id" | "name" | "email" | "phone" | "subject" | "message" | "created_at" | "herkomst" | "partner_code">;

export type AanvraagSoort = "offerte" | "terugbel" | "contact" | "checklist" | "partner";

export type Aanvraag = { soort: AanvraagSoort; label: string; bedrijf: string | null; detail: string | null };

/** Volgorde in de mail: wie om een offerte vraagt eerst, een checklistdownload en een partneraanmelding achteraan. */
const VOLGORDE: AanvraagSoort[] = ["offerte", "terugbel", "contact", "checklist", "partner"];

const kort = (s: string, max: number) => {
  const plat = s.replace(/\s+/g, " ").trim();
  return plat.length > max ? `${plat.slice(0, max - 1).trimEnd()}…` : plat;
};

/**
 * Wat een bericht in het Postvak IN is, aan het onderwerp dat de formulieren
 * zetten (app/(site)/actions.ts). Een bedrijfsarts die wil kennismaken is geen
 * lead voor sales en valt weg.
 */
export function leesAanvraag(m: Pick<BerichtKern, "subject" | "message">): Aanvraag | null {
  const onderwerp = (m.subject || "").trim();
  const veld = (naam: string) => m.message.match(new RegExp(`^${naam}: (.+)$`, "m"))?.[1].trim() || null;
  if (/^bedrijfsarts wil kennismaken/i.test(onderwerp)) return null;
  // "Offerteaanvraag: Recover" sinds de pakketten; oudere berichten zonder dubbele punt ("Offerteaanvraag verzuimbegeleiding").
  if (/^offerteaanvraag\b/i.test(onderwerp)) {
    const medewerkers = veld("Aantal medewerkers");
    const pakket = onderwerp.replace(/^offerteaanvraag\b[:\s]*/i, "") || veld("Aansluiting");
    return {
      soort: "offerte",
      label: "Vroeg een offerte aan",
      bedrijf: veld("Bedrijf"),
      detail: [pakket, medewerkers ? `${medewerkers} medewerkers` : ""].filter(Boolean).join(", ") || null,
    };
  }
  if (onderwerp === "Terugbelverzoek") {
    const wanneer = veld("Wanneer");
    return { soort: "terugbel", label: "Wil teruggebeld worden", bedrijf: veld("Bedrijf"), detail: wanneer ? wanneer.toLowerCase() : null };
  }
  if (onderwerp === "Checklist poortwachterdossier") return { soort: "checklist", label: "Downloadde de checklist poortwachterdossier", bedrijf: veld("Bedrijf"), detail: null };
  if (/^partneraanmelding:/i.test(onderwerp)) return { soort: "partner", label: "Wil partner worden", bedrijf: veld("Kantoor"), detail: veld("Soort kantoor") };
  const tekst = kort(m.message, 110);
  return { soort: "contact", label: "Stuurde een bericht", bedrijf: veld("Bedrijf"), detail: [onderwerp, tekst ? `“${tekst}”` : ""].filter(Boolean).join(": ") || null };
}

/* ---------- de bellijst en het sitebezoek ---------- */

export type NieuweLead = { id: string; source: string | null; created_at: string };

/** Een herkend bedrijf op de site (lib/companies.ts `summarize`), wat de mail ervan nodig heeft. */
export type SiteBedrijf = { key: string; name: string; lastSeen: string; views: number; level: Level; value: number; signals: string[]; hint: string | null; ignored: boolean; sleutel: string };

/* ---------- de mail ---------- */

export type SalesInvoer = {
  klanten: Klant[];
  /** Regels in de tijdlijn met soort `status` sinds het begin van het venster ("Van offerte uit naar akkoord (…)"). */
  verschoven: Gesprek[];
  /** Systeemregels in het venster waar de klant zelf iets deed (zoals de ochtendmail ze leest). */
  klantdeed: Gesprek[];
  signalen: Signaal[];
  /** Null als de verkoopcijfers niet op te halen waren. */
  cijfers: Verkoopcijfers | null;
  berichten: BerichtKern[];
  /** Per bericht-id: wat de afzender die dag op de site bekeek (lib/interesseDb.ts); zonder staat er niets bij. */
  interesse?: Record<string, InteresseSignaal[]>;
  nieuweLeads: NieuweLead[];
  bellijst?: { beloofd: number; voorraad: number } | null;
  opSite: SiteBedrijf[];
  vandaag: string;
  sinds: string;
  periode: string;
  basis: string;
  nu?: Date;
};

export type Kpi = { label: string; waarde: string; sub: string | null; nadruk?: boolean };

export type TrechterStap = { key: KlantStatus; label: string; aantal: number; verschil: number; kleur: string; achter: string };

export type Salesmail = {
  onderwerp: string;
  preheader: string;
  intro: string;
  kpis: Kpi[];
  trechter: TrechterStap[];
  /** Kaarten en werkgevers in het bord, voor onder de trechter ("41 werkgevers, 3 inactief"). */
  bordTekst: string;
  delen: OchtendDeel[];
  nieuweLeads: number;
};

/** Hoeveel regels een deel hooguit krijgt; de rest staat achter de link. */
const MAX = 8;

function deel(kop: string, regels: OchtendRegel[], meer?: { href: string; tekst: (n: number) => string }): OchtendDeel | null {
  if (!regels.length) return null;
  const over = regels.length - MAX;
  return { kop, regels: regels.slice(0, MAX), ...(over > 0 && meer ? { meer: { tekst: meer.tekst(over), href: meer.href } } : {}) };
}

const meervoud = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

/** De kolommen waar een nieuwe kaart een lead is: nog niets getekend. */
const LEAD_KOLOMMEN: KlantStatus[] = ["lead", "gesprek", "offerte"];

const LABEL_NAAR_STATUS = new Map(KLANT_STATUS.map((s) => [s.label.toLowerCase(), s.key]));

/** "Van offerte uit naar akkoord (offerte 2026-0012 getekend)" → van, naar en de reden. */
export function leesVerschuiving(tekst: string): { van: KlantStatus; naar: KlantStatus; reden: string | null } | null {
  const m = tekst.match(/^Van (.+?) naar (.+?)(?: \((.+)\))?$/);
  if (!m) return null;
  const van = LABEL_NAAR_STATUS.get(m[1].toLowerCase());
  const naar = LABEL_NAAR_STATUS.get(m[2].toLowerCase());
  return van && naar ? { van, naar, reden: m[3] || null } : null;
}

/** "Bekeek ook de prijzen" midden in een regel: "bekeek ook de prijzen". */
const kleineLetter = (zin: string | null): string => (zin ? zin[0].toLowerCase() + zin.slice(1) : "");

export function salesmail(i: SalesInvoer): Salesmail {
  const nu = i.nu || new Date();
  const perId = new Map(i.klanten.map((k) => [k.id, k]));
  const perSleutel = new Map(i.klanten.filter((k) => !k.hoofd_id).map((k) => [k.sleutel, k]));

  // Nieuwe leads: wat via de site binnenkwam, en de kaarten die er op het bord bij kwamen.
  const aanvragen = i.berichten
    .filter((m) => m.created_at >= i.sinds)
    .map((m) => ({ m, a: leesAanvraag(m) }))
    .filter((x): x is { m: BerichtKern; a: Aanvraag } => Boolean(x.a))
    .sort((x, y) => VOLGORDE.indexOf(x.a.soort) - VOLGORDE.indexOf(y.a.soort) || y.m.created_at.localeCompare(x.m.created_at));
  const aanvraagRegels: OchtendRegel[] = aanvragen.map(({ m, a }) => ({
    bedrijf: a.bedrijf || m.name,
    tekst: a.bedrijf ? `${a.label} · ${m.name}` : a.label,
    sub: [
      a.detail,
      kleineLetter(interesseNaastFormulier(i.interesse?.[m.id] || [])),
      herkomstLabel(m.herkomst) ? `via ${herkomstLabel(m.herkomst)}` : "",
      m.partner_code ? `partnercode ${m.partner_code}` : "",
      m.phone || m.email,
      momentTekst(m.created_at, nu),
    ].filter(Boolean).join(" · "),
    href: `${i.basis}/admin/postvak-in#bericht-${m.id}`,
  }));
  // Een kaart die er in het venster bij kwam. Alleen in lead, gesprek of offerte is dat een nieuwe lead;
  // maakt een module hem meteen als akkoord, inrichten of klant aan (een getekend contract, een partner
  // die een klant aanbrengt), dan staat hij bij wat er op het bord schoof.
  const nieuwOpBord = i.klanten
    .filter((k) => k.created_at >= i.sinds && k.status !== "inactief")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const isNieuw = new Set(nieuwOpBord.map((k) => k.id));
  const herkomstEnZo = (k: Klant) => [k.bron, herkomstLabel(k.herkomst) ? `via ${herkomstLabel(k.herkomst)}` : "", k.eigenaar, momentTekst(k.created_at, nu)].filter(Boolean).join(" · ") || null;
  const bordRegels: OchtendRegel[] = nieuwOpBord.filter((k) => LEAD_KOLOMMEN.includes(k.status)).map((k) => ({
    bedrijf: k.bedrijf,
    tekst: `Nieuw op het bord, kolom ${statusInfo(k.status).label}`,
    sub: herkomstEnZo(k),
    href: kaartHref(i.basis, k),
  }));
  const belNieuw = i.nieuweLeads.filter((l) => l.created_at >= i.sinds);
  const perBron = new Map<string, number>();
  for (const l of belNieuw) {
    const bron = (l.source || "").trim() || "zonder bron";
    perBron.set(bron, (perBron.get(bron) || 0) + 1);
  }
  const belNieuwRegel: OchtendRegel | null = belNieuw.length
    ? {
        bedrijf: `${meervoud(belNieuw.length, "nieuw adres", "nieuwe adressen")} op de bellijst`,
        tekst: [...perBron.entries()].sort((a, b) => b[1] - a[1]).map(([bron, n]) => `${n} ${bron}`).join(" · "),
        sub: null,
        href: `${i.basis}/admin/bellijst`,
      }
    : null;
  const nieuweLeads = aanvraagRegels.length + bordRegels.length;

  // Verschoven op het bord: handmatig of door een module, nieuwste eerst. Het verschil per kolom telt
  // werkgevers zoals het bord (geen bv's) en een nieuwe kaart één keer, in de kolom waar hij nu staat.
  const verschil: Record<KlantStatus, number> = { lead: 0, gesprek: 0, offerte: 0, akkoord: 0, inrichten: 0, klant: 0, inactief: 0 };
  const schuif: { at: string; regel: OchtendRegel }[] = [];
  for (const g of i.verschoven.filter((g) => g.created_at >= i.sinds)) {
    const k = perId.get(g.klant_id);
    const v = leesVerschuiving(g.tekst);
    if (!k || !v) continue;
    if (!k.hoofd_id && !isNieuw.has(k.id)) {
      verschil[v.van]--;
      verschil[v.naar]++;
    }
    schuif.push({
      at: g.created_at,
      regel: {
        bedrijf: k.bedrijf,
        tekst: `${statusInfo(v.van).label} → ${statusInfo(v.naar).label}`,
        sub: [v.reden, voornaamUit(g.door), momentTekst(g.created_at, nu)].filter(Boolean).join(" · "),
        href: kaartHref(i.basis, k),
      },
    });
  }
  for (const k of nieuwOpBord) {
    if (!k.hoofd_id) verschil[k.status]++;
    if (!LEAD_KOLOMMEN.includes(k.status)) {
      schuif.push({ at: k.created_at, regel: { bedrijf: k.bedrijf, tekst: `Nieuw → ${statusInfo(k.status).label}`, sub: herkomstEnZo(k), href: kaartHref(i.basis, k) } });
    }
  }
  const schuifRegels = schuif.sort((a, b) => b.at.localeCompare(a.at)).map((x) => x.regel);

  // Herkend op de site: warm of lauw, nog geen klant, geen sollicitant of werknemer van een klant.
  const siteRegels: OchtendRegel[] = i.opSite
    .filter((b) => !b.ignored && !b.hint && b.level !== "koud" && b.lastSeen >= i.sinds)
    .map((b) => ({ b, k: perSleutel.get(b.sleutel) || null }))
    .filter(({ k }) => !k || !["akkoord", "inrichten", "klant"].includes(k.status))
    .sort((x, y) => y.b.value - x.b.value)
    .slice(0, 6)
    .map(({ b, k }) => ({
      bedrijf: k?.bedrijf || b.name,
      tekst: k ? `Op de site, staat op het bord in de kolom ${statusInfo(k.status).label}` : "Op de site, nog niet op het bord",
      sub: [b.level === "warm" ? "warm" : "lauw", ...b.signals.filter((s) => s !== "recent"), meervoud(b.views, "pagina", "pagina's"), `laatst ${momentTekst(b.lastSeen, nu)}`].join(" · "),
      href: k ? kaartHref(i.basis, k) : `${i.basis}/admin/bezoek/bedrijven`,
    }));

  const acties = actieRegels(i.klanten, i.vandaag, i.basis);
  const teLaat = acties.filter((a) => a.teLaat).length;
  const klantdeed = klantRegels(i.klantdeed.filter((g) => g.created_at >= i.sinds), i.klanten, i.basis);
  const opvolgen = opvolgRegels(i.signalen, i.basis);
  const bel = belRegel(i.bellijst, i.basis);

  const delen = [
    deel("Nieuwe leads", [...aanvraagRegels, ...bordRegels, ...(belNieuwRegel ? [belNieuwRegel] : [])], { href: `${i.basis}/admin/postvak-in`, tekst: (n) => `En nog ${n} in het Postvak IN en op het bord` }),
    deel("Verschoven op het bord", schuifRegels, { href: `${i.basis}/admin/klantenbord`, tekst: (n) => `En nog ${n} op het bord` }),
    deel("Wat klanten deden", klantdeed, { href: `${i.basis}/admin/klantenbord`, tekst: (n) => `En nog ${n} in de tijdlijnen` }),
    deel("Op de site gezien", siteRegels),
    deel("Opvolgen volgens de modules", opvolgen),
    deel(teLaat ? "Te laat en vandaag" : "Vandaag", acties.map((a) => a.regel), { href: `${i.basis}/admin/klantenbord/vandaag`, tekst: (n) => `En nog ${n} in de werkrij` }),
    deel("Bellijst", bel ? [bel] : []),
  ].filter((d): d is OchtendDeel => Boolean(d));

  // Het bord: werkgevers per kolom (een concern telt één keer), met wat er in het venster bij kwam of af ging.
  const t = werkgeverTelling(i.klanten);
  const trechter: TrechterStap[] = KLANT_STATUS.filter((s) => s.key !== "inactief").map((s) => ({
    key: s.key, label: s.label, aantal: t[s.key], verschil: verschil[s.key], kleur: s.kleur, achter: s.achter,
  }));
  const actief = t.werkgevers - t.inactief;
  const bordTekst = [meervoud(actief, "werkgever", "werkgevers") + " op het bord", t.inactief ? `${t.inactief} inactief` : ""].filter(Boolean).join(", ");

  const c = i.cijfers;
  const bronnen = [aanvraagRegels.length ? `${aanvraagRegels.length} via de site` : "", bordRegels.length ? `${bordRegels.length} op het bord` : ""].filter(Boolean).join(" · ");
  const kpis: Kpi[] = [
    { label: "Nieuwe leads", waarde: String(nieuweLeads), sub: bronnen || i.periode },
    { label: "Offertes open", waarde: c ? String(c.open.aantal) : "–", sub: c ? waardeTekst(c.open) || (c.open.bekeken ? `${c.open.bekeken} bekeken` : null) : null },
    { label: "Getekend, 30 dagen", waarde: c ? String(c.getekend30.aantal) : "–", sub: c ? waardeTekst(c.getekend30) : null },
    { label: "Acties vandaag", waarde: String(acties.length), sub: teLaat ? `${teLaat} te laat` : "niets te laat", nadruk: teLaat > 0 },
  ];

  const dag = nu.toLocaleDateString("nl-NL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  const onderwerp = [
    `Stand van zaken ${dag}`,
    nieuweLeads ? meervoud(nieuweLeads, "nieuwe lead", "nieuwe leads") : "geen nieuwe leads",
    c ? meervoud(c.open.aantal, "offerte open", "offertes open") : "",
    teLaat ? `${teLaat} te laat` : "",
  ].filter(Boolean).join(", ").replace(/^(Stand van zaken [^,]+), /, "$1: ");

  const hoogtepunten = [
    ...aanvraagRegels.slice(0, 2).map((r) => `${r.bedrijf}: ${r.tekst.split(" · ")[0].toLowerCase()}`),
    ...schuifRegels.filter((r) => /→ (Akkoord|Klant)$/.test(r.tekst)).slice(0, 2).map((r) => `${r.bedrijf} naar ${r.tekst.split("→ ")[1].toLowerCase()}`),
    ...klantdeed.slice(0, 1).map((r) => r.tekst),
  ];
  const preheader = hoogtepunten.length ? hoogtepunten.join(" · ") : `Het bord, de leads en wat er opgevolgd moet worden, ${i.periode}.`;
  const intro = `De stand van zaken op het klantenbord en wat er ${i.periode} binnenkwam. Klik op een regel om er meteen naartoe te gaan.`;

  return { onderwerp, preheader, intro, kpis, trechter, bordTekst, delen, nieuweLeads };
}
