import { sessions, type CompanyView, type Session } from "./companies";
import { normalizePath } from "./analytics";

/**
 * Bezoek per klant: waar een klant op de site geweest is, wanneer, en de route
 * van het eerste bezoek naar de offerte (migratie 0071). Alles hier is puur en
 * getest; ophalen staat in klantBezoekDb.ts, vastleggen in klantBezoekServer.ts.
 *
 * Een klant is op de site herkenbaar aan daghashes (lib/analytics.ts: één hash
 * per bezoeker per dag, geen IP). Een hash hoort bij een kaart als de klant
 * zich die dag kenbaar maakte: een formulier verstuurde (het bericht draagt de
 * hash), een persoonlijke link opende (klant_bezoekers), of vanaf het eigen
 * bedrijfsnetwerk kwam (bedrijfsherkenning, lib/companies.ts). Met die hashes
 * zijn de paginaweergaven van die dagen van deze klant.
 */

/* ---------- wat er binnenkomt ---------- */

/** Een paginaweergave zoals de stamkaart hem ophaalt: genoeg voor sessies en de heatmap. */
export type BezoekView = CompanyView & { id: string };

/** Via welke persoonlijke link de koppeling ontstond (klant_bezoekers.bron). */
export const KOPPEL_BRONNEN = ["offerte", "brochure", "contract", "onboarding", "machtiging", "evaluatie"] as const;
export type KoppelBron = (typeof KOPPEL_BRONNEN)[number];

export type Bezoeker = {
  klant_id: string;
  visitor_hash: string;
  bron: KoppelBron;
  bron_id: string | null;
  eerste_at: string;
  laatste_at: string;
  aantal: number;
};

/** Een aanvraag uit het Postvak IN, zoals klant_berichten() hem teruggeeft (0071). */
export type Bericht = {
  id: string;
  /** Het adres waarop het bericht gevonden is (kleine letters); de functie geeft het terug om het bij de kaart te leggen. */
  email?: string | null;
  subject: string | null;
  created_at: string;
  visitor_hash: string | null;
  herkomst: string | null;
  bron: string | null;
  landingspagina: string | null;
};

/** Een klik op bellen of mailen van dezelfde bezoeker (conversions, 0047). */
export type Klik = { kind: string; path: string; created_at: string; visitor_hash: string | null };

export type OfferteKort = {
  id: string;
  nummer: string;
  status: string;
  created_at: string;
  verstuurd_at: string | null;
  bekeken_at: string | null;
  keuze_at?: string | null;
  getekend_at: string | null;
  afgewezen_at: string | null;
  aantal_bekeken?: number | null;
};

export type OfferteGebeurtenisKort = { offerte_id: string; soort: string; door: string | null; at: string };

/* ---------- secties en namen ---------- */

export type SectieKey = "start" | "diensten" | "tarieven" | "kennis" | "plaatsen" | "contact" | "werknemers" | "vacatures" | "documenten" | "overig";

export type Sectie = {
  key: SectieKey;
  label: string;
  /** Pagina's die altijd als cel staan, ook zonder bezoek: zo zie je wat een klant níet bekeek. */
  vast: string[];
};

// De zes labels (lib/nav.ts, LABELS). Hier als vaste lijst, zodat deze module
// puur blijft; komt er een label bij, dan hier ook.
const LABEL_SLUGS = ["resist", "recover", "restart", "reflex", "ready", "reward"];
const LABEL_NAAM: Record<string, string> = { resist: "Resist", recover: "Recover", restart: "Restart", reflex: "Reflex", ready: "Ready", reward: "Reward" };

export const SECTIES: Sectie[] = [
  { key: "start", label: "Start", vast: ["/", "/werkgevers"] },
  { key: "diensten", label: "Diensten", vast: ["/diensten", ...LABEL_SLUGS.map((s) => `/${s}`)] },
  { key: "tarieven", label: "Tarieven", vast: ["/verzuimabonnementen"] },
  { key: "kennis", label: "Kennis en gidsen", vast: ["/kennis"] },
  { key: "plaatsen", label: "Plaatsen", vast: [] },
  { key: "contact", label: "Over ons en contact", vast: ["/over-react2u", "/contact"] },
  { key: "werknemers", label: "Werknemers", vast: [] },
  { key: "vacatures", label: "Vacatures", vast: [] },
  { key: "documenten", label: "Persoonlijke documenten", vast: [] },
  { key: "overig", label: "Overig", vast: [] },
];

