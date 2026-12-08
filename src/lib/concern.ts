/**
 * Werkgevers koppelen (migratie 0066): een concern is één werkgever met
 * meerdere bv's. Elke bv houdt zijn eigen kaart op het klantenbord, maar wijst
 * met `hoofd_id` naar de kaart van het hoofdbedrijf. Hier staan de regels
 * eromheen, puur en zonder database: wie bij welk concern hoort, hoe je
 * werkgevers telt in plaats van kaarten, wie je aan elkaar kunt koppelen en
 * welke kaarten er waarschijnlijk bij elkaar horen (concern.test.ts).
 */
import type { Klant, KlantStatus } from "./klanten";

type Kern = Pick<Klant, "id" | "hoofd_id">;

/** De werkgever achter een kaart: het hoofdbedrijf, of de kaart zelf als hij los staat. */
export function werkgeverId(k: Kern): string {
  return k.hoofd_id || k.id;
}

export type Concern<T> = {
  /** De kaart van het hoofdbedrijf; ontbreekt alleen als die buiten de lijst valt (een lead in de klantenlijst). */
  hoofd: T | null;
  hoofdId: string;
  /** De bv's eronder, op naam. */
  leden: T[];
};

/** Alle concerns in de lijst: per hoofdbedrijf de bv's eronder. Losse kaarten staan er niet in. */
export function concerns<T extends Kern & Pick<Klant, "bedrijf">>(klanten: T[]): Map<string, Concern<T>> {
  const perId = new Map(klanten.map((k) => [k.id, k]));
  const uit = new Map<string, Concern<T>>();
  for (const k of klanten) {
    if (!k.hoofd_id) continue;
    const c = uit.get(k.hoofd_id) || { hoofd: perId.get(k.hoofd_id) || null, hoofdId: k.hoofd_id, leden: [] };
    c.leden.push(k);
    uit.set(k.hoofd_id, c);
  }
  for (const c of uit.values()) c.leden.sort((a, b) => a.bedrijf.localeCompare(b.bedrijf, "nl"));
  return uit;
}

/** Het concern van deze kaart, of null als hij los staat. */
export function concernVan<T extends Kern & Pick<Klant, "bedrijf">>(k: Kern, alle: Map<string, Concern<T>>): Concern<T> | null {
  return alle.get(werkgeverId(k)) || null;
}

export type WerkgeverTelling = Record<KlantStatus, number> & {
  /** Alle werkgevers: een concern telt één keer. */
  werkgevers: number;
  /** Alle kaarten, dus elke bv apart. */
  kaarten: number;
};

/**
 * Werkgevers tellen in plaats van kaarten. Per kolom telt een concern één
 * keer, hoeveel bv's er ook in die kolom staan. Staat een concern in twee
 * kolommen (één bv is klant, voor de volgende ligt een offerte uit), dan telt
 * het in beide: het is klant én er loopt een offerte.
 */
export function werkgeverTelling(klanten: (Kern & Pick<Klant, "status">)[]): WerkgeverTelling {
  const per: Record<KlantStatus, Set<string>> = { lead: new Set(), gesprek: new Set(), offerte: new Set(), akkoord: new Set(), inrichten: new Set(), klant: new Set(), inactief: new Set() };
  const alle = new Set<string>();
  for (const k of klanten) {
    const w = werkgeverId(k);
    per[k.status].add(w);
    alle.add(w);
  }
  return {
    lead: per.lead.size, gesprek: per.gesprek.size, offerte: per.offerte.size, akkoord: per.akkoord.size, inrichten: per.inrichten.size, klant: per.klant.size, inactief: per.inactief.size,
    werkgevers: alle.size, kaarten: klanten.length,
  };
}

/**
 * De bv's van één werkgever bij elkaar houden in een al gesorteerde kolom: het
 * concern staat op de plek van zijn dringendste kaart, het hoofdbedrijf eerst.
 */
export function bijElkaar<T extends Kern>(kaarten: T[]): T[] {
  const groepen = new Map<string, T[]>();
  for (const k of kaarten) {
    const w = werkgeverId(k);
    const g = groepen.get(w) || [];
    if (k.hoofd_id) g.push(k);
    else g.unshift(k);
    groepen.set(w, g);
  }
  return [...groepen.values()].flat();
}

export type Ingeklapt<T> = {
  kaart: T;
  /** Op de eerste kaart van een concern: de andere kaarten van dezelfde werkgever in deze lijst. Anders leeg. */
  bvs: T[];
  /** Een bv die zichtbaar is omdat het concern is uitgeklapt. */
  kind: boolean;
};

/**
 * Per werkgever alleen de eerste kaart tonen (het hoofdbedrijf, als dat in de
 * lijst staat) en de bv's eronder inklappen (Rens, 8 dec 2026: "alleen de
 * hoofd bv, niet alle bv's"). Wat in `open` staat (het id van de werkgever) is
 * uitgeklapt; met `alles` (bij zoeken of een filter op één concern) staat
 * alles open. De volgorde van de lijst blijft; de bv's komen direct onder de
 * eerste kaart.
 */
