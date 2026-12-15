/**
 * De bellijst in de werkrij (/admin/klantenbord/vandaag): welke leads van de
 * bellijst vandaag aan de beurt zijn, in een portie die je op een dag wegwerkt.
 * Puur: de pagina haalt de leads en de kaarten van het bord op, dit kiest en
 * ordent. Rens, 1 dec 2026: "bouw de bellijst", nadat bleek dat er ruim
 * driehonderd leads met een terugbelafspraak lagen die niemand zag.
 *
 * Wie beloofde terug te bellen staat altijd in de rij (de datum is vandaag of
 * hoogstens een week voorbij); de rest is voorraad en komt in porties van tien:
 * eerst de afspraken van het afgelopen kwartaal (het warmst), dan de adressen
 * die nog nooit gebeld zijn, dan oudere afspraken, dan wie niet opnam. Een
 * datum in de toekomst wacht; een lead van een bedrijf dat al op het bord
 * staat doet niet mee, want dan stuurt de kaart het contact.
 */

import { isHerkomst, type Herkomst } from "./herkomst";
import { bedrijfSleutel, dagenTussen, relatief, vandaagNL, type Klant } from "./klanten";
import { datumLang } from "./offertes";
import type { Lead } from "./types";
import type { InteresseSignaal } from "./interesse";
import { morgen, type WerkToon } from "./werkrij";

/** Wat de keuze en de volgorde nodig hebben; de teller op het bord haalt niet meer op. */
export type LeadKern = Pick<Lead, "id" | "name" | "company" | "status" | "follow_up_on" | "last_called_at" | "source" | "created_at">;
/** Wat een rij in de werkrij laat zien. */
export type LeadRij = LeadKern & Pick<Lead, "phone" | "email" | "notes">;

export type BelGroep = "beloofd" | "te_laat" | "nieuw" | "opnieuw";

export type BelRij<T extends LeadKern = LeadKern> = {
  lead: T;
  groep: BelGroep;
  /** Lager staat hoger; de beloften eerst, dan de voorraad in volgorde van warmte. */
  rang: number;
  tekst: string;
  details: string | null;
  toon: WerkToon;
  /** Interesse (lib/interesse.ts): welke sleutelpagina's deze lead bekeek; de pagina vult het voor de rijen die ze toont. */
  interesse?: InteresseSignaal[];
};

/** Zoveel dagen na de afgesproken datum telt een terugbelafspraak nog als belofte; daarna is het voorraad. */
export const BELOOFD_DAGEN = 7;
/** Een afspraak van het afgelopen kwartaal gaat vóór de nieuwe adressen; een oudere erna. */
export const KWARTAAL_DAGEN = 90;
/** Zoveel uit de voorraad per keer. */
export const PORTIE = 10;
export const PORTIE_MAX = 200;

export const GROEP_LABEL: Record<BelGroep, string> = { beloofd: "Beloofd", te_laat: "Te laat", nieuw: "Nieuw", opnieuw: "Opnieuw" };

const AFGEHANDELD = new Set<string>(["gebeld", "klant", "geen_interesse"]);

/** De dag (in Nederland) van een tijdstip, als 2026-12-01. */
const dagVan = (iso: string): string => vandaagNL(new Date(iso));

/** In welke groep valt deze lead vandaag; null als hij niet aan de beurt is (afgehandeld, of de datum ligt in de toekomst). */
export function belGroep(l: Pick<LeadKern, "status" | "follow_up_on" | "last_called_at">, vandaag: string): BelGroep | null {
  if (AFGEHANDELD.has(l.status)) return null;
  if (l.follow_up_on) {
    const d = dagenTussen(l.follow_up_on, vandaag);
    if (d < 0) return null;
    return d <= BELOOFD_DAGEN ? "beloofd" : "te_laat";
  }
  if (l.status === "te_bellen") return l.last_called_at ? "opnieuw" : "nieuw";
  if (l.status === "niet_bereikt") return "opnieuw";
  // Terugbellen zonder datum: er is niets om op te wachten.
  return "beloofd";
}

function rang(groep: BelGroep, l: Pick<LeadKern, "follow_up_on">, vandaag: string): number {
  if (groep === "beloofd") return 0;
  if (groep === "te_laat") return dagenTussen(l.follow_up_on!, vandaag) <= KWARTAAL_DAGEN ? 1 : 3;
  if (groep === "nieuw") return 2;
  return 4;
}

const samen = (...delen: (string | null | undefined)[]): string | null => delen.filter(Boolean).join(" · ") || null;

