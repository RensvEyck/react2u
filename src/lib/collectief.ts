/**
 * Het bedrijfsartsencollectief (december 2026, docs/adr/0006-bedrijfsartsencollectief.md):
 * React2u als gecertificeerde ruggengraat voor zelfstandige bedrijfsartsen, met
 * twee pagina's op de site:
 *
 * - /snel-een-bedrijfsarts, voor werkgevers: de belofte "binnen vijf werkdagen
 *   bij de bedrijfsarts", met de openbaar gemeten wachttijd en een rekenhulp
 *   die laat zien wat wachten kost aan tijd tot week 6;
 * - /zelfstandig-bedrijfsarts, voor bedrijfsartsen: wat je houdt, wat wij doen,
 *   een weekplanner en het kennismaakformulier.
 *
 * Hier staan de keuzes van het formulier (de server neemt alleen deze aan), de
 * instelling `belofte` uit site_settings (de gemeten wachttijd die het team elke
 * maand bijwerkt onder Instellingen, met de maanden ervoor) en het rekenwerk van
 * de twee hulpmiddelen. Alles hier is puur. Zie CONTEXT.md, *Bedrijfsartsencollectief*.
 */

import { parseDatum, termijnen, werkdagOpOfNa, isoDatum } from "./poortwachter";

/* ---------- het formulier ---------- */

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

/* ---------- de weekplanner (/zelfstandig-bedrijfsarts) ---------- */

export const WEEKDAGEN = ["ma", "di", "wo", "do", "vr"] as const;
export type Weekdag = (typeof WEEKDAGEN)[number];
export const WEEKDAG_NAAM: Record<Weekdag, string> = { ma: "Maandag", di: "Dinsdag", wo: "Woensdag", do: "Donderdag", vr: "Vrijdag" };

/** Waar een spreekuurdag plaatsvindt. */
export const PLEKKEN = ["online", "eindhoven", "locatie"] as const;
export type Plek = (typeof PLEKKEN)[number];
export const PLEK_NAAM: Record<Plek, string> = { online: "Online", eindhoven: "In Eindhoven", locatie: "Op locatie bij de werkgever" };
/** Dezelfde plekken kort, voor in een zin: "di online, do in Eindhoven". */
export const PLEK_KORT: Record<Plek, string> = { online: "online", eindhoven: "in Eindhoven", locatie: "op locatie" };

export type WeekKeuze = Partial<Record<Weekdag, Plek>>;

/** De sleutel in sessionStorage waarmee de planner zijn keuze aan het formulier doorgeeft (en de naam van het event erbij). */
export const WEEK_OPSLAG = "collectief-week";

/** "di online, do in Eindhoven": de keuze als één regel, voor het formulier en het Postvak IN. */
export function weekAlsTekst(keuze: WeekKeuze): string {
  return WEEKDAGEN.filter((d) => keuze[d]).map((d) => `${d} ${PLEK_KORT[keuze[d]!]}`).join(", ");
}

/** Hoeveel dagen, en hoeveel per plek; voor de samenvatting onder de planner. */
export function weekSamenvatting(keuze: WeekKeuze): { dagen: number; perPlek: Record<Plek, number> } {
  const perPlek: Record<Plek, number> = { online: 0, eindhoven: 0, locatie: 0 };
  let dagen = 0;
  for (const d of WEEKDAGEN) {
    const p = keuze[d];
    if (!p) continue;
    dagen += 1;
    perPlek[p] += 1;
  }
  return { dagen, perPlek };
}

/** De keuze uit sessionStorage of een formulierveld terug naar een WeekKeuze; onbekende dagen en plekken vallen weg. */
export function weekUitTekst(s: unknown): WeekKeuze {
  const keuze: WeekKeuze = {};
  if (typeof s !== "string") return keuze;
  for (const deel of s.split(",")) {
    const [dag, ...rest] = deel.trim().split(/\s+/);
    const plekTekst = rest.join(" ").toLowerCase();
    const plek = (PLEKKEN as readonly string[]).find((p) => PLEK_KORT[p as Plek].toLowerCase() === plekTekst) as Plek | undefined;
    if ((WEEKDAGEN as readonly string[]).includes(dag) && plek) keuze[dag as Weekdag] = plek;
  }
  return keuze;
}