export function inklappen<T extends Kern>(kaarten: T[], open: ReadonlySet<string> = new Set(), alles = false): Ingeklapt<T>[] {
  const groepen = new Map<string, T[]>();
  for (const k of bijElkaar(kaarten)) {
    const w = werkgeverId(k);
    groepen.set(w, [...(groepen.get(w) || []), k]);
  }
  const uit: Ingeklapt<T>[] = [];
  for (const [w, groep] of groepen) {
    const [eerste, ...rest] = groep;
    uit.push({ kaart: eerste, bvs: rest, kind: false });
    if (alles || open.has(w)) for (const k of rest) uit.push({ kaart: k, bvs: [], kind: true });
  }
  return uit;
}

/** Hoeveel werkgevers er achter deze kaarten zitten. */
export function aantalWerkgevers(klanten: Kern[]): number {
  return new Set(klanten.map(werkgeverId)).size;
}

/** "12 werkgevers", en als er concerns tussen zitten "12 werkgevers · 15 bv's". */
export function werkgeversTekst(werkgevers: number, kaarten: number, woord: [string, string] = ["werkgever", "werkgevers"]): string {
  const basis = `${werkgevers} ${werkgevers === 1 ? woord[0] : woord[1]}`;
  return kaarten > werkgevers ? `${basis} · ${kaarten} bv's` : basis;
}

/* ---------- wie kun je koppelen, en wie hoort er waarschijnlijk bij ---------- */

/** Mailadressen waar iedereen een adres kan hebben: zeggen niets over het bedrijf. */
const VRIJE_DOMEINEN = new Set([
  "gmail.com", "hotmail.com", "hotmail.nl", "outlook.com", "outlook.nl", "live.nl", "live.com", "icloud.com", "me.com", "yahoo.com", "yahoo.nl",
  "ziggo.nl", "kpnmail.nl", "planet.nl", "home.nl", "xs4all.nl", "hetnet.nl", "upcmail.nl", "telfort.nl", "casema.nl", "msn.com", "proton.me", "protonmail.com",
]);

/** Woorden waar veel bedrijfsnamen mee beginnen: geen aanwijzing voor een concern. */
const ALGEMEEN = new Set([
  "de", "het", "een", "van", "den", "der", "ter", "ten", "en", "stichting", "vereniging", "groep", "group", "bedrijf", "nederland", "the", "bureau", "bakkerij",
  "transport", "zorg", "zorggroep", "kinderopvang", "installatiebedrijf", "schildersbedrijf", "hoveniersbedrijf", "adviesbureau", "bouwbedrijf", "taxi", "garage",
  "autobedrijf", "praktijk", "restaurant", "hotel", "cafe", "administratiekantoor", "uitzendbureau", "makelaardij", "apotheek", "tandartspraktijk",
]);

function mailDomein(email: string | null | undefined): string {
  const d = (email || "").toLowerCase().split("@")[1] || "";
  return d && !VRIJE_DOMEINEN.has(d) ? d : "";
}

