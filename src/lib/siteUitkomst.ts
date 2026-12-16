/**
 * Wat de bezoeker op een losse site (lib/losseSites.ts) in het hulpmiddel
 * invulde, in een paar regels tekst. Het formulier onderaan (SiteVraag) laat
 * die regels zien met een vinkje "Stuur mijn uitkomst mee"; aangevinkt gaan ze
 * als tekst in het bericht mee, zodat de casemanager belt met de situatie al
 * voor zich. Er gaat niets mee wat de bezoeker niet ziet staan.
 *
 * Rekent met dezelfde functies als de hulpmiddelen zelf, zodat de regels en
 * het scherm nooit uit elkaar lopen.
 */
import { CHECK_VRAGEN, RISICO_TEKST, uitkomst, type Antwoord as CheckAntwoord } from "./loonsanctieCheck";
import type { LosseSite } from "./losseSites";
import { datumKortNl, dagenTussen, opzegdatum } from "./overstap";
import { nogTeDoen, parseDatum, termijnen } from "./poortwachter";
import { gemist, telAntwoorden, VERGELIJK_VRAGEN, type Antwoord as VergelijkAntwoord } from "./vergelijker";

/** De twaalf stukken van het dossier, kort, zoals ze in de inhoudsopgave van de check staan. */
export const STUK: Record<string, string> = {
  ziekmelding: "Ziekmelding",
  dossier: "Alles vastgelegd",
  probleemanalyse: "Probleemanalyse",
  "plan-van-aanpak": "Plan van aanpak",
  "eigen-werk": "Eigen werk aangepast",
  werknemer: "Werknemer betrokken",
  evaluaties: "Evaluaties, elke zes weken",
  "ander-werk": "Ander werk onderzocht",
  "42-weken": "Melding bij UWV",
  arbeidsdeskundig: "Arbeidsdeskundig onderzoek",
  eerstejaarsevaluatie: "Eerstejaarsevaluatie",
  "tweede-spoor": "Tweede spoor",
};

/** De negen vragen van de vergelijker, kort, zoals ze op het scorebord staan. */
export const VERGELIJK_KORT: Record<string, string> = {
  cert: "Gecertificeerd",
  aanspreekpunt: "Vast aanspreekpunt",
  contact: "Contact binnen een werkdag",
  bedrijfsarts: "Bedrijfsarts binnen een week",
  kosten: "Kosten per onderdeel",
  nietin: "Wat er niet in zit",
  dossier: "Dossier online",
  preventie: "Preventie",
  overdracht: "Overdracht zonder gat",
};

/** Wat er in het geheugen van de pagina staat (SiteStaat), zonder de setters. */
export type Ingevuld = {
  checkAntwoorden: Partial<Record<string, CheckAntwoord>>;
  week: string;
  ziektedag: string;
  zoek: string;
  /** De naam van het gekozen onderwerp op verzuimvragen.nl, of null. */
  onderwerp: string | null;
  vergelijk: Record<string, VergelijkAntwoord>;
  namen: string[];
  /** Aantal werknemers uit de kostenvergelijking; leeg als de bezoeker het voorbeeld liet staan. */
  werknemers: string;
  einde: string;
  termijn: string;
  anders: string;
};

export type SiteUitkomst = {
  /** Eén regel, vet in het formulier: de kern. */
  kop: string;
  /** De rest, elk op een eigen regel. */
  regels: string[];
};

const lijst = (namen: string[]) => namen.join(", ");

function check(s: Ingevuld): SiteUitkomst | null {
  const week = /^\d{1,3}$/.test(s.week) && Number(s.week) > 0 ? Number(s.week) : null;
  const u = uitkomst(s.checkAntwoorden, week);
  const actueel = CHECK_VRAGEN.filter((v) => !u.nogNiet.includes(v));
  const beantwoord = actueel.filter((v) => s.checkAntwoorden[v.id]);
  if (!beantwoord.length) return null;
  const klaar = beantwoord.length === actueel.length;
  // Onderweg telt alleen wat beantwoord is; een open vraag is nog geen tekort.
  const gezien = klaar ? u : uitkomst(Object.fromEntries(actueel.map((v) => [v.id, s.checkAntwoorden[v.id] ?? "ja"])), week);
  const ontbreekt = gezien.zwak.filter((v) => v.antwoord === "nee").map((v) => STUK[v.id]);
  const onzeker = gezien.zwak.filter((v) => v.antwoord === "onbekend").map((v) => STUK[v.id]);
  const regels: string[] = [];
  if (ontbreekt.length) regels.push(`Ontbreekt: ${lijst(ontbreekt)}`);
  if (onzeker.length) regels.push(`Onzeker: ${lijst(onzeker)}`);
  if (!ontbreekt.length && !onzeker.length) regels.push("Niets ontbreekt in wat is beantwoord");
  if (week) regels.push(`Week van het verzuim: ${week}`);
  return {
    kop: `${RISICO_TEKST[gezien.risico].kop}, ${beantwoord.length} van ${actueel.length} vragen beantwoord`,
    regels,
  };
}