/* ---------- de belofte en de meting ---------- */

/** De belofte zelf, in werkdagen; staat op de pagina, in de meter en in de rekenhulp. */
export const BELOFTE_WERKDAGEN = 5;

/** Eén maand uit de meting: het gemiddelde en over hoeveel eerste spreekuren het gaat. */
export type Meting = {
  /** Over welke periode, bijvoorbeeld "november 2026". */
  periode: string;
  /** Gemiddeld aantal werkdagen tot het eerste spreekuur, bijvoorbeeld "3,4". */
  wachttijd: string;
  /** Over hoeveel eerste spreekuren het gemiddelde gaat, bijvoorbeeld "27". Mag leeg zijn. */
  aantal: string;
};

/**
 * De gemeten wachttijd (site_settings, sleutel `belofte`): de laatste maand als
 * losse velden, zoals het team ze intypt, en de maanden ervoor in `geschiedenis`
 * (oudste eerst). Leeg betekent: nog geen meting; de pagina toont dan de belofte
 * zonder meting, met de regel dat de eerste meting volgt.
 */
export type BelofteSettings = Meting & { geschiedenis: Meting[] };

const tekst = (v: unknown, max = 60) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Een wachttijd is een getal met hooguit één decimaal, met komma of punt; iets anders telt als geen meting. */
function normWachttijd(v: unknown): string {
  const ruw = tekst(v, 10).replace(".", ",");
  return /^\d{1,2}(,\d)?$/.test(ruw) ? ruw : "";
}

function normAantal(v: unknown): string {
  const ruw = tekst(v, 10);
  return /^\d{1,5}$/.test(ruw) ? ruw : "";
}

function normMeting(v: unknown): Meting {
  const m = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { periode: tekst(m.periode), wachttijd: normWachttijd(m.wachttijd), aantal: normAantal(m.aantal) };
}

/** Hoeveel maanden we bewaren. */
export const GESCHIEDENIS_MAX = 24;

export function normalizeBelofte(value: unknown): BelofteSettings {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const geschiedenis = (Array.isArray(v.geschiedenis) ? v.geschiedenis : [])
    .map(normMeting)
    .filter((m) => m.periode && m.wachttijd)
    .slice(-GESCHIEDENIS_MAX);
  return { ...normMeting(v), geschiedenis };
}

/** Is er een meting om te tonen? Een wachttijd zonder periode zegt een lezer niets. */
export function heeftMeting(b: Meting): boolean {
  return Boolean(b.wachttijd && b.periode);
}

