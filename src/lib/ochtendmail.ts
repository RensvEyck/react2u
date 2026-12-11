/**
 * De ochtendmail (api/cron/klantenbord): elke werkdag één mail per collega
 * met het salesrecht: wat vandaag moet en te laat is (eerst wat van jou is),
 * wat klanten gisteren deden (een offerte bekeken, getekend, onderdelen
 * gekozen), wat er volgens de modules opgevolgd moet worden en wie op de
 * bellijst beloofde terug te bellen. Puur: de cron haalt de rijen op en mailt
 * (lib/mail.ts); dit bepaalt de inhoud.
 *
 * Eigenaar is vrije tekst op de kaart ("Cindy", "Rens van Eyck"); van wie iets
 * is weten we door de eerste naam tegen het e-mailadres van de collega te
 * houden: "cindy" in cindy.faro@react2u.nl. Zonder match hoort het bij het
 * team, en dat staat in elke mail onder "Rest van het team".
 */

import { actieStand, dagenTussen, type Gesprek, type Klant } from "./klanten";
import type { Signaal } from "./opvolgen";

export type OchtendRegel = { bedrijf: string; tekst: string; sub: string | null; href: string };
/** Een deel met een kop en regels; `meer` is een link onder de regels als er meer is dan de mail toont. */
export type OchtendDeel = { kop: string; regels: OchtendRegel[]; meer?: { tekst: string; href: string } };
export type Ochtendmail = { onderwerp: string; aanhef: string; delen: OchtendDeel[]; acties: number; teLaat: number };

export type OchtendInvoer = {
  klanten: Klant[];
  /** Systeemregels sinds gistermorgen waar de klant zelf iets deed (contact en door = klant, of getekend). */
  gisteren: Gesprek[];
  signalen: Signaal[];
  vandaag: string;
  /** Waar de links naartoe gaan, zonder slash aan het eind. */
  basis: string;
  /** De bellijst (lib/belrij.ts): wie beloofde deze week terug te bellen, en hoeveel er in de voorraad ligt. */
  bellijst?: { beloofd: number; voorraad: number } | null;
};

/** Van wie is deze kaart: de eerste naam van de eigenaar staat in het e-mailadres van de collega. */
export function isVanMij(eigenaar: string | null | undefined, email: string): boolean {
  const naam = (eigenaar || "").trim().toLowerCase().split(/\s+/)[0];
  if (naam.length < 3) return false;
  const lokaal = email.toLowerCase().split("@")[0];
  return lokaal.includes(naam) || naam.includes(lokaal);
}

export const kortBedrijf = (b: string) => b.replace(/\s+(b\.?v\.?|n\.?v\.?|v\.?o\.?f\.?)\.?$/i, "");