const SECTIE_REGELS: { test: RegExp; key: SectieKey }[] = [
  { test: /^\/(werkgevers)$/, key: "start" },
  { test: new RegExp(`^\\/(diensten|${LABEL_SLUGS.join("|")})(\\/|$)`), key: "diensten" },
  { test: /^\/(verzuimabonnementen|tarieven|prijslijst|prijzen)(\/|$)/, key: "tarieven" },
  { test: /^\/(kennis|blog|gids|gidsen|auteur)(\/|$)/, key: "kennis" },
  { test: /^\/arbodienst-/, key: "plaatsen" },
  { test: /^\/(contact|over-react2u|team|partners|zelfstandig-bedrijfsarts|bedrijfsartsencollectief|werken-bij)(\/|$)/, key: "contact" },
  { test: /^\/(werknemers|verzuimprotocol|ziek)(\/|$)/, key: "werknemers" },
  { test: /^\/(vacatures|vacature|solliciteren|talentpool)(\/|$)/, key: "vacatures" },
  { test: /^\/(offerte|brochure|contract|onboarding|machtiging|evaluatie)(\/|$)/, key: "documenten" },
];

// Gidsen staan op de hoofdmap (/re-integratie, /wet-verbetering-poortwachter, …);
// wie die als kennis wil tellen geeft ze mee aan sectieVan.
export function sectieVan(path: string, kennisPaden: ReadonlySet<string> = new Set()): SectieKey {
  const p = normalizePath(path);
  if (p === "/") return "start";
  if (kennisPaden.has(p)) return "kennis";
  for (const r of SECTIE_REGELS) if (r.test.test(p)) return r.key;
  return "overig";
}

const woord = (s: string) => s.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Een korte naam voor een pad, voor in een cel: "/" is Home, "/arbodienst-eindhoven" is Eindhoven. */
export function paginaNaam(path: string): string {
  const p = normalizePath(path);
  if (p === "/") return "Home";
  const delen = p.slice(1).split("/");
  const laatste = delen[delen.length - 1] || "";
  if (LABEL_NAAM[delen[0]] && delen.length === 1) return LABEL_NAAM[delen[0]];
  if (delen[0]?.startsWith("arbodienst-provincie-")) return `Provincie ${woord(delen[0].slice("arbodienst-provincie-".length))}`;
  if (delen[0]?.startsWith("arbodienst-")) return woord(delen[0].slice("arbodienst-".length));
  if (delen.length >= 2 && (delen[0] === "kennis" || delen[0] === "vacatures" || delen[0] === "blog")) return `${woord(delen[0])}: ${woord(laatste).toLowerCase()}`;
  if (delen.length >= 2 && SECTIE_REGELS.find((r) => r.key === "documenten")!.test.test(p)) return `${woord(delen[0])} (persoonlijke link)`;
  return woord(laatste);
}

/* ---------- sessies ---------- */