function websiteDomein(site: string | null | undefined): string {
  return (site || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
}

/** Het eerste woord van de naam dat iets zegt: "van der Valk Hotels" → "valk". */
function kernwoord(sleutel: string | null | undefined): string {
  return (sleutel || "").split(" ").find((w) => w.length >= 4 && !ALGEMEEN.has(w)) || "";
}

const cijfers = (s: string | null | undefined) => (s || "").replace(/\D/g, "").replace(/^31/, "0");

export type Kandidaat<T> = { klant: T; reden: string | null };

type KoppelVelden = Kern & Pick<Klant, "bedrijf" | "sleutel" | "email" | "telefoon" | "contactpersoon"> & Partial<Pick<Klant, "website" | "algemeen_email" | "factuur_email" | "bezoek_postcode" | "bezoekadres">>;

/** Waarom twee kaarten waarschijnlijk dezelfde werkgever zijn, of null. De sterkste aanwijzing eerst. */
export function lijktOp(a: KoppelVelden, b: KoppelVelden): string | null {
  const da = new Set([mailDomein(a.email), mailDomein(a.algemeen_email), mailDomein(a.factuur_email), websiteDomein(a.website)].filter(Boolean));
  const db = [mailDomein(b.email), mailDomein(b.algemeen_email), mailDomein(b.factuur_email), websiteDomein(b.website)].filter(Boolean);
  const domein = db.find((d) => da.has(d));
  if (domein) return `zelfde domein (${domein})`;
  const ta = cijfers(a.telefoon);
  if (ta.length >= 9 && ta === cijfers(b.telefoon)) return "zelfde telefoonnummer";
  const pa = (a.bezoek_postcode || "").replace(/\s/g, "").toUpperCase();
  if (pa && a.bezoekadres && pa === (b.bezoek_postcode || "").replace(/\s/g, "").toUpperCase() && a.bezoekadres.trim().toLowerCase() === (b.bezoekadres || "").trim().toLowerCase()) return "zelfde bezoekadres";
  const ka = kernwoord(a.sleutel);
  if (ka && ka === kernwoord(b.sleutel)) return `naam begint ook met "${ka}"`;
  const ca = (a.contactpersoon || "").trim().toLowerCase();
  if (ca.includes(" ") && ca === (b.contactpersoon || "").trim().toLowerCase()) return "zelfde contactpersoon";
  return null;
}

/**
 * Met welke kaarten je deze kunt koppelen: alles behalve de kaart zelf en wat
 * al in hetzelfde concern zit. Wat er waarschijnlijk bij hoort staat bovenaan,
 * met de reden erbij; de rest op naam.
 */
export function koppelKandidaten<T extends KoppelVelden>(k: KoppelVelden, klanten: T[]): Kandidaat<T>[] {
  const eigen = werkgeverId(k);
  const uit = klanten.filter((x) => x.id !== k.id && werkgeverId(x) !== eigen).map((x) => ({ klant: x, reden: lijktOp(k, x) }));
  return uit.sort((a, b) => Number(Boolean(b.reden)) - Number(Boolean(a.reden)) || a.klant.bedrijf.localeCompare(b.klant.bedrijf, "nl"));
}

export type Voorstel<T> = { a: T; b: T; reden: string };

/**
 * Kaarten die waarschijnlijk bij elkaar horen en nog niet gekoppeld zijn, voor
 * de strook boven het bord. Alleen de sterke aanwijzingen (domein, telefoon,
 * adres): een naam die op een andere lijkt is te vaak toeval om ermee te
 * leuren. Per paar één voorstel; wat is weggeklikt (`genegeerd`, "idA|idB")
 * komt niet terug.
 */
export function koppelVoorstellen<T extends KoppelVelden>(klanten: T[], genegeerd: ReadonlySet<string> = new Set()): Voorstel<T>[] {
  // Per aanwijzing een bakje, zodat een bord met duizend kaarten niet elk paar hoeft te vergelijken.
  const bakjes = new Map<string, T[]>();
  const leg = (sleutel: string, k: T) => {
    const l = bakjes.get(sleutel) || [];
    if (!l.includes(k)) l.push(k);
    bakjes.set(sleutel, l);
  };
  for (const k of klanten) {
    for (const d of [mailDomein(k.email), mailDomein(k.algemeen_email), mailDomein(k.factuur_email), websiteDomein(k.website)]) if (d) leg(`d:${d}`, k);
    const t = cijfers(k.telefoon);
    if (t.length >= 9) leg(`t:${t}`, k);
    const pc = (k.bezoek_postcode || "").replace(/\s/g, "").toUpperCase();
    if (pc && k.bezoekadres) leg(`a:${pc}|${k.bezoekadres.trim().toLowerCase()}`, k);
  }
  const gezien = new Set<string>();
  const uit: Voorstel<T>[] = [];
  for (const groep of bakjes.values()) {
    for (let i = 0; i < groep.length; i++) {
      for (let j = i + 1; j < groep.length; j++) {
        const [a, b] = [groep[i], groep[j]];
        const paar = paarSleutel(a.id, b.id);
        if (werkgeverId(a) === werkgeverId(b) || genegeerd.has(paar) || gezien.has(paar)) continue;
        const reden = lijktOp(a, b);
        if (!reden) continue;
        gezien.add(paar);
        uit.push({ a, b, reden });
      }
    }
  }
  return uit.sort((x, y) => x.a.bedrijf.localeCompare(y.a.bedrijf, "nl"));
}

const TRECHTER: KlantStatus[] = ["inactief", "lead", "gesprek", "offerte", "akkoord", "inrichten", "klant"];

/**
 * Wie van twee losse kaarten het hoofdbedrijf wordt als je een voorstel
 * aanneemt: de naam die het zegt (groep, holding, beheer), anders wie het
 * verst in de trechter staat, anders de kaart die het langst op het bord
 * staat. Wisselen kan daarna in het paneel.
 */
export function kiesHoofd<T extends Pick<Klant, "bedrijf" | "status" | "created_at">>(a: T, b: T): T {
  const moeder = (k: T) => /\b(groep|group|holding|beheer|concern)\b/i.test(k.bedrijf);
  if (moeder(a) !== moeder(b)) return moeder(a) ? a : b;
  const verschil = TRECHTER.indexOf(a.status) - TRECHTER.indexOf(b.status);
  if (verschil !== 0) return verschil > 0 ? a : b;
  return a.created_at <= b.created_at ? a : b;
}

export function paarSleutel(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}