/** "Offerte 2026-0012 bekeken" → "bekeek de offerte", voor in het onderwerp en de regel. */
export function watDeedDeKlant(tekst: string): string | null {
  const t = tekst.toLowerCase();
  if (/^offerte .* getekend/.test(t)) return "tekende de offerte";
  if (/^koos zelf onderdelen/.test(t)) return "koos onderdelen in de offerte";
  if (/^offerte .* bekeken$/.test(t)) return "bekeek de offerte";
  if (/^offerte .* afgewezen/.test(t)) return "wees de offerte af";
  if (/^vroeg een code aan/.test(t)) return "vroeg de code aan om te tekenen";
  if (/^brochure .* bekeken$/.test(t)) return "bekeek de brochure";
  if (/^contract .* getekend/.test(t)) return "tekende het contract";
  if (/^contract .* bekeken$/.test(t)) return "bekeek het contract";
  if (/^onboarding .* geopend$/.test(t)) return "opende de onboarding";
  if (/ ingevuld \(onboarding/.test(t)) return "vulde een document in";
  if (/^klant klaar met onboarding/.test(t)) return "leverde alles aan voor de onboarding";
  if (/ tekende de machtiging/.test(t)) return "liet een werknemer de machtiging tekenen";
  return null;
}

/** De link naar een kaart op het bord. */
export const kaartHref = (basis: string, k: Pick<Klant, "id">) => `${basis}/admin/klantenbord#klant-${k.id}`;

/**
 * De acties van vandaag en wat te laat is, op de kaarten die niet inactief
 * zijn: per kaart een regel, oudste afspraak eerst. Gedeeld met de salesmail
 * (lib/salesmail.ts), die het hele team in één lijst zet.
 */
export function actieRegels(klanten: Klant[], vandaag: string, basis: string): { k: Klant; regel: OchtendRegel; teLaat: boolean }[] {
  const uit: { k: Klant; regel: OchtendRegel; teLaat: boolean }[] = [];
  for (const k of klanten) {
    if (k.status === "inactief") continue;
    const a = actieStand(k, vandaag);
    if (a === "te_laat") {
      const d = dagenTussen(k.volgende_actie_op!, vandaag);
      uit.push({ k, teLaat: true, regel: { bedrijf: k.bedrijf, tekst: k.volgende_actie || "De volgende stap", sub: `${d} ${d === 1 ? "dag" : "dagen"} te laat${k.eigenaar ? ` · ${k.eigenaar}` : ""}`, href: kaartHref(basis, k) } });
    } else if (a === "vandaag") {
      uit.push({ k, teLaat: false, regel: { bedrijf: k.bedrijf, tekst: k.volgende_actie || "De volgende stap", sub: `vandaag${k.eigenaar ? ` · ${k.eigenaar}` : ""}`, href: kaartHref(basis, k) } });
    }
  }
  return uit.sort((a, b) => (a.k.volgende_actie_op || "").localeCompare(b.k.volgende_actie_op || ""));
}

/** Wat klanten zelf deden (bekeken, getekend, ingevuld), in gewone taal; regels die niets zeggen vallen weg. */
export function klantRegels(gesprekken: Gesprek[], klanten: Klant[], basis: string): OchtendRegel[] {
  const perId = new Map(klanten.map((k) => [k.id, k]));
  const uit: OchtendRegel[] = [];
  for (const g of gesprekken) {
    const k = perId.get(g.klant_id);
    const deed = watDeedDeKlant(g.tekst);
    if (!k || !deed) continue;
    uit.push({ bedrijf: k.bedrijf, tekst: `${kortBedrijf(k.bedrijf)} ${deed}`, sub: g.tekst, href: kaartHref(basis, k) });
  }
  return uit;
}

/** De warme en let-op-signalen uit de modules (lib/opvolgen.ts), hooguit acht; met het sitebezoek erbij als de klant net rondkeek. */
export function opvolgRegels(signalen: Signaal[], basis: string): OchtendRegel[] {
  return signalen
    .filter((s) => s.toon === "warm" || s.toon === "let-op")
    .slice(0, 8)
    .map((s) => ({ bedrijf: s.bedrijf, tekst: `${s.label}: ${kortBedrijf(s.bedrijf)}`, sub: [...s.details, ...(s.termijn ? [s.termijn] : []), ...(s.opSite ? [s.opSite] : [])].join(" · ") || null, href: `${basis}${s.href}` }));
}

/** De beloften op de bellijst als één regel, of null zonder beloften. */
export function belRegel(b: OchtendInvoer["bellijst"], basis: string): OchtendRegel | null {
  if (!b || b.beloofd <= 0) return null;
  return {
    bedrijf: `${b.beloofd} ${b.beloofd === 1 ? "bedrijf vroeg" : "bedrijven vroegen"} om deze week teruggebeld te worden`,
    tekst: "Ze staan in Vandaag, onder de werkrij.",
    sub: b.voorraad ? `Daarna nog ${b.voorraad} in de voorraad` : null,
    href: `${basis}/admin/klantenbord/vandaag#bellijst`,
  };
}

export function ochtendmail(i: OchtendInvoer, ontvanger: string): Ochtendmail | null {
  const teDoen = actieRegels(i.klanten, i.vandaag, i.basis);
  const mijn = teDoen.filter((x) => isVanMij(x.k.eigenaar, ontvanger));
  const rest = teDoen.filter((x) => !isVanMij(x.k.eigenaar, ontvanger));
  const teLaat = teDoen.filter((x) => x.teLaat).length;
  const gisteren = klantRegels(i.gisteren, i.klanten, i.basis);
  const opvolgen = opvolgRegels(i.signalen, i.basis);

  const delen: OchtendDeel[] = [];
  if (mijn.length) delen.push({ kop: "Voor jou", regels: mijn.map((x) => x.regel) });
  if (gisteren.length) delen.push({ kop: "Gisteren bij klanten", regels: gisteren });
  if (opvolgen.length) delen.push({ kop: "Opvolgen volgens de modules", regels: opvolgen });
  if (rest.length) delen.push({ kop: mijn.length ? "Rest van het team" : "Het team", regels: rest.map((x) => x.regel) });
  // De beloften op de bellijst zijn werk voor vandaag; de voorraad ligt er altijd en is geen nieuws.
  const bel = belRegel(i.bellijst, i.basis);
  if (bel) delen.push({ kop: "Bellijst", regels: [bel] });
  if (!delen.length) return null;

  const acties = teDoen.length;
  const hoogtepunt = gisteren[0]?.tekst ?? null;
  const onderwerp = [
    `Vandaag ${acties} ${acties === 1 ? "actie" : "acties"}`,
    teLaat ? `${teLaat} te laat` : "",
    hoogtepunt ? `${hoogtepunt.toLowerCase().startsWith(hoogtepunt[0].toLowerCase()) ? hoogtepunt : hoogtepunt}` : "",
  ].filter(Boolean).join(", ");
  return { onderwerp, aanhef: `Goedemorgen,`, delen, acties, teLaat };
}