/** Dubbele rijen weg (dezelfde weergave kan via twee wegen binnenkomen) en op tijd. */
export function ontdubbel(views: BezoekView[]): BezoekView[] {
  const gezien = new Set<string>();
  const uit: BezoekView[] = [];
  for (const v of views) {
    if (gezien.has(v.id)) continue;
    gezien.add(v.id);
    uit.push(v);
  }
  return uit.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** De bezoeken (sessies van een halfuur zonder pauze, lib/companies.ts), nieuwste eerst. */
export function sessiesVan(views: BezoekView[]): Session[] {
  return sessions(ontdubbel(views));
}

/** Hoe lang de bezoeker op elke pagina bleef: tot de volgende pagina; van de laatste weet je het niet. */
export function paginaDuren(s: Session): { path: string; at: string; duur: number | null }[] {
  return s.pages.map((p, i) => {
    const volgende = s.pages[i + 1];
    return { path: p.path, at: p.at, duur: volgende ? Math.max(0, Date.parse(volgende.at) - Date.parse(p.at)) : null };
  });
}

/* ---------- heatmap: waar ze geweest zijn ---------- */

export type HeatCel = {
  path: string;
  naam: string;
  weergaven: number;
  /** In hoeveel bezoeken de pagina voorkwam. */
  bezoeken: number;
  laatst: string | null;
  /** Een vaste cel: staat er ook zonder bezoek. */
  vast: boolean;
};

export type HeatRij = { sectie: Sectie; cellen: HeatCel[]; weergaven: number };

/** De kleurtrap van licht naar donker (één tint, gecontroleerd met de paletcontrole van de dataviz-richtlijn). */
export const HEAT_KLEUREN = ["#a9aef2", "#8a90e4", "#6a6ecf", "#4f51b3", "#312e82"] as const;

/**
 * Welke stap van de trap een aantal krijgt: 0 is niets, 1 t/m 5 van licht naar
 * donker. Wortelschaal, zodat één drukke pagina de rest niet wit laat.
 */
export function heatStap(weergaven: number, max: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (weergaven <= 0 || max <= 0) return 0;
  if (max === 1) return 3;
  const t = Math.sqrt(weergaven) / Math.sqrt(max);
  return Math.min(5, Math.max(1, Math.ceil(t * 5))) as 1 | 2 | 3 | 4 | 5;
}

/**
 * De heatmap: per sectie de pagina's, vaste cellen voorop (ook zonder bezoek),
 * daarna de bezochte pagina's op aantal. Een sectie zonder vaste cellen en
 * zonder bezoek valt weg; een sectie met vaste cellen blijft, zodat je ziet
 * wat deze klant níet bekeek.
 */
export function heatmapRijen(views: BezoekView[], kennisPaden: ReadonlySet<string> = new Set()): HeatRij[] {
  const schoon = ontdubbel(views);
  const sessies = sessions(schoon);
  const perPad = new Map<string, { weergaven: number; bezoeken: Set<number>; laatst: string }>();
  sessies.forEach((s, i) => {
    for (const p of s.pages) {
      const pad = normalizePath(p.path);
      const cel = perPad.get(pad) ?? { weergaven: 0, bezoeken: new Set<number>(), laatst: p.at };
      cel.weergaven += 1;
      cel.bezoeken.add(i);
      if (p.at > cel.laatst) cel.laatst = p.at;
      perPad.set(pad, cel);
    }
  });
  return SECTIES.map((sectie) => {
    const cellen: HeatCel[] = sectie.vast.map((path) => {
      const c = perPad.get(path);
      return { path, naam: paginaNaam(path), weergaven: c?.weergaven ?? 0, bezoeken: c?.bezoeken.size ?? 0, laatst: c?.laatst ?? null, vast: true };
    });
    const vastSet = new Set(sectie.vast);
    const los = [...perPad.entries()]
      .filter(([path]) => !vastSet.has(path) && sectieVan(path, kennisPaden) === sectie.key)
      .map(([path, c]) => ({ path, naam: paginaNaam(path), weergaven: c.weergaven, bezoeken: c.bezoeken.size, laatst: c.laatst, vast: false }))
      .sort((a, b) => b.weergaven - a.weergaven || a.path.localeCompare(b.path));
    const alle = [...cellen, ...los];
    return { sectie, cellen: alle, weergaven: alle.reduce((n, c) => n + c.weergaven, 0) };
  }).filter((r) => r.cellen.length > 0);
}

/* ---------- wanneer: dag en uur ---------- */

export const DAG_KORT = ["ma", "di", "wo", "do", "vr", "za", "zo"] as const;
export const DAG_LANG = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"] as const;

/** 7 rijen (maandag eerst) van 24 uren, in Nederlandse tijd. */
export type UurDag = { raster: number[][]; max: number; totaal: number };

const WEEKDAG: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
const NL_TIJD = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Amsterdam", weekday: "short", hour: "numeric", hourCycle: "h23" });

/** Weekdag (0 = maandag) en uur in Nederlandse tijd. */
export function dagEnUur(iso: string): { dag: number; uur: number } {
  const delen = NL_TIJD.formatToParts(new Date(iso));
  const dag = WEEKDAG[delen.find((d) => d.type === "weekday")?.value || "Mon"] ?? 0;
  const uur = Number(delen.find((d) => d.type === "hour")?.value || 0) % 24;
  return { dag, uur };
}

export function uurdagRaster(views: Pick<BezoekView, "created_at">[]): UurDag {
  const raster = DAG_KORT.map(() => Array.from({ length: 24 }, () => 0));
  for (const v of views) {
    const { dag, uur } = dagEnUur(v.created_at);
    raster[dag][uur] += 1;
  }
  const max = Math.max(0, ...raster.flat());
  return { raster, max, totaal: views.length };
}

/**
 * Het beste moment om te bellen: het blok van twee uur op een werkdag (8 tot 18
 * uur) waarin deze klant het vaakst op de site was. Pas vanaf drie weergaven,
 * anders is het toeval. `aandeel` is het deel van alle weergaven in dat blok.
 */
export function besteBelmoment(r: UurDag): { dag: number; uur: number; aandeel: number } | null {
  if (r.totaal < 3) return null;
  let beste: { dag: number; uur: number; n: number; eerste: number } | null = null;
  for (let dag = 0; dag < 5; dag++) {
    for (let uur = 8; uur < 17; uur++) {
      const n = r.raster[dag][uur] + r.raster[dag][uur + 1];
      // Bij een gelijke stand wint het blok dat met het drukste uur begint: alles om 10 uur is "tussen 10 en 12", niet "tussen 9 en 11".
      if (n > 0 && (!beste || n > beste.n || (n === beste.n && r.raster[dag][uur] > beste.eerste))) beste = { dag, uur, n, eerste: r.raster[dag][uur] };
    }
  }
  if (!beste || beste.n < 2) return null;
  return { dag: beste.dag, uur: beste.uur, aandeel: Math.round((beste.n / r.totaal) * 100) };
}

/* ---------- hoe we de klant herkennen ---------- */

export type HerkenningsWeg = { soort: "link" | "aanvraag" | "netwerk"; label: string; aantal: number };

export const KOPPEL_LABEL: Record<KoppelBron, string> = {
  offerte: "offertelink", brochure: "brochurelink", contract: "contractlink", onboarding: "onboardinglink", machtiging: "machtigingslink", evaluatie: "evaluatielink",
};

/**
 * Welke daghashes bij deze klant horen, en langs welke wegen we dat weten. De
 * weergaven van het bedrijfsnetwerk komen apart binnen (al op bedrijf
 * gefilterd); daarvan tellen alleen de hashes die nog niet bekend waren.
 */
export function herkenning(bezoekers: Bezoeker[], berichten: Bericht[], netwerk: BezoekView[] = []): { hashes: Set<string>; wegen: HerkenningsWeg[] } {
  const hashes = new Set<string>();
  const wegen: HerkenningsWeg[] = [];
  const perBron = new Map<KoppelBron, number>();
  for (const b of bezoekers) {
    hashes.add(b.visitor_hash);
    perBron.set(b.bron, (perBron.get(b.bron) || 0) + b.aantal);
  }
  for (const [bron, aantal] of perBron) wegen.push({ soort: "link", label: `opende de ${KOPPEL_LABEL[bron]}`, aantal });
  const metHash = berichten.filter((b) => b.visitor_hash);
  for (const b of metHash) hashes.add(b.visitor_hash!);
  if (metHash.length) wegen.push({ soort: "aanvraag", label: metHash.length === 1 ? "stuurde een aanvraag" : "stuurde aanvragen", aantal: metHash.length });
  const nieuw = new Set(netwerk.map((v) => v.visitor_hash).filter((h) => !hashes.has(h)));
  if (nieuw.size) wegen.push({ soort: "netwerk", label: "herkend aan het bedrijfsnetwerk", aantal: nieuw.size });
  for (const h of nieuw) hashes.add(h);
  return { hashes, wegen };
}

/* ---------- tijd in woorden ---------- */

const SEC = 1000, MIN = 60 * SEC, UUR = 60 * MIN, DAG = 24 * UUR;

/** "45 sec", "3 min", "2 uur 10 min", "1 dag 5 uur", "5 dagen", "3 weken". Afgerond op de kleinste eenheid die nog getoond wordt, zodat er nooit "1 dag 24 uur" staat. */
export function duurTekst(ms: number): string {
  if (ms < MIN) return `${Math.max(1, Math.round(ms / SEC))} sec`;
  if (ms < UUR) return `${Math.round(ms / MIN)} min`;
  if (ms < DAG) {
    const totaal = Math.round(ms / MIN);
    const u = Math.floor(totaal / 60);
    const m = totaal % 60;
    if (u >= 24) return "1 dag";
    return m && u < 6 ? `${u} uur ${m} min` : `${u} uur`;
  }
  if (ms < 14 * DAG) {
    const totaal = Math.round(ms / UUR);
    const d = Math.floor(totaal / 24);
    const u = totaal % 24;
    return u && d < 3 ? `${d} ${d === 1 ? "dag" : "dagen"} ${u} uur` : `${d} ${d === 1 ? "dag" : "dagen"}`;
  }
  const w = Math.round(ms / (7 * DAG));
  return `${w} weken`;
}

/** Hoe lang na het vorige moment: "meteen", "3 min later", "2 dagen later". */
export function laterTekst(vorige: string, nu: string): string {
  const ms = Date.parse(nu) - Date.parse(vorige);
  if (ms < 20 * SEC) return "meteen";
  return `${duurTekst(ms)} later`;
}

/* ---------- de route naar de offerte ---------- */

export type StapSoort =
  | "binnenkomst" | "pagina" | "klik" | "aanvraag" | "sessie"
  | "aangemaakt" | "verstuurd" | "herinnering" | "bekeken" | "gekozen" | "getekend" | "afgewezen";

export type Stap = {
  key: string;
  soort: StapSoort;
  moment: string;
  titel: string;
  detail: string | null;
  path: string | null;
  /** Hoe lang de bezoeker op deze pagina bleef (alleen bij `pagina`). */
  duur: number | null;
  /** Wie de stap zette: de klant, wij, of iets wat de site zag. */
  door: "klant" | "wij" | "site";
  /** Hoe lang na de vorige stap; null bij de eerste. */
  na: string | null;
};

export type Route = {
  offerte: OfferteKort | null;
  stappen: Stap[];
  /** Het bericht waarmee de aanvraag binnenkwam, als dat te vinden was. */
  bericht: Bericht | null;
  samenvatting: {
    eersteBezoek: string | null;
    aanvraag: string | null;
    verstuurd: string | null;
    uitkomst: { soort: "getekend" | "afgewezen"; moment: string } | null;
    /** Van het eerste bezoek tot de uitkomst (of tot nu), in woorden. */
    doorlooptijd: string | null;
    paginasVoorAanvraag: number;
  };
};

const ZESTIG_DAGEN = 60 * DAG;

/** Bekende verwijzers bij hun naam; de rest als host zonder www. */
const VERWIJZERS: [RegExp, string][] = [
  [/google\./, "Google"], [/bing\.com/, "Bing"], [/duckduckgo/, "DuckDuckGo"], [/linkedin/, "LinkedIn"], [/facebook|fb\.com/, "Facebook"],
  [/instagram/, "Instagram"], [/chatgpt|openai/, "ChatGPT"], [/perplexity/, "Perplexity"], [/claude\.ai/, "Claude"],
];

export function verwijzerNaam(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, "");
  return VERWIJZERS.find(([re]) => re.test(h))?.[1] || h;
}

