/**
 * Het bedrijfsartsencollectief (december 2026, docs/adr/0006-bedrijfsartsencollectief.md):
 * React2u als gecertificeerde ruggengraat voor zelfstandige bedrijfsartsen, met
 * twee pagina's op de site:
 *
 * - /snel-een-bedrijfsarts, voor werkgevers: de belofte "binnen vijf werkdagen
 *   bij de bedrijfsarts", met de openbaar gemeten wachttijd;
 * - /zelfstandig-bedrijfsarts, voor bedrijfsartsen: wat je houdt, wat wij doen,
 *   en het kennismaakformulier.
 *
 * Hier staan de keuzes van dat formulier (de server neemt alleen deze aan) en
 * de instelling `belofte` uit site_settings: de gemeten wachttijd die het team
 * elke maand bijwerkt onder Instellingen. Zie CONTEXT.md, *Bedrijfsartsencollectief*.
 */

/** Waar de bedrijfsarts nu staat; de eerste keuze is de doelgroep van de pagina. */
export const BEDRIJFSARTS_SITUATIES = [
  "Zelfstandig bedrijfsarts",
  "Bedrijfsarts in loondienst",
  "In opleiding tot bedrijfsarts (aios)",
  "Anders",
] as const;

/** De regio waar de bedrijfsarts spreekuren kan doen. Eindhoven en omgeving eerst: daar start de pilot. */
export const BEDRIJFSARTS_REGIOS = [
  "Zuidoost-Brabant",
  "Noord-Brabant, overig",
  "Limburg",
  "Gelderland",
  "Utrecht",
  "Zuid-Holland",
  "Noord-Holland",
  "Elders in Nederland",
  "Alleen online",
] as const;

/** Hoeveel de bedrijfsarts beschikbaar wil zijn; één vaste dag per week is het minimum waar een werkgever op kan rekenen. */
export const BEDRIJFSARTS_BESCHIKBAARHEID = [
  "Eén dag per week",
  "Twee dagen per week",
  "Drie dagen of meer",
  "Nog niet bekend",
] as const;

/** De belofte zelf, in werkdagen; staat op de pagina en in de meter. */
export const BELOFTE_WERKDAGEN = 5;

/**
 * De gemeten wachttijd (site_settings, sleutel `belofte`). Alle velden zijn
 * tekst zoals het team ze intypt; leeg betekent: nog geen meting. De pagina
 * toont dan de belofte zonder meting, met de regel dat de eerste meting volgt.
 */
export type BelofteSettings = {
  /** Gemiddeld aantal werkdagen tot het eerste spreekuur, bijvoorbeeld "3,4". */
  wachttijd: string;
  /** Over welke periode, bijvoorbeeld "november 2026". */
  periode: string;
  /** Over hoeveel eerste spreekuren het gemiddelde gaat, bijvoorbeeld "27". */
  aantal: string;
};

const tekst = (v: unknown, max = 60) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function normalizeBelofte(value: unknown): BelofteSettings {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  // Een wachttijd is een getal met hooguit één decimaal, met komma of punt; iets anders telt als geen meting.
  const ruw = tekst(v.wachttijd, 10).replace(".", ",");
  const wachttijd = /^\d{1,2}(,\d)?$/.test(ruw) ? ruw : "";
  const aantal = /^\d{1,5}$/.test(tekst(v.aantal, 10)) ? tekst(v.aantal, 10) : "";
  return { wachttijd, periode: tekst(v.periode), aantal };
}

/** Is er een meting om te tonen? Een wachttijd zonder periode zegt een lezer niets. */
export function heeftMeting(b: BelofteSettings): boolean {
  return Boolean(b.wachttijd && b.periode);
}

/** De gemeten wachttijd als getal, voor de meter; null zonder meting. */
export function wachttijdGetal(b: BelofteSettings): number | null {
  if (!b.wachttijd) return null;
  const n = Number(b.wachttijd.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Of de meting binnen de belofte valt. */
export function binnenBelofte(b: BelofteSettings): boolean | null {
  const n = wachttijdGetal(b);
  return n === null ? null : n <= BELOFTE_WERKDAGEN;
}