function omschrijf(l: LeadKern, groep: BelGroep, vandaag: string): Pick<BelRij, "tekst" | "details" | "toon"> {
  const via = l.source ? `via ${l.source}` : null;
  if (groep === "beloofd") {
    const wanneer = l.follow_up_on ? relatief(l.follow_up_on, vandaag) : null;
    const gepland = !wanneer ? null : wanneer === "vandaag" ? "vandaag" : `was afgesproken ${wanneer}`;
    if (l.status === "niet_bereikt") {
      return { tekst: `Opnieuw proberen${gepland ? ` (${gepland})` : ""}`, details: samen(l.last_called_at ? `niet bereikt ${relatief(dagVan(l.last_called_at), vandaag)}` : null, via), toon: "warm" };
    }
    if (l.status === "te_bellen") return { tekst: `Gepland: ${gepland || "bellen"}`, details: samen(l.last_called_at ? null : "nog niet gebeld", via), toon: "warm" };
    return { tekst: gepland ? `Terugbellen ${gepland}` : "Vroeg om teruggebeld te worden", details: via, toon: "warm" };
  }
  if (groep === "te_laat") {
    const d = dagenTussen(l.follow_up_on!, vandaag);
    const hoeLang = d >= 60 ? `${Math.round(d / 30)} maanden te laat` : `${Math.round(d / 7)} ${Math.round(d / 7) === 1 ? "week" : "weken"} te laat`;
    return { tekst: `Terugbellen stond op ${datumLang(l.follow_up_on!)}`, details: samen(hoeLang, via), toon: "let-op" };
  }
  if (groep === "nieuw") return { tekst: "Nieuw op de bellijst", details: samen("nog niet gebeld", via), toon: "info" };
  return { tekst: "Niet bereikt, opnieuw proberen", details: samen(l.last_called_at ? `laatst geprobeerd ${datumLang(dagVan(l.last_called_at))}` : null, via), toon: "info" };
}

const naam = (l: LeadKern) => l.company || l.name || "";

function vergelijk(a: BelRij, b: BelRij): number {
  if (a.rang !== b.rang) return a.rang - b.rang;
  const x = a.lead;
  const y = b.lead;
  switch (a.groep) {
    case "beloofd":
      // De oudste belofte binnen de week eerst: die wacht het langst.
      if ((x.follow_up_on || "") !== (y.follow_up_on || "")) return (x.follow_up_on || "").localeCompare(y.follow_up_on || "");
      break;
    case "te_laat":
      // De minst oude afspraak eerst: die is het warmst.
      if ((x.follow_up_on || "") !== (y.follow_up_on || "")) return (y.follow_up_on || "").localeCompare(x.follow_up_on || "");
      break;
    case "nieuw":
      if (x.created_at !== y.created_at) return x.created_at.localeCompare(y.created_at);
      break;
    case "opnieuw":
      if ((x.last_called_at || "") !== (y.last_called_at || "")) return (y.last_called_at || "").localeCompare(x.last_called_at || "");
      break;
  }
  return naam(x).localeCompare(naam(y), "nl", { numeric: true });
}

/**
 * Alle leads die vandaag aan de beurt zijn, in volgorde. Een lead van een
 * bedrijf dat al op het bord staat (dezelfde sleutel, of de kaart wijst naar
 * de lead) doet niet mee: de kaart stuurt dan het contact.
 */
export function belrij<T extends LeadKern>(leads: T[], klanten: Pick<Klant, "bedrijf" | "sleutel" | "lead_id">[], vandaag: string): BelRij<T>[] {
  const opBord = new Set<string>();
  const gekoppeld = new Set<string>();
  for (const k of klanten) {
    const s = k.sleutel || bedrijfSleutel(k.bedrijf);
    if (s) opBord.add(s);
    if (k.lead_id) gekoppeld.add(k.lead_id);
  }
  const rijen: BelRij<T>[] = [];
  for (const l of leads) {
    if (gekoppeld.has(l.id)) continue;
    const s = bedrijfSleutel(l.company);
    if (s && opBord.has(s)) continue;
    const groep = belGroep(l, vandaag);
    if (!groep) continue;
    rijen.push({ lead: l, groep, rang: rang(groep, l, vandaag), ...omschrijf(l, groep, vandaag) });
  }
  return rijen.sort(vergelijk);
}

export type BelOverzicht<T extends LeadKern = LeadKern> = {
  /** De beloften, plus een portie uit de voorraad. */
  tonen: BelRij<T>[];
  beloofd: number;
  /** Alles wat aan de beurt is maar geen belofte is. */
  voorraad: number;
  perGroep: Record<BelGroep, number>;
};

/** Hoeveel uit de voorraad: de waarde uit ?bellijst=, binnen de grenzen, standaard een portie. */
export function leesPortie(ruw: string | number | null | undefined): number {
  const n = Math.floor(Number(ruw));
  if (!Number.isFinite(n) || n < 1) return PORTIE;
  return Math.min(PORTIE_MAX, n);
}

/** De beloften altijd, en daarbovenop `portie` uit de voorraad. */
export function belPortie<T extends LeadKern>(rijen: BelRij<T>[], portie = PORTIE): BelOverzicht<T> {
  const n = leesPortie(portie);
  const perGroep: Record<BelGroep, number> = { beloofd: 0, te_laat: 0, nieuw: 0, opnieuw: 0 };
  for (const r of rijen) perGroep[r.groep]++;
  const beloofd = rijen.filter((r) => r.groep === "beloofd");
  const rest = rijen.filter((r) => r.groep !== "beloofd");
  return { tonen: [...beloofd, ...rest.slice(0, n)], beloofd: beloofd.length, voorraad: rest.length, perGroep };
}