/** Waar het bezoek vandaan kwam: de bron die het formulier onthield ("verwijzer: google.com", "google ads"), anders de verwijzer van de sessie. */
function bronTekst(b: Bericht | null, s: Session | null): string | null {
  const bron = b?.bron || (s?.referrer ? `verwijzer: ${s.referrer}` : null);
  if (!bron) return null;
  const m = /^verwijzer:\s*(.+)$/i.exec(bron);
  return m ? verwijzerNaam(m[1]) : bron;
}

/** De sessie waarin dit moment valt: dezelfde hash, begonnen vóór het moment en niet langer dan een halfuur daarvoor afgelopen. */
function sessieBij(sessies: Session[], hash: string | null, moment: string): Session | null {
  if (!hash) return null;
  const t = Date.parse(moment);
  return sessies.find((s) => s.pages.length && hashVan(s) === hash && Date.parse(s.start) <= t + MIN && Date.parse(s.end) >= t - 30 * MIN) || null;
}

// sessions() bewaart de hash niet op de sessie; we hangen hem er via een WeakMap aan.
const SESSIE_HASH = new WeakMap<Session, string>();
function hashVan(s: Session): string | null {
  return SESSIE_HASH.get(s) ?? null;
}

/** Sessies met de hash erbij, zodat een bericht of klik aan zijn sessie te koppelen is. Per hash gegroepeerd, nieuwste eerst. */
export function sessiesMetHash(views: BezoekView[]): Session[] {
  const schoon = ontdubbel(views);
  const perHash = new Map<string, BezoekView[]>();
  for (const v of schoon) (perHash.get(v.visitor_hash) ?? perHash.set(v.visitor_hash, []).get(v.visitor_hash)!).push(v);
  const uit: Session[] = [];
  for (const [hash, lijst] of perHash) {
    for (const s of sessions(lijst)) {
      SESSIE_HASH.set(s, hash);
      uit.push(s);
    }
  }
  return uit.sort((a, b) => b.start.localeCompare(a.start));
}

