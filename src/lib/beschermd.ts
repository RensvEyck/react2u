import { bedrijfSleutel } from "./klanten";

/**
 * Wie koude acquisitie nooit benadert: iedereen die React2u al kent, van het
 * klantenbord (alle statussen), offertes, brochures, contracten, onboardings,
 * evaluaties, losse opdrachten en partners. Niet de bellijst: bellen en mailen
 * zijn allebei koude acquisitie (Rens, 14 dec 2026, migratie 0070). De database
 * levert de lijst (`acquisitie_beschermd()`, migratie 0069); hier staat het herkennen,
 * puur en getest, zodat export, import, de webhook en de lijst voor Sellbird
 * precies hetzelfde beslissen.
 *
 * Herkend op:
 * - e-mailadres (exact, plus-tags tellen mee: jan+x@ is jan@);
 * - domein: van een e-mailadres of website, ook subdomeinen (mail.acme.nl
 *   valt onder acme.nl, notacme.nl niet). Gratis maildiensten komen niet als
 *   domein in de lijst (dat filtert de database), dus daar telt alleen het adres;
 * - bedrijfsnaam via dezelfde sleutel als het klantenbord (bedrijf_sleutel).
 */

export type BeschermdRij = { bron: string; sleutel: string | null; email: string | null; domein: string | null };

export type Bescherming = {
  emails: Map<string, string>;
  domeinen: Map<string, string>;
  bedrijven: Map<string, string>;
};

export type Treffer = { bron: string; waarop: "e-mailadres" | "domein" | "bedrijfsnaam"; waarde: string };

export const BRON_LABEL: Record<string, string> = {
  klantenbord: "klantenbord",
  offerte: "offerte",
  brochure: "brochure",
  contract: "contract",
  onboarding: "onboarding",
  evaluatie: "evaluatie",
  opdracht: "losse opdracht",
  partner: "partner",
};

export const bronLabel = (b: string) => BRON_LABEL[b] ?? b;

/** Een adres zonder plus-tag, in kleine letters; null als het geen adres is. */
export function normaalAdres(email: string | null | undefined): string | null {
  // Een punt aan het eind ("jan@bakker.nl.", overgetypt uit een zin) hoort niet bij het adres.
  const a = (email || "").trim().toLowerCase().replace(/^.*</, "").replace(/>.*$/, "").replace(/\.+$/, "");
  const i = a.lastIndexOf("@");
  if (i < 1 || i === a.length - 1) return null;
  return `${a.slice(0, i).split("+")[0]}@${a.slice(i + 1)}`;
}

/** De host van een e-mailadres of website: kleine letters, zonder www., poort of pad. */
export function hostVan(s: string | null | undefined): string | null {
  const h = (s || "").trim().toLowerCase().replace(/^.*@/, "").replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/:?#\s>].*$/, "").replace(/\.+$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(h) ? h : null;
}

/** Een sleutel van minder dan drie tekens ("bv", "a") herkent te veel. */
const bruikbareSleutel = (s: string | null | undefined): s is string => Boolean(s && s.replace(/\s/g, "").length >= 3);

export function maakBescherming(rijen: BeschermdRij[]): Bescherming {
  const b: Bescherming = { emails: new Map(), domeinen: new Map(), bedrijven: new Map() };
  for (const r of rijen) {
    const a = normaalAdres(r.email);
    if (a && !b.emails.has(a)) b.emails.set(a, r.bron);
    const d = hostVan(r.domein);
    if (d && !b.domeinen.has(d)) b.domeinen.set(d, r.bron);
    if (bruikbareSleutel(r.sleutel) && !b.bedrijven.has(r.sleutel)) b.bedrijven.set(r.sleutel, r.bron);
  }
  return b;
}

/** Het beschermde domein waar `host` onder valt (zelf of een bovenliggend domein), of null. */
function domeinTreffer(b: Bescherming, host: string | null): [string, string] | null {
  if (!host) return null;
  const delen = host.split(".");
  for (let i = 0; i < delen.length - 1; i++) {
    const d = delen.slice(i).join(".");
    const bron = b.domeinen.get(d);
    if (bron) return [d, bron];
  }
  return null;
}

/** Is dit contact of bedrijf beschermd? Geeft de eerste treffer, of null. */
export function beschermdDoor(b: Bescherming, wie: { email?: string | null; bedrijf?: string | null; website?: string | null }): Treffer | null {
  const a = normaalAdres(wie.email);
  if (a) {
    const bron = b.emails.get(a);
    if (bron) return { bron, waarop: "e-mailadres", waarde: a };
  }
  for (const h of [a ? hostVan(a) : null, hostVan(wie.website)]) {
    const t = domeinTreffer(b, h);
    if (t) return { bron: t[1], waarop: "domein", waarde: t[0] };
  }
  const s = bedrijfSleutel(wie.bedrijf);
  if (bruikbareSleutel(s)) {
    const bron = b.bedrijven.get(s);
    if (bron) return { bron, waarop: "bedrijfsnaam", waarde: wie.bedrijf!.trim() };
  }
  return null;
}

/** "staat op het klantenbord (domein korenaar.nl)" — voor meldingen en lijsten. */
export function trefferTekst(t: Treffer): string {
  return `staat al bij React2u (${bronLabel(t.bron)}, ${t.waarop} ${t.waarde})`;
}

/**
 * De lijst voor Sellbird (`sellbird suppressions add`, of compliance.do_not_contact):
 * eerst de domeinen, dan de losse adressen die niet al onder zo'n domein vallen.
 * Bedrijfsnamen kan Sellbird niet gebruiken; een bedrijf zonder e-mail of website
 * staat er dus niet in (dat bewaakt de admin zelf, bij export en import).
 */
export function nooitBenaderenLijst(rijen: BeschermdRij[]): string[] {
  const b = maakBescherming(rijen);
  const domeinen = [...b.domeinen.keys()].sort();
  const adressen = [...b.emails.keys()].filter((a) => !domeinTreffer(b, hostVan(a))).sort();
  return [...domeinen, ...adressen];
}