function poortwachter(s: Ingevuld, vandaag: Date): SiteUitkomst | null {
  const dag = parseDatum(s.ziektedag);
  if (!dag) return null;
  const dagen = dagenTussen(dag, vandaag);
  if (dagen < 0 || dagen > 760) return null;
  const { komend } = nogTeDoen(termijnen(dag).filter((t) => t.aard !== "herhalend"), vandaag);
  const volgende = komend[0];
  const regels = [`Nu in week ${Math.floor(dagen / 7) + 1} van het verzuim`];
  if (volgende) regels.push(`Eerstvolgende termijn: ${volgende.titel}, ${volgende.aard === "rond" ? "rond" : "uiterlijk"} ${datumKortNl(volgende.datum)}`);
  return { kop: `Eerste ziektedag: ${datumKortNl(dag)}`, regels };
}

function vragen(s: Ingevuld): SiteUitkomst | null {
  const zoek = s.zoek.trim().slice(0, 80);
  if (!zoek && !s.onderwerp) return null;
  return {
    kop: zoek ? `Zocht op: ${zoek}` : `Keek bij het onderwerp ${s.onderwerp}`,
    regels: zoek && s.onderwerp ? [`Onderwerp: ${s.onderwerp}`] : [],
  };
}

function vergelijker(s: Ingevuld): SiteUitkomst | null {
  const eigen = Object.fromEntries(VERGELIJK_VRAGEN.map((v) => [v.id, s.vergelijk[`${v.id}|0`]]).filter(([, a]) => a)) as Record<string, VergelijkAntwoord>;
  const ingevuld = Object.keys(eigen).length;
  if (!ingevuld) return null;
  const naam = (s.namen[0] || "").trim().slice(0, 60);
  const tel = telAntwoorden(eigen);
  const mist = gemist(eigen);
  const onzeker = VERGELIJK_VRAGEN.filter((v) => eigen[v.id] === "onbekend");
  const regels: string[] = [];
  if (mist.nee.length) regels.push(`Nee bij: ${lijst(mist.nee.map((v) => VERGELIJK_KORT[v.id]))}`);
  if (onzeker.length) regels.push(`Onzeker bij: ${lijst(onzeker.map((v) => VERGELIJK_KORT[v.id]))}`);
  const werknemers = s.werknemers.replace(/\D/g, "").slice(0, 6);
  if (werknemers && Number(werknemers) > 0) regels.push(`Aantal werknemers: ${Number(werknemers)}`);
  return {
    kop: `${naam ? `Huidige arbodienst ${naam}` : "Huidige arbodienst"}: ${tel.ja} van ${VERGELIJK_VRAGEN.length} keer ja, ${ingevuld} ingevuld`,
    regels,
  };
}

function overstappen(s: Ingevuld, vandaag: Date): SiteUitkomst | null {
  const einde = parseDatum(s.einde);
  const maanden = s.termijn === "anders" ? Math.min(12, Math.max(1, Number(s.anders) || 0)) : Number(s.termijn);
  if (!einde || !(maanden >= 1)) return null;
  const opzeggen = opzegdatum(einde, maanden);
  const over = dagenTussen(vandaag, opzeggen);
  return {
    kop: `Uiterlijk opzeggen: ${datumKortNl(opzeggen)}`,
    regels: [
      `Einddatum contract: ${datumKortNl(einde)}`,
      `Opzegtermijn: ${maanden} ${maanden === 1 ? "maand" : "maanden"}`,
      over >= 0 ? `Nog ${over} ${over === 1 ? "dag" : "dagen"} tot de opzegdatum` : "De opzegdatum is al voorbij",
    ],
  };
}

/** De uitkomst van het hulpmiddel van deze site, of null zolang er niets is ingevuld. */
export function siteUitkomst(slug: LosseSite["slug"], s: Ingevuld, vandaag: Date): SiteUitkomst | null {
  switch (slug) {
    case "loonsanctiecheck": return check(s);
    case "poortwachterwijzer": return poortwachter(s, vandaag);
    case "verzuimvragen": return vragen(s);
    case "arbodienstvergelijken": return vergelijker(s);
    case "arbodienstoverstappen": return overstappen(s, vandaag);
  }
}

/** Als tekst voor het bericht: de kop en de regels, elk op een eigen regel. */
export function uitkomstTekst(u: SiteUitkomst): string {
  return [u.kop, ...u.regels].join("\n");
}

/**
 * Wat de server van het veld `uitkomst` overneemt: gewone tekst, hooguit acht
 * regels en 900 tekens. Het veld komt uit de browser, dus het is invoer van
 * de bezoeker zoals de vraag zelf, geen vertrouwd gegeven.
 */
export function schoonUitkomst(ruw: string): string {
  return ruw
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .split(/\r?\n/)
    .map((r) => r.trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, 8)
    .join("\n")
    .slice(0, 900);
}