function stappenUitSessie(s: Session, klikken: Klik[], bericht: Bericht | null, tot: string | null): Stap[] {
  const stappen: Stap[] = [];
  const duren = paginaDuren(s);
  const eerste = duren[0];
  if (!eerste) return stappen;
  const bron = bronTekst(bericht, s);
  stappen.push({
    key: `in-${s.start}`, soort: "binnenkomst", moment: eerste.at, door: "klant",
    titel: `Kwam binnen op ${paginaNaam(eerste.path)}`,
    detail: bron ? `via ${bron}` : "rechtstreeks of via een bladwijzer",
    path: eerste.path, duur: eerste.duur, na: null,
  });
  for (const p of duren.slice(1)) {
    if (tot && Date.parse(p.at) > Date.parse(tot) + MIN) break;
    stappen.push({ key: `p-${p.at}-${p.path}`, soort: "pagina", moment: p.at, door: "klant", titel: paginaNaam(p.path), detail: null, path: p.path, duur: p.duur, na: null });
  }
  const hash = hashVan(s);
  for (const k of klikken) {
    if (!hash || k.visitor_hash !== hash) continue;
    const t = Date.parse(k.created_at);
    if (t < Date.parse(s.start) - MIN || t > Date.parse(s.end) + 30 * MIN) continue;
    if (tot && t > Date.parse(tot) + MIN) continue;
    stappen.push({
      key: `k-${k.created_at}`, soort: "klik", moment: k.created_at, door: "klant",
      titel: k.kind === "bel" ? "Klikte op het telefoonnummer" : "Klikte op het mailadres",
      detail: `op ${paginaNaam(k.path)}`, path: k.path, duur: null, na: null,
    });
  }
  return stappen;
}

function metNa(stappen: Stap[]): Stap[] {
  const gesorteerd = [...stappen].sort((a, b) => a.moment.localeCompare(b.moment));
  return gesorteerd.map((s, i) => ({ ...s, na: i === 0 ? null : laterTekst(gesorteerd[i - 1].moment, s.moment) }));
}

const AANVRAAG_ONDERWERP = /offerte|kennismak|terugbel|afspraak|contact|checklist|aanvraag/i;