/** De eerste woorden van de notities, voor op de rij (een witregel wordt een streep); de hele tekst staat op de bellijst. */
export function korteNotitie(notes: string | null | undefined, max = 220): string | null {
  const t = (notes || "").trim().replace(/\s*\n\s*\n\s*/g, " — ").replace(/\s+/g, " ");
  if (!t) return null;
  if (t.length <= max) return t;
  const kort = t.slice(0, max);
  const spatie = kort.lastIndexOf(" ");
  return `${(spatie > max * 0.6 ? kort.slice(0, spatie) : kort).replace(/[,;:·-]+$/, "")}…`;
}

/** Bedrijf, of de naam als er geen bedrijf is: hoe de rij en de melding de lead noemen. */
export function leadNaam(l: Pick<LeadKern, "name" | "company">): string {
  return l.company || l.name;
}

/* ---------- de uitkomst van een telefoontje ---------- */

export type BelUitkomst = "gesproken" | "niet_bereikt" | "morgen" | "geen_interesse" | "bord";
export const BEL_UITKOMSTEN: BelUitkomst[] = ["gesproken", "niet_bereikt", "morgen", "geen_interesse", "bord"];

export type BelInvoer = { uitkomst: BelUitkomst; tekst?: string | null; terugbellenOp?: string | null };
export type BelVelden = Partial<Pick<Lead, "status" | "follow_up_on" | "last_called_at" | "notes">>;

/** Een gedateerde regel bovenaan de notities: het nieuwste eerst, zodat de rij het laat zien. */
export function notitieRegel(bestaand: string | null | undefined, vandaag: string, door: string, tekst: string): string {
  const regel = `${datumLang(vandaag)} · ${door}: ${tekst.trim()}`;
  const oud = (bestaand || "").trim();
  return oud ? `${regel}\n\n${oud}` : regel;
}

const NIET_BEREIKT = /: Niet bereikt\b/g;

/** Na niet bereikt: morgen opnieuw, de tweede keer over drie dagen, daarna een week. */
export function uitstelNaNietBereikt(notes: string | null | undefined): number {
  const eerder = ((notes || "").match(NIET_BEREIKT) || []).length;
  return [1, 3, 7][Math.min(eerder, 2)];
}

/** Dagen later, als 2026-12-04. */
export function plusDagen(vandaag: string, n: number): string {
  let d = vandaag;
  for (let i = 0; i < n; i++) d = morgen(d);
  return d;
}

/**
 * Wat er in de lead verandert na een telefoontje uit de werkrij. Gesproken met
 * een datum: terugbellen op die dag; zonder datum is de lead afgehandeld
 * (gebeld). Niet bereikt komt vanzelf terug. Morgen is uitstel zonder
 * telefoontje, dus zonder "laatst gebeld". Bord: de kaart neemt het over.
 */
export function belVelden(l: Pick<Lead, "status" | "notes">, i: BelInvoer, vandaag: string, nu: Date, door: string): BelVelden {
  const tekst = (i.tekst || "").trim();
  const op = i.terugbellenOp || null;
  const gebeld = nu.toISOString();
  switch (i.uitkomst) {
    case "gesproken": {
      const regel = `Gesproken${tekst ? `: ${tekst}` : ""}${op ? `${tekst && !/[.!?]$/.test(tekst) ? "." : ""} Terugbellen op ${datumLang(op)}.` : ""}`;
      return { status: op ? "terugbellen" : "gebeld", follow_up_on: op, last_called_at: gebeld, notes: notitieRegel(l.notes, vandaag, door, regel) };
    }
    case "niet_bereikt":
      return { status: "niet_bereikt", follow_up_on: plusDagen(vandaag, uitstelNaNietBereikt(l.notes)), last_called_at: gebeld, notes: notitieRegel(l.notes, vandaag, door, "Niet bereikt") };
    case "morgen":
      return { follow_up_on: op || morgen(vandaag) };
    case "geen_interesse":
      return { status: "geen_interesse", follow_up_on: null, last_called_at: gebeld, notes: notitieRegel(l.notes, vandaag, door, `Geen interesse${tekst ? `: ${tekst}` : ""}`) };
    case "bord":
      return { status: "gebeld", follow_up_on: null, last_called_at: gebeld, notes: notitieRegel(l.notes, vandaag, door, `Op het klantenbord gezet${tekst ? `: ${tekst}` : ""}`) };
  }
}

/** Hoe de klant ons vond, afgeleid van de bron van de lead: het belbureau, of anders met de bron als toelichting. */
export function herkomstVoorLead(source: string | null | undefined): { herkomst: Herkomst; toelichting: string | null } {
  const s = (source || "").trim();
  if (/belbureau|bellijst/i.test(s)) return { herkomst: "belbureau", toelichting: s || null };
  if (isHerkomst(s)) return { herkomst: s, toelichting: null };
  return { herkomst: "anders", toelichting: s || null };
}