/** De gemeten wachttijd als getal, voor de meter; null zonder meting. */
export function wachttijdGetal(b: Pick<Meting, "wachttijd">): number | null {
  if (!b.wachttijd) return null;
  const n = Number(b.wachttijd.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Of de meting binnen de belofte valt. */
export function binnenBelofte(b: Pick<Meting, "wachttijd">): boolean | null {
  const n = wachttijdGetal(b);
  return n === null ? null : n <= BELOFTE_WERKDAGEN;
}

/**
 * Een nieuwe maand opslaan: de huidige meting schuift naar de geschiedenis als
 * de periode verandert (en niet al in de geschiedenis staat), zodat de pagina de
 * maanden ervoor kan tonen. Dezelfde periode opnieuw opslaan verbetert alleen
 * de cijfers. Leeg opslaan (geen wachttijd) wist de huidige meting, niet de geschiedenis.
 */
export function metNieuweMeting(huidig: BelofteSettings, nieuw: Meting): BelofteSettings {
  const n = normMeting(nieuw);
  let geschiedenis = huidig.geschiedenis;
  if (heeftMeting(huidig) && huidig.periode !== n.periode && !geschiedenis.some((m) => m.periode === huidig.periode)) {
    geschiedenis = [...geschiedenis, { periode: huidig.periode, wachttijd: huidig.wachttijd, aantal: huidig.aantal }];
  }
  // Een maand die al in de geschiedenis staat en nu weer de huidige wordt, hoort daar niet dubbel.
  geschiedenis = geschiedenis.filter((m) => m.periode !== n.periode).slice(-GESCHIEDENIS_MAX);
  return { ...n, geschiedenis };
}

/** De laatste maanden voor de staafjes onder de meter: de geschiedenis plus de huidige maand, hooguit `max`. */
export function metingReeks(b: BelofteSettings, max = 6): Meting[] {
  const alle = heeftMeting(b) ? [...b.geschiedenis, { periode: b.periode, wachttijd: b.wachttijd, aantal: b.aantal }] : b.geschiedenis;
  return alle.slice(-max);
}

/** "november 2026" wordt "nov"; het eerste woord van de periode, afgekapt op drie tekens. */
export function periodeKort(periode: string): string {
  return (periode.trim().split(/\s+/)[0] ?? "").slice(0, 3).toLowerCase();
}

/* ---------- de rekenhulp: wat wachten kost aan tijd (/snel-een-bedrijfsarts) ---------- */

/** De keuzes voor "hoe lang wacht je nu op een eerste spreekuur", in weken. */
export const WACHT_ELDERS_WEKEN = [1, 2, 3, 4, 5, 6, 8] as const;

const DAG = 86400000;

/** De n-de werkdag ná deze datum (de dag zelf telt niet mee); weekenden overgeslagen, feestdagen niet. */
export function werkdagenNa(d: Date, n: number): Date {
  let x = d;
  let geteld = 0;
  while (geteld < n) {
    x = new Date(x.getTime() + DAG);
    if (x.getUTCDay() !== 0 && x.getUTCDay() !== 6) geteld += 1;
  }
  return x;
}

/** Hele kalenderdagen van a naar b (negatief als b eerder valt). */
export function dagenTussen(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAG);
}

export type WachttijdUitkomst = {
  melding: Date;
  /** De laatste dag van week 6: dan moet de probleemanalyse er zijn. */
  week6: Date;
  /** Het eerste spreekuur bij React2u: uiterlijk de vijfde werkdag na de melding. */
  react2u: Date;
  /** Het eerste spreekuur bij een wachttijd van `wekenElders` weken, op een werkdag. */
  elders: Date;
  /** Kalenderdagen die de bedrijfsarts na het spreekuur nog heeft tot week 6; negatief is te laat. */
  ruimteReact2u: number;
  ruimteElders: number;
  /** Het verschil tussen beide spreekuren, in kalenderdagen. */
  verschil: number;
  /** Op welke dag van het verzuim (dag 1 is de eerste ziektedag) elk moment valt, voor de tijdlijn. */
  dag: { react2u: number; elders: number; week6: number };
};

/**
 * Wat een wachttijd betekent voor week 6. De eerste ziektedag is dag 1 (zoals in
 * lib/poortwachter.ts); de melding bij de casemanager stellen we op diezelfde dag,
 * want bij React2u meld je op dag één.
 */
export function wachttijdUitkomst(eersteZiektedag: Date, wekenElders: number): WachttijdUitkomst {
  const week6 = termijnen(eersteZiektedag).find((t) => t.sleutel === "probleemanalyse")!.datum;
  const react2u = werkdagenNa(eersteZiektedag, BELOFTE_WERKDAGEN);
  const elders = werkdagOpOfNa(new Date(eersteZiektedag.getTime() + wekenElders * 7 * DAG));
  return {
    melding: eersteZiektedag,
    week6,
    react2u,
    elders,
    ruimteReact2u: dagenTussen(react2u, week6),
    ruimteElders: dagenTussen(elders, week6),
    verschil: dagenTussen(react2u, elders),
    dag: { react2u: dagenTussen(eersteZiektedag, react2u) + 1, elders: dagenTussen(eersteZiektedag, elders) + 1, week6: 42 },
  };
}

/** Vandaag als "JJJJ-MM-DD" (UTC), voor de standaardwaarde van het datumveld. */
export function vandaagIso(nu = new Date()): string {
  return isoDatum(nu);
}

export { parseDatum };