/** Het bericht dat bij deze offerte hoort: het laatste vóór het aanmaken, hooguit zestig dagen eerder; een offerteaanvraag wint van een ander bericht. */
function berichtVoor(berichten: Bericht[], offerte: OfferteKort | null, al: Set<string>): Bericht | null {
  // Bij een offerte: hooguit zestig dagen vóór het aanmaken. Zonder offerte: elk bericht dat nog niet bij een offerte hoort.
  const grens = offerte ? Date.parse(offerte.created_at) : null;
  const kandidaten = berichten
    .filter((b) => !al.has(b.id) && (grens === null || (Date.parse(b.created_at) <= grens && Date.parse(b.created_at) >= grens - ZESTIG_DAGEN)))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return kandidaten.find((b) => /offerte/i.test(b.subject || "")) || kandidaten.find((b) => AANVRAAG_ONDERWERP.test(b.subject || "")) || kandidaten[0] || null;
}

function aanvraagTitel(b: Bericht): string {
  const s = b.subject || "";
  if (/^offerteaanvraag/i.test(s)) return "Vroeg een offerte aan";
  if (/kennismak/i.test(s)) return "Vroeg een kennismaking aan";
  if (/terugbel/i.test(s)) return "Vroeg om teruggebeld te worden";
  if (/checklist/i.test(s)) return "Vroeg de checklist aan";
  return "Stuurde een bericht";
}

/**
 * De routes: één per offerte (nieuwste eerst), en als er een aanvraag ligt
 * zonder offerte, een route "nog geen offerte" daarvoor.
 *
 * Vóór de aanvraag: de sessie waarin het bericht werd verstuurd (zelfde
 * daghash), pagina voor pagina met hoe lang de klant er bleef, plus een klik
 * op bellen of mailen in die sessie. Zonder bericht: het laatste bezoek vóór
 * het aanmaken van de offerte, als dat binnen zestig dagen was. Daarna de
 * offerte zelf: aangemaakt, verstuurd, herinneringen, bekeken (met hoe vaak),
 * zelf gekozen, getekend of afgewezen. Bezoeken ná het versturen staan er als
 * "Keek ook naar …" tussen, want wie na de offerte de tarievenpagina opent,
 * zegt daarmee iets.
 */
export function routes(input: {
  offertes: OfferteKort[];
  gebeurtenissen: OfferteGebeurtenisKort[];
  berichten: Bericht[];
  views: BezoekView[];
  klikken?: Klik[];
  nu?: Date;
}): Route[] {
  const nu = input.nu ?? new Date();
  const sessies = sessiesMetHash(input.views);
  const klikken = input.klikken ?? [];
  const gebruikt = new Set<string>();
  const uit: Route[] = [];

  const offertes = [...input.offertes].filter((o) => o.status !== "ingetrokken").sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const o of offertes) {
    const bericht = berichtVoor(input.berichten, o, gebruikt);
    if (bericht) gebruikt.add(bericht.id);
    uit.push(bouwRoute(o, bericht, sessies, klikken, input.gebeurtenissen.filter((g) => g.offerte_id === o.id), nu));
  }
  // Aanvragen die (nog) niet tot een offerte leidden: de nieuwste als route zonder offerte.
  const los = berichtVoor(input.berichten, null, gebruikt);
  if (los && (los.visitor_hash || offertes.length === 0)) {
    uit.push(bouwRoute(null, los, sessies, klikken, [], nu));
  }
  return uit.sort((a, b) => (b.offerte?.created_at || b.bericht?.created_at || "").localeCompare(a.offerte?.created_at || a.bericht?.created_at || ""));
}

