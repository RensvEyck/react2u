import type { Application, Vacancy } from "./types";
import { vul, type Taal } from "./taal";
import { woordenboek } from "./woordenboek";
import { isExpired } from "./retention";

/*
 * Bezette functies en hun talentpool (HALO-herstelplan v2, 10 december 2026).
 *
 * Een gesloten vacature is een functiepagina: hetzelfde adres, de tekst over
 * het werk met salaris en uren, de melding "Op dit moment is deze plek bezet"
 * en een formulier "Laat je gegevens achter". Wie zich daar inschrijft, is
 * een sollicitatie met `talentpool = true` (migratie 0067) en toestemming om
 * een jaar te bewaren. Gaat de plek weer open, dan mailt het beheer die mensen
 * in één keer (kandidaatmail "plek_open") en krijgt de pagina weer een
 * JobPosting met een nieuwe datePosted.
 *
 * Alles hier is zonder server-afhankelijkheden: de site, het beheer en de
 * tests gebruiken dezelfde regels.
 */

/**
 * Sinds wanneer een gesloten vacature een functiepagina is. De sitemap geeft
 * zo'n pagina minstens deze datum, zodat Google ziet dat er iets veranderd is
 * (het herstelplan vraagt om "een nieuwe lastmod").
 */
export const FUNCTIEPAGINA_SINDS = "2026-12-10T12:00:00Z";

/** Een gesloten vacature is een bezette functie. */
export const isBezet = (v: Pick<Vacancy, "status">) => v.status === "closed";

/** Gelijk aan TITLE_MAX in lib/seo.ts (daar niet geïmporteerd: seo.ts gebruikt dit bestand). */
export const TITEL_MAX = 60;

/**
 * De titel van een bezette functiepagina: de functie voorop, niet "vervuld".
 * Met het merk erin, dus zonder sjabloon erachter (zie de routes). Past
 * "… bij React2u • Talentpool" niet in 60 tekens, dan "… • React2u": de
 * functie blijft dan heel in het zoekresultaat.
 */
export function functieTitel(titel: string, taal: Taal): string {
  const d = woordenboek(taal).vacatures.detail;
  const lang = vul(d.functieTitel, { titel: titel.trim() });
  return lang.length <= TITEL_MAX ? lang : vul(d.functieTitelKort, { titel: titel.trim() });
}

/** De meta-omschrijving van een bezette functiepagina: het werk, en wat je nu kunt doen. */
export function functieOmschrijving(titel: string, taal: Taal): string {
  return vul(woordenboek(taal).vacatures.detail.functieOmschrijving, { titel: titel.trim() });
}

/**
 * Een functietitel midden in een zin: "Bedrijfspsycholoog" wordt
 * "bedrijfspsycholoog" ("… als bedrijfspsycholoog"), maar een afkorting
 * vooraan blijft staan ("RI&E-adviseur", "ZZP-casemanager", "A&O-deskundige").
 */
export function functieInZin(titel: string): string {
  const t = titel.trim();
  return /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}

/** De lastmod van een bezette functiepagina in de sitemap. */
export function functieDatum(v: Pick<Vacancy, "updated_at">): Date {
  return new Date(Math.max(new Date(v.updated_at).getTime() || 0, new Date(FUNCTIEPAGINA_SINDS).getTime()));
}

type Vorige = Pick<Vacancy, "status" | "published_at"> | null | undefined;

/**
 * De publicatiedatum (`published_at`, de `datePosted` van de JobPosting) na
 * opslaan. De eerste publicatie zet hem; daarna blijft hij staan, behalve bij
 * heropenen: gaat een bezette plek weer open, dan is dat een nieuwe vacature
 * voor Google for Jobs, met een nieuwe datePosted en dus een nieuwe
 * validThrough (lib/vacatures.ts `geldigTot`).
 */
export function publicatieDatum(vorige: Vorige, status: string, nu = new Date()): string | null {
  if (status !== "published") return vorige?.published_at ?? null;
  if (!vorige?.published_at || vorige.status === "closed") return nu.toISOString();
  return vorige.published_at;
}

/**
 * Een einddatum die bij heropenen al voorbij is, vervalt: anders gaat de
 * vacature open met een JobPosting die al verlopen is. Zonder einddatum geldt
 * de vacature 90 dagen (GELDIG_DAGEN).
 */
export function einddatumBijOpslaan(validThrough: string | null, status: string, vorige: Vorige, nu = new Date()): string | null {
  if (!validThrough) return null;
  const heropend = status === "published" && vorige?.status === "closed";
  return heropend && validThrough < nu.toISOString().slice(0, 10) ? null : validThrough;
}

type Inschrijving = Pick<Application, "talentpool" | "status" | "created_at" | "retain_longer" | "mails">;

/**
 * Wie er op deze plek wacht: ingeschreven via de functiepagina, nog binnen de
 * bewaartermijn, en niet al aangenomen of afgewezen.
 */
export function wachtenden<T extends Inschrijving>(apps: T[], nu = new Date()): T[] {
  return apps.filter((a) => a.talentpool === true && !isExpired(a, nu) && a.status !== "aangenomen" && a.status !== "afgewezen");
}

/** Kreeg deze persoon de mail "de plek is weer open" sinds de plek (opnieuw) openging? */
export function plekOpenGemaild(a: Pick<Application, "mails">, sinds: string | null): string | null {
  const vanaf = sinds ? new Date(sinds).getTime() : 0;
  const m = (a.mails || []).filter((x) => x.sjabloon === "plek_open" && new Date(x.at).getTime() >= vanaf).at(-1);
  return m?.at ?? null;
}

/**
 * Wie het beheer nu moet mailen: alleen als de plek open is, en alleen wie
 * sinds die opening nog niets kreeg. Een tweede keer heropenen mailt opnieuw.
 */
export function teMailen<T extends Inschrijving>(apps: T[], v: Pick<Vacancy, "status" | "published_at">, nu = new Date()): T[] {
  if (v.status !== "published") return [];
  return wachtenden(apps, nu).filter((a) => !plekOpenGemaild(a, v.published_at));
}