function bouwRoute(o: OfferteKort | null, bericht: Bericht | null, sessies: Session[], klikken: Klik[], gebeurtenissen: OfferteGebeurtenisKort[], nu: Date): Route {
  let stappen: Stap[] = [];
  let paginasVoorAanvraag = 0;

  // Vóór de aanvraag.
  const aanvraagMoment = bericht?.created_at ?? null;
  const sessie = bericht ? sessieBij(sessies, bericht.visitor_hash, bericht.created_at) : laatsteSessieVoor(sessies, o?.created_at ?? null);
  if (sessie) {
    const voor = stappenUitSessie(sessie, klikken, bericht, aanvraagMoment);
    paginasVoorAanvraag = voor.filter((s) => s.soort === "binnenkomst" || s.soort === "pagina").length;
    stappen.push(...voor);
  } else if (bericht?.landingspagina) {
    // Geen bezoek gevonden (zonder hash, of vóór 0071): wat het bericht zelf wist.
    stappen.push({
      key: `in-bericht-${bericht.id}`, soort: "binnenkomst", moment: bericht.created_at, door: "klant",
      titel: `Kwam binnen op ${paginaNaam(bericht.landingspagina)}`, detail: bericht.bron ? `via ${bericht.bron}` : null,
      path: bericht.landingspagina, duur: null, na: null,
    });
  }
  if (bericht) {
    stappen.push({
      key: `aanvraag-${bericht.id}`, soort: "aanvraag", moment: bericht.created_at, door: "klant",
      titel: aanvraagTitel(bericht), detail: bericht.herkomst ? `zegt ons gevonden te hebben via ${bericht.herkomst}` : null, path: null, duur: null, na: null,
    });
  }

  // De offerte.
  if (o) {
    const g = (soort: string) => gebeurtenissen.filter((x) => x.soort === soort).sort((a, b) => a.at.localeCompare(b.at));
    const aangemaakt = g("aangemaakt")[0];
    stappen.push({ key: `aangemaakt-${o.id}`, soort: "aangemaakt", moment: aangemaakt?.at || o.created_at, door: "wij", titel: `Offerte ${o.nummer} opgesteld`, detail: wie(aangemaakt?.door), path: null, duur: null, na: null });
    const verstuurd = g("verstuurd")[0];
    const verstuurdAt = verstuurd?.at || o.verstuurd_at;
    if (verstuurdAt) stappen.push({ key: `verstuurd-${o.id}`, soort: "verstuurd", moment: verstuurdAt, door: "wij", titel: "Offerte verstuurd", detail: wie(verstuurd?.door), path: null, duur: null, na: null });
    for (const h of g("herinnering")) stappen.push({ key: `her-${h.at}`, soort: "herinnering", moment: h.at, door: "wij", titel: "Herinnering gestuurd", detail: wie(h.door), path: null, duur: null, na: null });
    const bekeken = g("bekeken");
    const eersteBekeken = bekeken[0]?.at || o.bekeken_at;
    if (eersteBekeken) {
      const n = Math.max(bekeken.length, o.aantal_bekeken || 0);
      stappen.push({ key: `bekeken-${o.id}`, soort: "bekeken", moment: eersteBekeken, door: "klant", titel: "Opende de offerte", detail: n > 1 ? `${n} keer geopend` : null, path: null, duur: null, na: null });
    }
    if (o.keuze_at) stappen.push({ key: `gekozen-${o.id}`, soort: "gekozen", moment: o.keuze_at, door: "klant", titel: "Koos zelf onderdelen", detail: null, path: null, duur: null, na: null });
    if (o.getekend_at) stappen.push({ key: `getekend-${o.id}`, soort: "getekend", moment: o.getekend_at, door: "klant", titel: "Tekende de offerte", detail: wie(g("getekend")[0]?.door), path: null, duur: null, na: null });
    if (o.afgewezen_at) stappen.push({ key: `afgewezen-${o.id}`, soort: "afgewezen", moment: o.afgewezen_at, door: "klant", titel: "Wees de offerte af", detail: null, path: null, duur: null, na: null });

    // Bezoeken ná het versturen, tot de uitkomst (of tot nu): wat de klant daarna nog bekeek.
    if (verstuurdAt) {
      const eind = o.getekend_at || o.afgewezen_at || nu.toISOString();
      for (const s of sessies) {
        if (s === sessie) continue;
        if (Date.parse(s.start) < Date.parse(verstuurdAt) || Date.parse(s.start) > Date.parse(eind) + DAG) continue;
        const paden = [...new Set(s.pages.map((p) => normalizePath(p.path)))].filter((p) => sectieVan(p) !== "documenten");
        if (!paden.length) continue;
        stappen.push({
          key: `sessie-${s.start}`, soort: "sessie", moment: s.start, door: "klant",
          titel: `Keek ook naar ${paden.slice(0, 3).map(paginaNaam).join(", ")}${paden.length > 3 ? ` en ${paden.length - 3} meer` : ""}`,
          detail: `${s.pages.length} ${s.pages.length === 1 ? "pagina" : "pagina's"}`, path: null, duur: null, na: null,
        });
      }
    }
  }

  stappen = metNa(stappen);
  const eerste = stappen[0]?.moment ?? null;
  const uitkomst = o?.getekend_at ? { soort: "getekend" as const, moment: o.getekend_at } : o?.afgewezen_at ? { soort: "afgewezen" as const, moment: o.afgewezen_at } : null;
  const eind = uitkomst?.moment ?? (stappen.length ? nu.toISOString() : null);
  return {
    offerte: o,
    bericht,
    stappen,
    samenvatting: {
      eersteBezoek: eerste,
      aanvraag: aanvraagMoment,
      verstuurd: o ? (gebeurtenissen.find((x) => x.soort === "verstuurd")?.at || o.verstuurd_at) : null,
      uitkomst,
      doorlooptijd: eerste && eind && Date.parse(eind) > Date.parse(eerste) ? duurTekst(Date.parse(eind) - Date.parse(eerste)) : null,
      paginasVoorAanvraag,
    },
  };
}

function wie(door: string | null | undefined): string | null {
  if (!door) return null;
  if (door === "klant" || door === "automatisch") return null;
  return `door ${door.includes("@") ? door.split("@")[0] : door}`;
}

/** Het laatste bezoek vóór een moment (binnen zestig dagen), of zonder moment het laatste bezoek. */
function laatsteSessieVoor(sessies: Session[], moment: string | null): Session | null {
  const grens = moment ? Date.parse(moment) : Number.POSITIVE_INFINITY;
  return sessies.filter((s) => Date.parse(s.start) <= grens && Date.parse(s.start) >= grens - ZESTIG_DAGEN).sort((a, b) => b.start.localeCompare(a.start))[0] || null;
}

/* ---------- kerncijfers ---------- */

export type BezoekKerncijfers = { bezoeken: number; paginas: number; eerste: string | null; laatst: string | null; dagen: number };

export function kerncijfers(views: BezoekView[]): BezoekKerncijfers {
  const schoon = ontdubbel(views);
  const s = sessions(schoon);
  return {
    bezoeken: s.length,
    paginas: schoon.length,
    eerste: schoon[0]?.created_at ?? null,
    laatst: schoon[schoon.length - 1]?.created_at ?? null,
    dagen: new Set(schoon.map((v) => v.created_at.slice(0, 10))).size,
  };
}

/* ---------- over alle klanten ---------- */

export type Ranglijst = { label: string; path: string | null; aantal: number; aandeel: number };

export type RouteStatistiek = {
  /** Hoeveel klanten een route met een aanvraag hebben, en hoeveel daarvan tot een getekende offerte leidden. */
  metAanvraag: number;
  getekend: number;
  /** Mediaan van het aantal pagina's vóór de aanvraag, en van de tijd van eerste bezoek tot aanvraag. */
  mediaanPaginas: number | null;
  mediaanMinuten: number | null;
  /** Mediaan van aanvraag tot getekend, in woorden. */
  mediaanDoorlooptijd: string | null;
  binnenkomst: Ranglijst[];
  laatsteVoorAanvraag: Ranglijst[];
  onderweg: Ranglijst[];
};

function mediaan(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function ranglijst(tellen: Map<string, number>, totaal: number): Ranglijst[] {
  return [...tellen.entries()]
    .map(([path, aantal]) => ({ label: paginaNaam(path), path, aantal, aandeel: totaal ? Math.round((aantal / totaal) * 100) : 0 }))
    .sort((a, b) => b.aantal - a.aantal || a.label.localeCompare(b.label));
}

/** Wat de routes van alle klanten samen zeggen: waar men binnenkomt, wat men vlak voor de aanvraag bekijkt, en wat er onderweg het vaakst voorkomt. */
export function routeStatistiek(alle: Route[]): RouteStatistiek {
  const metAanvraag = alle.filter((r) => r.stappen.some((s) => s.soort === "aanvraag"));
  const metPad = metAanvraag.filter((r) => r.stappen.some((s) => s.soort === "binnenkomst"));
  const binnen = new Map<string, number>();
  const laatste = new Map<string, number>();
  const onderweg = new Map<string, number>();
  const paginas: number[] = [];
  const minuten: number[] = [];
  const doorloop: number[] = [];
  for (const r of metPad) {
    const pad = r.stappen.filter((s) => (s.soort === "binnenkomst" || s.soort === "pagina") && s.path);
    const aanvraag = r.stappen.find((s) => s.soort === "aanvraag")!;
    if (pad[0]) binnen.set(pad[0].path!, (binnen.get(pad[0].path!) || 0) + 1);
    const eind = pad[pad.length - 1];
    if (eind) laatste.set(eind.path!, (laatste.get(eind.path!) || 0) + 1);
    for (const p of new Set(pad.map((s) => s.path!))) onderweg.set(p, (onderweg.get(p) || 0) + 1);
    paginas.push(pad.length);
    if (pad[0]) minuten.push((Date.parse(aanvraag.moment) - Date.parse(pad[0].moment)) / MIN);
  }
  for (const r of metAanvraag) {
    if (r.samenvatting.uitkomst?.soort === "getekend" && r.samenvatting.aanvraag) doorloop.push(Date.parse(r.samenvatting.uitkomst.moment) - Date.parse(r.samenvatting.aanvraag));
  }
  const md = mediaan(doorloop);
  const mm = mediaan(minuten);
  return {
    metAanvraag: metAanvraag.length,
    getekend: metAanvraag.filter((r) => r.samenvatting.uitkomst?.soort === "getekend").length,
    mediaanPaginas: mediaan(paginas),
    mediaanMinuten: mm === null ? null : Math.round(mm),
    mediaanDoorlooptijd: md === null ? null : duurTekst(md),
    binnenkomst: ranglijst(binnen, metPad.length),
    laatsteVoorAanvraag: ranglijst(laatste, metPad.length),
    onderweg: ranglijst(onderweg, metPad.length),
  };
}
