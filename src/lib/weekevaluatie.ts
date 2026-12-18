/**
 * Weekevaluatie (migraties 0044 en 0045): de vaste vragen in drie lagen, welke
 * weken je nog mag invullen, kwartalen, gemiddelden en trends, de signalen bij
 * twee zware weken, wat er voor de kwartaalmeeting op tafel komt (doelen,
 * thema's, bespreekpunten, de maandvragen), wie welke week miste, de tekst van
 * de mails en de rijen voor de export.
 *
 * Puur, zonder database. Een week is zijn maandag (jjjj-mm-dd, ISO-week), net
 * als bij de uren (lib/uren.ts). Een week hoort bij de maand en het kwartaal
 * van zijn donderdag, zoals het ISO-weeknummer zelf.
 */

import { maandagVan, maandVanWeek, plusWeken, weekBereik, weekNummer } from "./uren";

/* ---------- de vragen ---------- */

/**
 * Wanneer een vraag gesteld wordt: elke week, in de laatste week van de maand
 * (toewijding en groei schommelen niet per week, en wekelijks vragen maakt
 * moe), of in de laatste week van het kwartaal (de terugblik voor de meeting).
 */
export type Moment = "week" | "maand" | "kwartaal";

/**
 * Wie welke vragen krijgt (0077). Het team (de casemanagers en de rest van de
 * collega's) krijgt de vragen over werkgeluk en werkdruk, kennis en het
 * dossierwerk. De twee directeuren delen met het team alleen het weekcijfer
 * en het veld om iets te melden; de rest is de sturing van een directieteam:
 * een prognose in nieuwe klanten, hoe zeker ze zijn van levering en omzet
 * (algemeen) of pijplijn, klantbehoud en aansluiting (commercieel), met bij
 * een 5 of lager de maatregel en de eigenaar, het besluit dat de directie
 * moet nemen met een voorstel erbij, en een weekdoel dat de week erna
 * terugkomt. Elke maand een toets op hoe de directie bestuurt, elk kwartaal
 * koers, doelen, risico en prioriteiten. Geen vragen over gevoel of werkdruk
 * voor de directie (Rens, 18 dec 2026: "de emotionele kant en werkdruk vragen
 * weghalen bij directie vragen"), geen vraag voor de bestuurder ("niet voor
 * de bestuurder"), en het niveau van een directieteam dat stuurt ("het moeten
 * echt directie vragen zijn van een serius directieteam"). Welke set iemand
 * heeft legt het beheer vast in weekevaluatie_rollen; de set van een
 * ingevulde week staat in de antwoorden zelf (`vragenset`), zodat een oude
 * week leesbaar blijft als iemand van rol wisselt.
 */
export type Vragenset = "team" | "algemeen_directeur" | "commercieel_directeur";
export type DirectieRol = Exclude<Vragenset, "team">;
export const DIRECTIE_ROLLEN: DirectieRol[] = ["algemeen_directeur", "commercieel_directeur"];
export const VRAGENSET_LABEL: Record<Vragenset, string> = {
  team: "Collega",
  algemeen_directeur: "Algemeen directeur",
  commercieel_directeur: "Commercieel directeur",
};

export function isDirectieRol(s: unknown): s is DirectieRol {
  return s === "algemeen_directeur" || s === "commercieel_directeur";
}

/** Een onbekende of lege waarde is het team. */
export function leesVragenset(s: unknown): Vragenset {
  return isDirectieRol(s) ? s : "team";
}

const IEDEREEN: Vragenset[] = ["team", "algemeen_directeur", "commercieel_directeur"];
const TEAM: Vragenset[] = ["team"];
const DIRECTIE: Vragenset[] = ["algemeen_directeur", "commercieel_directeur"];
const AD: Vragenset[] = ["algemeen_directeur"];
const CD: Vragenset[] = ["commercieel_directeur"];

/** Waar een vraag over gaat; zo groepeert het formulier en het overzicht. */
export type Thema = "werkgeluk" | "druk" | "kennis" | "directie" | "totaal" | "toewijding" | "koers" | "blijven";

export const THEMA_LABEL: Record<Thema, string> = {
  werkgeluk: "Werkgeluk",
  druk: "Druk",
  kennis: "Kennis",
  directie: "Sturing",
  totaal: "Alles bij elkaar",
  toewijding: "Toewijding",
  koers: "Koers",
  blijven: "Blijven",
};

export const WEEK_SCHALEN = [
  "energie", "plezier", "tijd", "emotie", "herstel", "kennis", "levering", "omzet", "teambeeld", "pijplijn", "klantbehoud", "aansluiting", "cijfer",
] as const;
export const MAAND_SCHALEN = [
  "trots", "inzet", "waardering", "ruimte", "geleerd", "steun",
  "eenlijn", "openheid", "afspraken", "mandaat", "onderbouwd", "aanhetbedrijf", "borging", "onderscheid",
] as const;
export const KWARTAAL_SCHALEN = ["blijven", "koers"] as const;
export type Schaal = (typeof WEEK_SCHALEN)[number] | (typeof MAAND_SCHALEN)[number] | (typeof KWARTAAL_SCHALEN)[number];

/**
 * Een aantal in plaats van een cijfer (0077): een schatting van de directie
 * in nieuwe klanten, die het overzicht later naast de werkelijkheid zet.
 */
export const GETALLEN = ["capaciteit", "prognose"] as const;
export type Getal = (typeof GETALLEN)[number];
export const MAX_GETAL = 50;

export const TEKST_SLEUTELS = [
  "cijfers_toelichting", "levering_wat", "omzet_wat", "pijplijn_wat", "klantbehoud_wat", "aansluiting_wat", "weekdoel_terug", "weekdoel",
  "hoogtepunt", "besluit", "organisatie", "markt", "knelpunt", "kennis_mist", "beter", "nodig", "volgende_week", "melding",
  "verspilling", "winverlies", "maand_toelichting",
  "blijven_waarom", "doelen_terug", "risico", "stoppen", "teamplan", "marktkeuze", "doelen_voorstel", "kwartaal_hoogtepunt", "kwartaal_anders",
] as const;
export type Tekstvraag = (typeof TEKST_SLEUTELS)[number];

/**
 * Waar een open vraag in het formulier staat: bij de cijfers, direct onder
 * het cijfer dat hem oproept (doorvraag), bij het weekdoel, in eigen woorden,
 * bij melden, bij de maandvragen of in de terugblik.
 */
export type Blok = "cijfers" | "doorvraag" | "weekdoel" | "woorden" | "melden" | "maand" | "terugblik";

export type Keuze = { sleutel: string; label: string };
export type KeuzeVeld = "knelpunt_themas" | "kennis_themas" | "melding_soort" | "markt_themas" | "risico_themas" | "weekdoel_stand";

/** Waar je tegenaan liep, als thema: per kwartaal te tellen. */
export const KNELPUNT_THEMAS: Keuze[] = [
  { sleutel: "werkdruk", label: "Werkdruk" },
  { sleutel: "kennis", label: "Kennis" },
  { sleutel: "klant", label: "Klant of werkgever" },
  { sleutel: "samenwerking", label: "Samenwerking" },
  { sleutel: "systemen", label: "Systemen" },
  { sleutel: "planning", label: "Planning" },
  { sleutel: "anders", label: "Iets anders" },
];

/** Welke kennis je miste: per kwartaal opgeteld is dat het opleidingsplan. */
export const KENNIS_THEMAS: Keuze[] = [
  { sleutel: "wetgeving", label: "Wet poortwachter en WIA" },
  { sleutel: "reintegratie", label: "Re-integratie spoor 1 en 2" },
  { sleutel: "gesprek", label: "Gesprekstechniek" },
  { sleutel: "systemen", label: "XpertSuite en systemen" },
  { sleutel: "sales", label: "Sales en offertes" },
  { sleutel: "anders", label: "Iets anders" },
];

/** Wat voor melding het is: één keuze, zodat Rens in één oogopslag ziet of het een zorg of een compliment is. */
export const MELDING_SOORTEN: Keuze[] = [
  { sleutel: "zorg", label: "Iets wat niet goed gaat" },
  { sleutel: "idee", label: "Een idee" },
  { sleutel: "compliment", label: "Een compliment" },
  { sleutel: "vraag", label: "Een vraag" },
  { sleutel: "anders", label: "Iets anders" },
];

/**
 * Wat de commercieel directeur in de markt hoorde: per kwartaal geteld is dat
 * de basis voor aanbod en prijzen. Ook wat aanspreekt, niet alleen bezwaren.
 */
export const MARKT_THEMAS: Keuze[] = [
  { sleutel: "prijs", label: "Prijs" },
  { sleutel: "concurrent", label: "Concurrent of huidige arbodienst" },
  { sleutel: "contract", label: "Contract loopt nog" },
  { sleutel: "dienst", label: "Dienst die we missen" },
  { sleutel: "timing", label: "Timing of budget" },
  { sleutel: "aanspreekt", label: "Wat aanspreekt" },
  { sleutel: "anders", label: "Iets anders" },
];

/** Het grootste risico voor het komende kwartaal, als thema: over de kwartalen heen te volgen. */
export const RISICO_THEMAS: Keuze[] = [
  { sleutel: "klanten", label: "Klanten en omzet" },
  { sleutel: "bezetting", label: "Bezetting en werkdruk" },
  { sleutel: "kwaliteit", label: "Kwaliteit en termijnen" },
  { sleutel: "regels", label: "Wet- en regelgeving" },
  { sleutel: "concurrentie", label: "Concurrentie" },
  { sleutel: "systemen", label: "Systemen en gegevens" },
  { sleutel: "anders", label: "Iets anders" },
];

/** Of het weekdoel van vorige week gehaald is: de week erna, één keuze. */
export const WEEKDOEL_STANDEN: Keuze[] = [
  { sleutel: "gehaald", label: "Gehaald" },
  { sleutel: "deels", label: "Deels" },
  { sleutel: "niet", label: "Niet gehaald" },
];

export const KEUZES: Record<KeuzeVeld, Keuze[]> = {
  knelpunt_themas: KNELPUNT_THEMAS, kennis_themas: KENNIS_THEMAS, melding_soort: MELDING_SOORTEN, markt_themas: MARKT_THEMAS, risico_themas: RISICO_THEMAS,
  weekdoel_stand: WEEKDOEL_STANDEN,
};

/** Keuzes waarvan er maar één mag (rondjes in plaats van vinkjes). Bewaard als lijst met één element, net als de rest. */
export const ENKELE_KEUZE: KeuzeVeld[] = ["melding_soort", "weekdoel_stand"];

type Basis = {
  /** Wie deze vraag krijgt. */
  voor: Vragenset[];
  /** Een andere uitleg voor een set, zonder de vraag zelf te veranderen (dan breekt de trend niet). */
  hintVoor?: Partial<Record<Vragenset, string>>;
};
export type SchaalVraag = Basis & {
  sleutel: Schaal; soort: "schaal"; moment: Moment; thema: Thema;
  label: string; kort: string; hint: string; laag: string; hoog: string;
};
export type TekstVraag = Basis & {
  sleutel: Tekstvraag; soort: "tekst"; moment: Moment; thema: Thema; blok: Blok;
  label: string; kort: string; hint: string; voorbeeld: string;
  /** Een ander voorbeeld voor een set. */
  voorbeeldVoor?: Partial<Record<Vragenset, string>>;
  /** Een rij keuzes erboven, die per kwartaal geteld worden. */
  keuzes?: KeuzeVeld;
  /** Alleen gevraagd als deze schaal laag is: wie zijn kennis een 8 geeft, hoeft niet te zeggen wat hij miste. */
  alleenAls?: { schaal: Schaal; max: number };
  /** Alleen gevraagd als er vorige week een weekdoel stond; de keuze is dan verplicht. */
  alleenMetWeekdoel?: true;
  /** Kan aangevinkt worden om mee te nemen naar de kwartaalmeeting. */
  bespreekbaar: boolean;
};
/** Een aantal van 0 tot MAX_GETAL, verplicht als hij gevraagd wordt. */
export type GetalVraag = Basis & {
  sleutel: Getal; soort: "getal"; moment: Moment; thema: Thema;
  label: string; kort: string; hint: string;
  /** Wat er geteld wordt, achter het invulvak: "nieuwe klanten". */
  eenheid: string;
};
export type Vraag = SchaalVraag | TekstVraag | GetalVraag;

const EENS = { laag: "helemaal niet mee eens", hoog: "helemaal mee eens" };

/**
 * De vaste lijst, in de volgorde van het formulier. Elke schaal is een cijfer
 * van 1 tot 10 en hoger is altijd beter, zodat een trend over een kwartaal in
 * één richting te lezen is. Elke week dezelfde woorden: een andere formulering
 * is een andere vraag, en dan breekt de trend.
 *
 * Bewust niet gevraagd: alles over gezondheid (klachten, slaap, medicijnen).
 * Een werkgever mag geen medische gegevens vastleggen; we vragen naar het werk.
 *
 * Een vraag erbij is hier een regel; de database bewaart de antwoorden als
 * jsonb op deze sleutels. Een sleutel hernoemen maakt oude antwoorden onvindbaar.
 */
export const VRAGEN: Vraag[] = [
  // Elke week: werkgeluk, druk en kennis (of de rol), plus het cijfer.
  { sleutel: "energie", voor: TEAM, soort: "schaal", moment: "week", thema: "werkgeluk", label: "Met hoeveel energie ging je deze week aan het werk?", kort: "Energie", hint: "Niet hoe druk het was, maar hoe je erin zat.", laag: "leeg", hoog: "vol energie" },
  { sleutel: "plezier", voor: TEAM, soort: "schaal", moment: "week", thema: "werkgeluk", label: "Hoeveel plezier had je in je werk?", kort: "Plezier", hint: "In het werk zelf: de gesprekken, de dossiers, de klanten.", laag: "geen", hoog: "veel" },
  { sleutel: "tijd", voor: TEAM, soort: "schaal", moment: "week", thema: "druk", label: "Paste het werk in de tijd die je had?", kort: "Werk paste in de tijd", hint: "Dossiers, telefoontjes, deadlines: kon je het af zonder te jagen?", laag: "veel te veel", hoog: "paste ruim" },
  { sleutel: "emotie", voor: TEAM, soort: "schaal", moment: "week", thema: "druk", label: "Hoe goed kon je de emotionele kant van je werk dragen?", kort: "Emotioneel te dragen", hint: "Gesprekken met zieke werknemers en hun werkgevers kunnen zwaar zijn.", laag: "zwaar", hoog: "goed te dragen" },
  { sleutel: "herstel", voor: TEAM, soort: "schaal", moment: "week", thema: "druk", label: "Lukte het je om na het werk los te komen?", kort: "Loskomen na het werk", hint: "'s Avonds en in het weekend: was je hoofd ook vrij?", laag: "helemaal niet", hoog: "helemaal" },
  { sleutel: "kennis", voor: TEAM, soort: "schaal", moment: "week", thema: "kennis", label: "Kon je met je kennis uit de voeten bij wat er op je pad kwam?", kort: "Kennis", hint: "Wetgeving, re-integratie, gesprekken, systemen.", laag: "vaak niet", hoog: "altijd" },

  // De directie, als directieteam: eerst de prognose in nieuwe klanten (los
  // van elkaar, zodat de een de ander niet kleurt), dan hoe zeker ze zijn van
  // wat ze besturen. Een 5 of lager roept één doorvraag op, direct eronder:
  // wat er speelt, de maatregel en wie eigenaar is.
  { sleutel: "capaciteit", voor: AD, soort: "getal", moment: "week", thema: "directie", label: "Hoeveel nieuwe klanten kan de uitvoering de komende vier weken verantwoord starten?", kort: "Startcapaciteit", hint: "Met de bezetting van nu en zonder dat de kwaliteit zakt. Het overzicht zet het naast de prognose van de commercieel directeur.", eenheid: "nieuwe klanten" },
  { sleutel: "prognose", voor: CD, soort: "getal", moment: "week", thema: "directie", label: "Hoeveel nieuwe klanten tekenen er volgens jou de komende vier weken?", kort: "Prognose", hint: "Een getekend basiscontract is een nieuwe klant. Na vier weken zet het overzicht je prognose naast wat er werkelijk tekende, en naast wat de uitvoering kan starten.", eenheid: "nieuwe klanten" },
  { sleutel: "levering", voor: AD, soort: "schaal", moment: "week", thema: "directie", label: "Hoe zeker ben je dat we deze week alle afspraken met klanten zijn nagekomen?", kort: "Afspraken met klanten nagekomen", hint: "Wettelijke termijnen, terugkoppelingen, rapportages en reactietijden.", laag: "ernstige achterstand", hoog: "volledig op orde" },
  { sleutel: "levering_wat", voor: AD, soort: "tekst", moment: "week", thema: "directie", blok: "doorvraag", label: "Wat dreigt er mis te gaan, wat is de maatregel en wie is eigenaar?", kort: "Achterstand en maatregel", hint: "Je gaf een 5 of lager. Bij welke klant of in welk proces, met een eigenaar en een datum. Geen namen van zieke werknemers.", voorbeeld: "Bijvoorbeeld: drie probleemanalyses bij één klant lopen tegen de termijn. De casemanager rondt ze maandag af; ik controleer dinsdag.", alleenAls: { schaal: "levering", max: 5 }, bespreekbaar: true },
  { sleutel: "omzet", voor: AD, soort: "schaal", moment: "week", thema: "directie", label: "Hoe zeker ben je dat de omzet deze maand op koers ligt?", kort: "Omzet op koers", hint: "Declarabele uren, gefactureerd werk en wat klanten afnemen, tegen wat we deze maand nodig hebben.", laag: "ver eronder", hoog: "op of boven koers" },
  { sleutel: "omzet_wat", voor: AD, soort: "tekst", moment: "week", thema: "directie", blok: "doorvraag", label: "Wat drukt de omzet, en wat doen we eraan?", kort: "Wat de omzet drukt", hint: "Je gaf een 5 of lager. Waar het zit (uren, tarieven, een klant, de facturatie) en de eerste stap.", voorbeeld: "Bijvoorbeeld: de declarabele uren bleven op 61% door twee afwezige collega's. Vanaf maandag lopen de intakes via de planner.", alleenAls: { schaal: "omzet", max: 5 }, bespreekbaar: true },
  { sleutel: "teambeeld", voor: AD, soort: "schaal", moment: "week", thema: "directie", label: "Hoe sterk staat het team er deze week voor, volgens jou?", kort: "Het team, volgens jou", hint: "Inzet, samenwerking en belastbaarheid zoals jij het ziet. Het overzicht zet je inschatting naast het weekcijfer dat het team zichzelf gaf.", laag: "zorgelijk", hoog: "sterk" },
  { sleutel: "pijplijn", voor: CD, soort: "schaal", moment: "week", thema: "directie", label: "Hoe zeker ben je dat de pijplijn genoeg oplevert voor het volgende kwartaal?", kort: "Pijplijn volgend kwartaal", hint: "Gesprekken, open offertes en partners: zit er genoeg in de trechter voor de doelen van het volgende kwartaal?", laag: "veel te weinig", hoog: "ruim genoeg" },
  { sleutel: "pijplijn_wat", voor: CD, soort: "tekst", moment: "week", thema: "directie", blok: "doorvraag", label: "Waar zit het gat in de pijplijn, en wat doe je eraan?", kort: "Gat in de pijplijn", hint: "Je gaf een 5 of lager. Te weinig gesprekken, offertes die blijven liggen, een partner die stilvalt, en de eerste stap.", voorbeeld: "Bijvoorbeeld: zeven offertes staan langer dan drie weken open. Ik bel ze deze week allemaal na en vraag om een besluit.", alleenAls: { schaal: "pijplijn", max: 5 }, bespreekbaar: true },
  { sleutel: "klantbehoud", voor: CD, soort: "schaal", moment: "week", thema: "directie", label: "Hoe zeker ben je dat onze klanten tevreden zijn en blijven?", kort: "Klanten blijven", hint: "Signalen van ontevredenheid, verlengingen die eraan komen, klanten die minder afnemen.", laag: "klanten op het spel", hoog: "alle klanten stevig" },
  { sleutel: "klantbehoud_wat", voor: CD, soort: "tekst", moment: "week", thema: "directie", blok: "doorvraag", label: "Welke klant staat op het spel, waarom, en wat is het plan?", kort: "Klant op het spel", hint: "Je gaf een 5 of lager. De werkgever, de reden en wie wat doet voor wanneer.", voorbeeld: "Bijvoorbeeld: de transportgroep twijfelt over verlengen per 1 maart vanwege de reactietijden. Ik plan een evaluatie; de algemeen directeur kijkt naar de bezetting.", alleenAls: { schaal: "klantbehoud", max: 5 }, bespreekbaar: true },
  { sleutel: "aansluiting", voor: CD, soort: "schaal", moment: "week", thema: "directie", label: "Past wat we verkopen bij wat de uitvoering kan waarmaken?", kort: "Verkoop past bij uitvoering", hint: "Beloftes, startdata en maatwerk: kan de uitvoering het aan?", laag: "botst", hoog: "sluit naadloos" },
  { sleutel: "aansluiting_wat", voor: CD, soort: "tekst", moment: "week", thema: "directie", blok: "doorvraag", label: "Waar botst het, en wat spreken we af?", kort: "Waar het botst", hint: "Je gaf een 5 of lager. Een belofte, een startdatum, een klant die meer vraagt dan we afspraken, en wat er nu gebeurt.", voorbeeld: "Bijvoorbeeld: een werkgever wil per 1 januari starten met veertig werknemers; dat lukt pas in februari. Ik stel hem vandaag een gefaseerde start voor.", alleenAls: { schaal: "aansluiting", max: 5 }, bespreekbaar: true },
  { sleutel: "cijfer", voor: IEDEREEN, soort: "schaal", moment: "week", thema: "totaal", label: "Welk cijfer geef je deze week?", kort: "Cijfer", hint: "Alles bij elkaar.", hintVoor: { algemeen_directeur: "De week van React2u, alles bij elkaar: resultaat, klanten en uitvoering.", commercieel_directeur: "De week van React2u, alles bij elkaar: resultaat, klanten en uitvoering." }, laag: "slechte week", hoog: "topweek" },
  { sleutel: "cijfers_toelichting", voor: IEDEREEN, soort: "tekst", moment: "week", thema: "totaal", blok: "cijfers", label: "Wil je iets toelichten bij je cijfers?", kort: "Toelichting bij de cijfers", hint: "Waarom je energie laag was, of wat de week zo goed maakte.", hintVoor: { algemeen_directeur: "Wat er achter je cijfers zit, zodat je mededirecteur het niet hoeft te raden.", commercieel_directeur: "Wat er achter je cijfers zit, zodat je mededirecteur het niet hoeft te raden." }, voorbeeld: "Bijvoorbeeld: maandag twee ziekmeldingen tegelijk, daarna ging het beter.", voorbeeldVoor: { algemeen_directeur: "Bijvoorbeeld: omzet een 6, omdat de facturatie van november pas deze week de deur uitging.", commercieel_directeur: "Bijvoorbeeld: pijplijn een 6; genoeg gesprekken, maar weinig werkgevers boven de twintig werknemers." }, bespreekbaar: true },

  // Het weekdoel van de directie: één resultaat, de week erna komt het terug.
  { sleutel: "weekdoel_terug", voor: DIRECTIE, soort: "tekst", moment: "week", thema: "directie", blok: "weekdoel", label: "Heb je je weekdoel van vorige week gehaald?", kort: "Weekdoel van vorige week", hint: "Kies wat klopt en schrijf erbij wat hielp, of wat het tegenhield.", voorbeeld: "Bijvoorbeeld: de planning staat, maar het gesprek met het team schoof naar maandag.", keuzes: "weekdoel_stand", alleenMetWeekdoel: true, bespreekbaar: true },
  { sleutel: "weekdoel", voor: DIRECTIE, soort: "tekst", moment: "week", thema: "directie", blok: "weekdoel", label: "Welk resultaat moet er volgende week staan?", kort: "Weekdoel", hint: "Eén resultaat, zo concreet dat je volgende week ja of nee kunt zeggen.", voorbeeld: "Bijvoorbeeld: de planning voor januari staat en is met het team besproken.", voorbeeldVoor: { commercieel_directeur: "Bijvoorbeeld: de drie open offertes nagebeld en een afspraak met de bouwgroep in Venlo." }, bespreekbaar: false },

  { sleutel: "hoogtepunt", voor: TEAM, soort: "tekst", moment: "week", thema: "werkgeluk", blok: "woorden", label: "Wat was je hoogtepunt van de week?", kort: "Hoogtepunt", hint: "Groot of klein. Twee zinnen zijn genoeg.", voorbeeld: "Bijvoorbeeld: twee werknemers zijn weer gestart, en de werkgever belde zelf om te bedanken.", bespreekbaar: true },
  { sleutel: "organisatie", voor: AD, soort: "tekst", moment: "week", thema: "directie", blok: "woorden", label: "Wat speelt er in de organisatie dat de directie moet weten?", kort: "Uit de organisatie", hint: "Bezetting, kwaliteit, samenwerking, een collega die groeit of vastloopt. Geen namen van zieke werknemers en geen medische details. Niets? Laat het leeg.", voorbeeld: "Bijvoorbeeld: de intakes gaan steeds zelfstandiger; de planning loopt op dinsdag vast door het CM-overleg.", bespreekbaar: true },
  { sleutel: "markt", voor: CD, soort: "tekst", moment: "week", thema: "directie", blok: "woorden", label: "Wat hoorde je deze week in de markt dat de directie moet weten?", kort: "Uit de markt", hint: "Bezwaren, vragen, wat concurrenten doen, en wat juist aanspreekt. Per kwartaal geteld is dit de basis voor aanbod en prijzen.", voorbeeld: "Bijvoorbeeld: twee werkgevers vonden de opzegtermijn bij hun arbodienst een drempel om over te stappen.", keuzes: "markt_themas", bespreekbaar: true },
  { sleutel: "besluit", voor: DIRECTIE, soort: "tekst", moment: "week", thema: "directie", blok: "woorden", label: "Welk besluit moet de directie nemen, en wat stel je voor?", kort: "Besluit gevraagd", hint: "Wat je niet alleen beslist, of wat al te lang ligt. Met je voorstel erbij komt het op de agenda van het directieoverleg. Niets? Laat het leeg.", voorbeeld: "Bijvoorbeeld: een vierde casemanager. Voorstel: de vacature in januari openzetten, want vanaf februari is de startcapaciteit op.", voorbeeldVoor: { commercieel_directeur: "Bijvoorbeeld: een vaste prijs voor werkgevers onder de tien werknemers. Voorstel: drie maanden proef in Limburg, daarna evalueren." }, bespreekbaar: true },
  { sleutel: "knelpunt", voor: TEAM, soort: "tekst", moment: "week", thema: "druk", blok: "woorden", label: "Waar liep je tegenaan?", kort: "Knelpunt", hint: "Kies wat erbij past en schrijf er een zin bij. Niets? Laat het leeg.", voorbeeld: "Bijvoorbeeld: de bedrijfsarts was pas donderdag beschikbaar, de werkgever belde drie keer.", keuzes: "knelpunt_themas", bespreekbaar: true },
  { sleutel: "kennis_mist", voor: TEAM, soort: "tekst", moment: "week", thema: "kennis", blok: "woorden", label: "Welke kennis miste je?", kort: "Kennis gemist", hint: "Omdat je kennis een 6 of lager kreeg: waar zat het?", voorbeeld: "Bijvoorbeeld: wanneer een loonsanctie dreigt bij een te late eerstejaarsevaluatie.", keuzes: "kennis_themas", alleenAls: { schaal: "kennis", max: 6 }, bespreekbaar: true },
  { sleutel: "beter", voor: TEAM, soort: "tekst", moment: "week", thema: "totaal", blok: "woorden", label: "Wat kon beter?", kort: "Kon beter", hint: "Bij jezelf, in het team of in hoe we werken.", voorbeeld: "Bijvoorbeeld: ik heb te lang gewacht met terugbellen.", bespreekbaar: true },
  { sleutel: "nodig", voor: TEAM, soort: "tekst", moment: "week", thema: "werkgeluk", blok: "woorden", label: "Wat heb je nodig?", kort: "Nodig", hint: "Van React2u of van je collega's.", voorbeeld: "Bijvoorbeeld: een uur samen door de spoor 2-dossiers.", bespreekbaar: true },
  { sleutel: "volgende_week", voor: TEAM, soort: "tekst", moment: "week", thema: "totaal", blok: "woorden", label: "Wat neem je mee naar volgende week?", kort: "Volgende week", hint: "Eén ding dat je anders doet, of juist weer zo.", voorbeeld: "Bijvoorbeeld: elke ochtend eerst de terugbelverzoeken.", bespreekbaar: true },
  { sleutel: "melding", voor: IEDEREEN, soort: "tekst", moment: "week", thema: "totaal", blok: "melden", label: "Wil je iets melden of delen?", kort: "Gemeld of gedeeld", hint: "Een zorg, een idee, een compliment voor een collega, een vraag: alles mag, ook als het niet over deze week gaat.", voorbeeld: "Bijvoorbeeld: Susanne nam deze week twee van mijn dossiers over toen ik vastliep. Dat mag gezien worden.", keuzes: "melding_soort", bespreekbaar: false },

  // De laatste week van de maand: toewijding en wat werkgeluk voedt. Voor de
  // directie een toets op hoe ze bestuurt (één lijn, meningsverschillen op
  // tafel, besluiten uitgevoerd, een helder mandaat, sturen op cijfers, tijd
  // voor de koers), één stelling over de eigen rol en één open vraag: waar
  // verloren we tijd of geld, en welke klant wonnen of verloren we.
  { sleutel: "trots", voor: TEAM, soort: "schaal", moment: "maand", thema: "toewijding", label: "Ik ben trots op het werk dat ik bij React2u doe.", kort: "Trots op het werk", hint: "", ...EENS },
  { sleutel: "inzet", voor: TEAM, soort: "schaal", moment: "maand", thema: "toewijding", label: "Ik zet me graag extra in als een werknemer of klant dat nodig heeft.", kort: "Extra inzet", hint: "", ...EENS },
  { sleutel: "waardering", voor: TEAM, soort: "schaal", moment: "maand", thema: "werkgeluk", label: "Ik voel me gewaardeerd voor wat ik doe.", kort: "Gewaardeerd", hint: "", ...EENS },
  { sleutel: "ruimte", voor: TEAM, soort: "schaal", moment: "maand", thema: "werkgeluk", label: "Ik heb ruimte om mijn dossiers op mijn eigen manier aan te pakken.", kort: "Eigen ruimte", hint: "", ...EENS },
  { sleutel: "geleerd", voor: TEAM, soort: "schaal", moment: "maand", thema: "kennis", label: "Ik heb deze maand iets geleerd waar ik beter van werd.", kort: "Geleerd", hint: "", ...EENS },
  { sleutel: "steun", voor: TEAM, soort: "schaal", moment: "maand", thema: "druk", label: "Ik krijg steun van collega's als het zwaar is.", kort: "Steun van collega's", hint: "", ...EENS },
  { sleutel: "eenlijn", voor: DIRECTIE, soort: "schaal", moment: "maand", thema: "directie", label: "Als directie zitten we op één lijn over de koers en de prioriteiten.", kort: "Eén lijn over koers en prioriteiten", hint: "", ...EENS },
  { sleutel: "openheid", voor: DIRECTIE, soort: "schaal", moment: "maand", thema: "directie", label: "Meningsverschillen bespreken we in het directieoverleg, niet erbuiten.", kort: "Meningsverschillen op tafel", hint: "", ...EENS },
  { sleutel: "afspraken", voor: DIRECTIE, soort: "schaal", moment: "maand", thema: "directie", label: "Wat we als directie besluiten, wordt binnen de afgesproken tijd uitgevoerd.", kort: "Besluiten worden uitgevoerd", hint: "", ...EENS },
  { sleutel: "mandaat", voor: DIRECTIE, soort: "schaal", moment: "maand", thema: "directie", label: "Mijn mandaat is helder: ik weet wat ik zelf beslis en wat in het directieoverleg hoort.", kort: "Helder mandaat", hint: "", ...EENS },
  { sleutel: "onderbouwd", voor: DIRECTIE, soort: "schaal", moment: "maand", thema: "directie", label: "Onze besluiten van deze maand waren onderbouwd met cijfers.", kort: "Besluiten onderbouwd met cijfers", hint: "", ...EENS },
  { sleutel: "aanhetbedrijf", voor: DIRECTIE, soort: "schaal", moment: "maand", thema: "directie", label: "Ik had deze maand genoeg tijd voor de koers en verbetering van React2u, niet alleen voor de dagelijkse gang van zaken.", kort: "Tijd voor koers en verbetering", hint: "", ...EENS },
  { sleutel: "borging", voor: AD, soort: "schaal", moment: "maand", thema: "directie", label: "De uitvoering loopt door als ik een week afwezig ben.", kort: "Uitvoering loopt door zonder jou", hint: "", ...EENS },
  { sleutel: "onderscheid", voor: CD, soort: "schaal", moment: "maand", thema: "directie", label: "Werkgevers zien waarin wij ons onderscheiden van andere arbodiensten.", kort: "Onderscheid zichtbaar voor werkgevers", hint: "", ...EENS },
  { sleutel: "verspilling", voor: AD, soort: "tekst", moment: "maand", thema: "directie", blok: "maand", label: "Waar verloren we deze maand tijd of geld, en wat veranderen we?", kort: "Verlies aan tijd of geld", hint: "Dubbel werk, wachten, herstelwerk, uren die we niet declareren.", voorbeeld: "Bijvoorbeeld: elke intake wordt twee keer ingevoerd, in XpertSuite en in Excel. Vanaf januari alleen nog in XpertSuite.", bespreekbaar: true },
  { sleutel: "winverlies", voor: CD, soort: "tekst", moment: "maand", thema: "directie", blok: "maand", label: "Welke klant wonnen of verloren we deze maand, en waarom?", kort: "Gewonnen en verloren", hint: "De echte reden, zoals de werkgever hem gaf. Over de maanden heen zie je waarom we winnen en verliezen.", voorbeeld: "Bijvoorbeeld: gewonnen: de bouwgroep in Venlo, om de vaste casemanager. Verloren: de zorginstelling, op prijs.", bespreekbaar: true },
  { sleutel: "maand_toelichting", voor: IEDEREEN, soort: "tekst", moment: "maand", thema: "toewijding", blok: "maand", label: "Wil je iets toelichten bij de maandvragen?", kort: "Toelichting maandvragen", hint: "Waarom je je wel of niet gewaardeerd voelt, wat je leerde, wie je steunde.", hintVoor: { algemeen_directeur: "Wat schuurt, wat ontbreekt, en wat je in het directieoverleg wilt bespreken.", commercieel_directeur: "Wat schuurt, wat ontbreekt, en wat je in het directieoverleg wilt bespreken." }, voorbeeld: "Bijvoorbeeld: ik leerde veel van het meelopen met de bedrijfsarts.", voorbeeldVoor: { algemeen_directeur: "Bijvoorbeeld: over de prijzen waren we het oneens en dat bleef liggen; dat wil ik in het overleg.", commercieel_directeur: "Bijvoorbeeld: over de prijzen waren we het oneens en dat bleef liggen; dat wil ik in het overleg." }, bespreekbaar: true },

  // De laatste week van het kwartaal: de terugblik voor de meeting, in de volgorde van het formulier.
  { sleutel: "blijven", voor: TEAM, soort: "schaal", moment: "kwartaal", thema: "blijven", label: "Hoe zeker zie je jezelf over een jaar nog bij React2u?", kort: "Over een jaar nog hier", hint: "Eerlijk is fijner dan wenselijk: dit is voor het gesprek.", laag: "zeker niet", hoog: "zeker wel" },
  { sleutel: "blijven_waarom", voor: TEAM, soort: "tekst", moment: "kwartaal", thema: "blijven", blok: "terugblik", label: "Waarom?", kort: "Waarom", hint: "Wat houdt je hier, of wat zou je doen twijfelen?", voorbeeld: "Bijvoorbeeld: het team, de vrijheid in mijn dossiers, of juist de reistijd.", bespreekbaar: true },
  { sleutel: "koers", voor: DIRECTIE, soort: "schaal", moment: "kwartaal", thema: "koers", label: "Hoe zeker ben je dat React2u op koers ligt voor waar we over een jaar willen staan?", kort: "Vertrouwen in de koers", hint: "Klanten, omzet, kwaliteit en organisatie: alles bij elkaar.", laag: "weinig", hoog: "volledig" },
  { sleutel: "doelen_terug", voor: DIRECTIE, soort: "tekst", moment: "kwartaal", thema: "koers", blok: "terugblik", label: "Welke kwartaaldoelen zijn gehaald, en wat leren we van wat niet lukte?", kort: "Kwartaaldoelen terug", hint: "Per doel: gehaald of niet, en de oorzaak. Zonder schuldvraag, wel met een les.", voorbeeld: "Bijvoorbeeld: elke nieuwe klant binnen drie weken ingericht: gehaald. De vacature: niet, we begonnen pas in november met werven.", bespreekbaar: true },
  { sleutel: "risico", voor: DIRECTIE, soort: "tekst", moment: "kwartaal", thema: "koers", blok: "terugblik", label: "Wat is het grootste risico voor React2u het komende kwartaal, en welke maatregel nemen we?", kort: "Grootste risico", hint: "Kies het thema en schrijf erbij wat het is, de maatregel en wie eigenaar is.", voorbeeld: "Bijvoorbeeld: drie grote klanten verlengen in maart. In januari plant de commercieel directeur met elk een evaluatie.", keuzes: "risico_themas", bespreekbaar: true },
  { sleutel: "stoppen", voor: DIRECTIE, soort: "tekst", moment: "kwartaal", thema: "koers", blok: "terugblik", label: "Waar moet React2u mee stoppen?", kort: "Waar we mee stoppen", hint: "Iets wat we uit gewoonte doen en weinig oplevert. Stoppen maakt ruimte voor wat wel telt.", voorbeeld: "Bijvoorbeeld: offertes op maat voor werkgevers onder de tien werknemers; de prijslijst is genoeg.", bespreekbaar: true },
  { sleutel: "teamplan", voor: AD, soort: "tekst", moment: "kwartaal", thema: "koers", blok: "terugblik", label: "Welke capaciteit en kennis heeft de organisatie het komende jaar nodig, en hoe komen we eraan?", kort: "Organisatie het komende jaar", hint: "Werven, opleiden, inhuren of het werk anders organiseren. Over functies en vaardigheden, niet over wie er ziek is.", voorbeeld: "Bijvoorbeeld: bij twintig klanten erbij een casemanager extra, werven in het eerste kwartaal; spoor 2 bij twee collega's verdiepen.", bespreekbaar: true },
  { sleutel: "marktkeuze", voor: CD, soort: "tekst", moment: "kwartaal", thema: "koers", blok: "terugblik", label: "Op welke werkgevers en markten zetten we volgend kwartaal in, en waar zeggen we nee tegen?", kort: "Waar we op inzetten", hint: "Een branche, een regio, een grootte of partners. Nee zeggen hoort erbij: dat geeft focus.", voorbeeld: "Bijvoorbeeld: bouw en installatie in Brabant, 20 tot 100 man: daar tekenen we het snelst. Geen maatwerkoffertes meer onder de tien werknemers.", bespreekbaar: true },
  { sleutel: "doelen_voorstel", voor: DIRECTIE, soort: "tekst", moment: "kwartaal", thema: "koers", blok: "terugblik", label: "Welke doelen stel je voor het volgende kwartaal voor?", kort: "Voorstel doelen", hint: "Hooguit drie, elk met een meetbaar resultaat en een eigenaar, zodat je over dertien weken ja of nee kunt zeggen. Ze komen als voorstel in het kwartaaloverleg.", voorbeeld: "Bijvoorbeeld: elke nieuwe klant binnen drie weken ingericht; de vacature voor een casemanager ingevuld.", voorbeeldVoor: { commercieel_directeur: "Bijvoorbeeld: zes nieuwe klanten met een basiscontract; twee partners die zelf werkgevers aandragen." }, bespreekbaar: true },
  { sleutel: "kwartaal_hoogtepunt", voor: TEAM, soort: "tekst", moment: "kwartaal", thema: "werkgeluk", blok: "terugblik", label: "Wat was je hoogtepunt dit kwartaal?", kort: "Hoogtepunt van het kwartaal", hint: "Waar denk je aan terug?", voorbeeld: "Bijvoorbeeld: het dossier dat na acht maanden toch goed afliep.", bespreekbaar: true },
  { sleutel: "kwartaal_anders", voor: TEAM, soort: "tekst", moment: "kwartaal", thema: "totaal", blok: "terugblik", label: "Wat moet volgend kwartaal anders, bij jou en bij React2u?", kort: "Volgend kwartaal anders", hint: "Eén ding bij jezelf, één ding bij ons is genoeg.", voorbeeld: "Bijvoorbeeld: ik plan mijn belmomenten vaster; wij spreken af wie de nieuwe klanten intakt.", bespreekbaar: true },
];

/** De uitleg bij een vraag voor deze set. */
export function hintVan(v: Pick<Vraag, "hint" | "hintVoor">, set: Vragenset): string {
  return v.hintVoor?.[set] ?? v.hint;
}

/** Het voorbeeld in een leeg tekstvak voor deze set. */
export function voorbeeldVan(t: Pick<TekstVraag, "voorbeeld" | "voorbeeldVoor">, set: Vragenset): string {
  return t.voorbeeldVoor?.[set] ?? t.voorbeeld;
}

export const SCHALEN = VRAGEN.filter((v): v is SchaalVraag => v.soort === "schaal");
export const TEKSTVRAGEN = VRAGEN.filter((v): v is TekstVraag => v.soort === "tekst");
export const GETALVRAGEN = VRAGEN.filter((v): v is GetalVraag => v.soort === "getal");
export const ALLE_SCHALEN: Schaal[] = SCHALEN.map((v) => v.sleutel);

const PER_SLEUTEL = new Map<string, Vraag>(VRAGEN.map((v) => [v.sleutel, v]));

export function vraag(sleutel: Schaal): SchaalVraag;
export function vraag(sleutel: Tekstvraag): TekstVraag;
export function vraag(sleutel: Getal): GetalVraag;
export function vraag(sleutel: Schaal | Tekstvraag | Getal): Vraag {
  return PER_SLEUTEL.get(sleutel)!;
}

export function keuzeLabel(veld: KeuzeVeld, sleutel: string): string {
  return KEUZES[veld].find((k) => k.sleutel === sleutel)?.label ?? sleutel;
}

/* ---------- doelen ---------- */

/** Een doel uit de kwartaalmeeting (0045): de collega geeft elke week aan hoe ver hij kwam. */
export type Doel = { id: string; user_id: string; jaar: number; kwartaal: number; titel: string; toelichting: string | null; sort: number };
export type DoelVoortgang = { cijfer: number; tekst?: string };
export const MAX_DOELEN = 3;

/* ---------- antwoorden ---------- */

export type Antwoorden = Partial<Record<Schaal, number>> & Partial<Record<Getal, number>> & Partial<Record<Tekstvraag, string>> & {
  /** Welke vragen deze week gesteld zijn; zonder waarde het team. */
  vragenset?: DirectieRol;
  knelpunt_themas?: string[];
  kennis_themas?: string[];
  markt_themas?: string[];
  risico_themas?: string[];
  /** Of het weekdoel van vorige week gehaald is: gehaald, deels of niet. */
  weekdoel_stand?: string[];
  /** Het weekdoel van vorige week zoals het er stond toen deze week bewaard werd. */
  weekdoel_was?: string;
  /** Eén soort: zorg, idee, compliment, vraag of anders. */
  melding_soort?: string[];
  /** De collega wil de melding meteen naar Rens, niet pas in de kwartaalmeeting. */
  melding_nu?: boolean;
  /** Vingerafdruk van de melding die al gemaild is; zet de server, zodat opnieuw bewaren niet opnieuw mailt. */
  melding_verstuurd?: string;
  /** De open vragen die de collega wil bespreken in de kwartaalmeeting. */
  bespreken?: Tekstvraag[];
  /** Voortgang per doel (id uit weekevaluatie_doelen). */
  doelen?: Record<string, DoelVoortgang>;
};

export type Evaluatie = {
  id: string;
  user_id: string;
  week: string;
  antwoorden: Antwoorden;
  door: string | null;
  signaal_at?: string | null;
  created_at: string;
  updated_at: string;
};

export const MAX_TEKST = 2000;
export const MAX_DOELTEKST = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cijfer = (ruw: string | undefined): number | null => {
  const t = (ruw ?? "").trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 10 ? n : null;
};
const tekst = (ruw: string | undefined, max = MAX_TEKST) => (ruw ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

const aantal = (ruw: string | undefined): number | null => {
  const t = (ruw ?? "").trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_GETAL ? n : null;
};

/**
 * Of een open vraag deze week gesteld wordt, gegeven de cijfers die er al
 * staan en of er vorige week een weekdoel stond.
 */
export function wordtGevraagd(v: TekstVraag, a: Antwoorden, vorigWeekdoel?: string | null): boolean {
  if (v.alleenMetWeekdoel && !vorigWeekdoel) return false;
  if (!v.alleenAls) return true;
  const w = a[v.alleenAls.schaal];
  return typeof w === "number" && w <= v.alleenAls.max;
}

/**
 * Wat het formulier stuurde, als antwoorden. Elke schaal die deze week
 * gesteld wordt is verplicht (een heel getal van 1 tot 10), net als elk
 * aantal (0 tot MAX_GETAL), de voortgang op elk doel en, als er vorige week
 * een weekdoel stond, of dat gehaald is; open vragen en de andere keuzes zijn
 * vrij. Een keuze of een bespreekvinkje bij een vraag die niet gesteld werd,
 * valt weg. `fouten` noemt wat ontbreekt of onzin bevat.
 */
export function leesAntwoorden(
  invoer: Record<string, string[] | undefined>,
  context: { week: string; doelen: Pick<Doel, "id">[]; vragenset?: Vragenset; vorigWeekdoel?: string | null },
): { antwoorden: Antwoorden; fouten: string[] } {
  const een = (k: string) => invoer[k]?.[0];
  const set = context.vragenset ?? "team";
  const antwoorden: Antwoorden = set === "team" ? {} : { vragenset: set };
  const fouten: string[] = [];
  const vragen = vragenVoorWeek(context.week, set);
  for (const v of vragen) {
    if (v.soort === "tekst") continue;
    const n = v.soort === "schaal" ? cijfer(een(v.sleutel)) : aantal(een(v.sleutel));
    if (n === null) fouten.push(v.sleutel);
    else antwoorden[v.sleutel] = n;
  }
  const vorigWeekdoel = set === "team" ? null : tekst(context.vorigWeekdoel ?? "") || null;
  const bespreken = new Set(invoer.bespreken ?? []);
  const besproken: Tekstvraag[] = [];
  for (const v of vragen) {
    if (v.soort !== "tekst" || !wordtGevraagd(v, antwoorden, vorigWeekdoel)) continue;
    const t = tekst(een(v.sleutel));
    if (t) antwoorden[v.sleutel] = t;
    let keuzes: string[] = [];
    if (v.keuzes) {
      const bekend = new Set(KEUZES[v.keuzes].map((k) => k.sleutel));
      const gekozen = new Set((invoer[v.keuzes] ?? []).filter((k) => bekend.has(k)));
      // In de vaste volgorde van de lijst; bij één keuze telt de eerste daarvan.
      keuzes = KEUZES[v.keuzes].map((k) => k.sleutel).filter((k) => gekozen.has(k));
      if (ENKELE_KEUZE.includes(v.keuzes)) keuzes = keuzes.slice(0, 1);
      if (keuzes.length) antwoorden[v.keuzes] = keuzes;
    }
    if (v.alleenMetWeekdoel && vorigWeekdoel) {
      if (!keuzes.length) fouten.push(v.keuzes ?? v.sleutel);
      antwoorden.weekdoel_was = vorigWeekdoel;
    }
    if (v.bespreekbaar && bespreken.has(v.sleutel) && (t || keuzes.length)) besproken.push(v.sleutel);
  }
  if (besproken.length) antwoorden.bespreken = besproken;
  // Meteen doorsturen kan alleen met een melding erbij.
  if (antwoorden.melding && een("melding_nu") === "aan") antwoorden.melding_nu = true;
  for (const d of context.doelen) {
    const n = cijfer(een(`doel_${d.id}`));
    if (n === null) {
      fouten.push(`doel:${d.id}`);
      continue;
    }
    const t = tekst(een(`doel_${d.id}_tekst`), MAX_DOELTEKST);
    antwoorden.doelen = { ...(antwoorden.doelen ?? {}), [d.id]: t ? { cijfer: n, tekst: t } : { cijfer: n } };
  }
  return { antwoorden, fouten };
}

/** De antwoorden zoals ze uit de database komen: alleen bekende sleutels met een geldige waarde. */
export function normaliseerAntwoorden(ruw: unknown): Antwoorden {
  const a: Antwoorden = {};
  if (!ruw || typeof ruw !== "object") return a;
  const o = ruw as Record<string, unknown>;
  if (isDirectieRol(o.vragenset)) a.vragenset = o.vragenset;
  for (const v of VRAGEN) {
    const w = o[v.sleutel];
    if (v.soort === "schaal") {
      if (typeof w === "number" && Number.isInteger(w) && w >= 1 && w <= 10) a[v.sleutel] = w;
    } else if (v.soort === "getal") {
      if (typeof w === "number" && Number.isInteger(w) && w >= 0 && w <= MAX_GETAL) a[v.sleutel] = w;
    } else if (typeof w === "string" && w.trim()) a[v.sleutel] = w.slice(0, MAX_TEKST);
  }
  if (typeof o.weekdoel_was === "string" && o.weekdoel_was.trim()) a.weekdoel_was = o.weekdoel_was.slice(0, MAX_TEKST);
  for (const veld of Object.keys(KEUZES) as KeuzeVeld[]) {
    const lijst = o[veld];
    if (!Array.isArray(lijst)) continue;
    const bekend = KEUZES[veld].map((k) => k.sleutel).filter((k) => lijst.includes(k));
    if (bekend.length) a[veld] = ENKELE_KEUZE.includes(veld) ? bekend.slice(0, 1) : bekend;
  }
  if (o.melding_nu === true && a.melding) a.melding_nu = true;
  if (typeof o.melding_verstuurd === "string" && /^[0-9a-f]{8,64}$/.test(o.melding_verstuurd)) a.melding_verstuurd = o.melding_verstuurd;
  if (Array.isArray(o.bespreken)) {
    const b = TEKST_SLEUTELS.filter((k) => (o.bespreken as unknown[]).includes(k));
    if (b.length) a.bespreken = b;
  }
  if (o.doelen && typeof o.doelen === "object" && !Array.isArray(o.doelen)) {
    const doelen: Record<string, DoelVoortgang> = {};
    for (const [id, w] of Object.entries(o.doelen as Record<string, unknown>)) {
      if (!UUID.test(id) || !w || typeof w !== "object") continue;
      const { cijfer: c, tekst: t } = w as { cijfer?: unknown; tekst?: unknown };
      if (typeof c !== "number" || !Number.isInteger(c) || c < 1 || c > 10) continue;
      doelen[id] = typeof t === "string" && t.trim() ? { cijfer: c, tekst: t.slice(0, MAX_DOELTEKST) } : { cijfer: c };
    }
    if (Object.keys(doelen).length) a.doelen = doelen;
  }
  return a;
}

/** Of er in de open vragen iets staat. */
export function heeftTekst(a: Antwoorden): boolean {
  return TEKST_SLEUTELS.some((k) => Boolean(a[k]));
}

/* ---------- weken: open, gesloten, toekomst ---------- */

const DAG = 86_400_000;
const utc = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plusDagen = (datum: string, n: number) => iso(new Date(utc(datum).getTime() + n * DAG));

/** De twee weken die je nog mag invullen of wijzigen: vorige week en deze week, oudste eerst. */
export function openWeken(vandaag: string): [string, string] {
  const deze = maandagVan(vandaag);
  return [plusWeken(deze, -1), deze];
}

export type WeekStand = "open" | "gesloten" | "toekomst";

/** Open: nog in te vullen (deze of vorige week). Gesloten: de week erna is voorbij. */
export function weekStand(week: string, vandaag: string): WeekStand {
  const deze = maandagVan(vandaag);
  if (week > deze) return "toekomst";
  return week >= plusWeken(deze, -1) ? "open" : "gesloten";
}

export function magWijzigen(week: string, vandaag: string): boolean {
  return weekStand(week, vandaag) === "open";
}

/** De laatste dag waarop een week nog te wijzigen is: de zondag van de week erna. */
export function sluitOp(week: string): string {
  return plusDagen(week, 13);
}

/** "Week 47 · 16–22 nov". */
export function weekTitel(week: string): string {
  return `Week ${weekNummer(week).week} · ${weekBereik(week)}`;
}

/** "wk 47", voor grafieken en pillen. */
export function weekKort(week: string): string {
  return `wk ${weekNummer(week).week}`;
}

/** Alleen weken waarvan de zondag op of na `sinds` valt tellen voor iemand mee. */
export function teltVoor(week: string, sinds: string | null | undefined): boolean {
  return !sinds || plusDagen(week, 6) >= sinds;
}

/** De laatste week van de maand: de week erna hoort (naar zijn donderdag) bij een andere maand. */
export function isMaandEinde(week: string): boolean {
  return maandVanWeek(week) !== maandVanWeek(plusWeken(week, 1));
}

/** De laatste week van het kwartaal. Altijd ook de laatste van een maand. */
export function isKwartaalEinde(week: string): boolean {
  return !zelfdeKwartaal(kwartaalVanWeek(week), kwartaalVanWeek(plusWeken(week, 1)));
}

/** Welke lagen er in deze week gevraagd worden. */
export function momenten(week: string): Moment[] {
  return ["week", ...(isMaandEinde(week) ? (["maand"] as const) : []), ...(isKwartaalEinde(week) ? (["kwartaal"] as const) : [])];
}

export function vragenVoorWeek(week: string, set: Vragenset = "team"): Vraag[] {
  const m = momenten(week);
  return VRAGEN.filter((v) => m.includes(v.moment) && v.voor.includes(set));
}

/** De vragenset van een ingevulde week. */
export function vragensetVan(a: Pick<Antwoorden, "vragenset"> | null | undefined): Vragenset {
  return a?.vragenset ?? "team";
}

/** De schalen van een set op een moment, in de volgorde van het formulier. */
export function schalenVoor(set: Vragenset, moment: Moment): SchaalVraag[] {
  return SCHALEN.filter((s) => s.moment === moment && s.voor.includes(set));
}

/** De open vragen van een set in een blok. */
export function tekstvragenVoor(set: Vragenset, blok: Blok): TekstVraag[] {
  return TEKSTVRAGEN.filter((t) => t.blok === blok && t.voor.includes(set));
}

const TELWOORD = ["nul", "een", "twee", "drie", "vier", "vijf", "zes", "zeven", "acht", "negen", "tien", "elf", "twaalf"];

/** "zeven", "acht"; boven de twaalf het getal. */
export function telwoord(n: number): string {
  return TELWOORD[n] ?? String(n);
}

/** De aantallen van een set op een moment. */
export function getallenVoor(set: Vragenset, moment: Moment): GetalVraag[] {
  return GETALVRAGEN.filter((g) => g.moment === moment && g.voor.includes(set));
}

/**
 * Hoeveel er elke week gevraagd wordt: "Zeven cijfers" voor het team, voor
 * de directie met de schatting erbij ("Acht cijfers, een schatting"). Er
 * volgt altijd "en ...".
 */
export function cijfersZin(set: Vragenset): string {
  const w = telwoord(schalenVoor(set, "week").length);
  const g = getallenVoor(set, "week").length;
  return `${w[0].toUpperCase()}${w.slice(1)} cijfers${g ? `, ${g === 1 ? "een schatting" : `${telwoord(g)} schattingen`}` : ""}`;
}

/** De drie lijnen in "Jouw laatste twaalf weken": voor het team het werkgeluk, voor de directie wat ze bestuurt en het weekcijfer. */
export const GRAFIEK_SCHALEN: Record<Vragenset, Schaal[]> = {
  team: ["energie", "tijd", "kennis"],
  algemeen_directeur: ["levering", "omzet", "cijfer"],
  commercieel_directeur: ["pijplijn", "klantbehoud", "cijfer"],
};

/* ---------- kwartalen ---------- */

export type Kwartaal = { jaar: number; kwartaal: 1 | 2 | 3 | 4 };

/** Het kwartaal van een week: dat van zijn donderdag, zoals het ISO-weeknummer en de maand bij de uren. */
export function kwartaalVanWeek(maandag: string): Kwartaal {
  const donderdag = utc(plusDagen(maandag, 3));
  return { jaar: donderdag.getUTCFullYear(), kwartaal: (Math.floor(donderdag.getUTCMonth() / 3) + 1) as Kwartaal["kwartaal"] };
}

/** Het kwartaal waar de week van deze datum bij hoort. */
export function kwartaalVanDatum(datum: string): Kwartaal {
  return kwartaalVanWeek(maandagVan(datum));
}

/** "2026-Q4", voor in de URL. */
export function kwartaalSleutel(k: Kwartaal): string {
  return `${k.jaar}-Q${k.kwartaal}`;
}

export function leesKwartaal(s: string | null | undefined): Kwartaal | null {
  const m = /^(\d{4})-Q([1-4])$/.exec((s || "").trim());
  if (!m) return null;
  return { jaar: Number(m[1]), kwartaal: Number(m[2]) as Kwartaal["kwartaal"] };
}

/** "Q4 2026" of, lang, "vierde kwartaal 2026". */
export function kwartaalLabel(k: Kwartaal, lang = false): string {
  return lang ? `${["eerste", "tweede", "derde", "vierde"][k.kwartaal - 1]} kwartaal ${k.jaar}` : `Q${k.kwartaal} ${k.jaar}`;
}

export function plusKwartalen(k: Kwartaal, n: number): Kwartaal {
  const index = k.jaar * 4 + (k.kwartaal - 1) + n;
  return { jaar: Math.floor(index / 4), kwartaal: ((index % 4) + 1) as Kwartaal["kwartaal"] };
}

export function zelfdeKwartaal(a: Kwartaal, b: Kwartaal): boolean {
  return a.jaar === b.jaar && a.kwartaal === b.kwartaal;
}

/** De weken (maandagen) van een kwartaal: die waarvan de donderdag in het kwartaal valt. Twaalf tot veertien. */
export function wekenInKwartaal(k: Kwartaal): string[] {
  const eerste = `${k.jaar}-${String((k.kwartaal - 1) * 3 + 1).padStart(2, "0")}-01`;
  const weken: string[] = [];
  let w = maandagVan(eerste);
  if (plusDagen(w, 3) < eerste) w = plusWeken(w, 1);
  while (zelfdeKwartaal(kwartaalVanWeek(w), k)) {
    weken.push(w);
    w = plusWeken(w, 1);
  }
  return weken;
}

/** De drie maanden (jjjj-mm) van een kwartaal. */
export function maandenInKwartaal(k: Kwartaal): string[] {
  return [0, 1, 2].map((i) => `${k.jaar}-${String((k.kwartaal - 1) * 3 + 1 + i).padStart(2, "0")}`);
}

const MAAND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** "nov" voor 2026-11. */
export function maandKort(maand: string): string {
  return MAAND[Number(maand.slice(5, 7)) - 1] ?? maand;
}

/* ---------- gemiddelden en trends ---------- */

/** Op één decimaal, of null zonder waarden. */
export function gemiddelde(waarden: number[]): number | null {
  if (!waarden.length) return null;
  return Math.round((waarden.reduce((s, x) => s + x, 0) / waarden.length) * 10) / 10;
}

export type SchaalSamenvatting = { gem: number | null; n: number; laagste: number | null; hoogste: number | null };

/** Per schaal het gemiddelde over deze evaluaties, met het laagste en hoogste cijfer. */
export function gemiddelden(evaluaties: Pick<Evaluatie, "antwoorden">[]): Record<Schaal, SchaalSamenvatting> {
  const uit = {} as Record<Schaal, SchaalSamenvatting>;
  for (const s of ALLE_SCHALEN) {
    const w = evaluaties.map((e) => e.antwoorden[s]).filter((x): x is number => typeof x === "number");
    uit[s] = { gem: gemiddelde(w), n: w.length, laagste: w.length ? Math.min(...w) : null, hoogste: w.length ? Math.max(...w) : null };
  }
  return uit;
}

/** Verschil op één decimaal, of null als een van beide ontbreekt. */
export function trend(nu: number | null | undefined, vorig: number | null | undefined): number | null {
  if (nu === null || nu === undefined || vorig === null || vorig === undefined) return null;
  return Math.round((nu - vorig) * 10) / 10;
}

/** "7,4", "8" en "–" voor niets. */
export function cijferTekst(n: number | null | undefined): string {
  if (n === null || n === undefined) return "–";
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
}

/** "+0,4", "−1,2", "±0". */
export function trendTekst(t: number | null): string {
  if (t === null) return "";
  if (t === 0) return "±0";
  return `${t > 0 ? "+" : "−"}${cijferTekst(Math.abs(t))}`;
}

export type WeekGemiddelde = { week: string; waarden: Partial<Record<Schaal, number>>; n: number };

/** Per week het gemiddelde over wie die week invulde (voor de teamgrafiek). */
export function perWeek(evaluaties: Pick<Evaluatie, "week" | "antwoorden">[], weken: string[]): WeekGemiddelde[] {
  return weken.map((week) => {
    const rijen = evaluaties.filter((e) => e.week === week);
    const g = gemiddelden(rijen);
    const waarden: Partial<Record<Schaal, number>> = {};
    for (const s of ALLE_SCHALEN) if (g[s].gem !== null) waarden[s] = g[s].gem!;
    return { week, waarden, n: rijen.length };
  });
}

/* ---------- mijn verloop ---------- */

/** De lijnen op het dashboard van een werknemer, in de volgorde die Rens noemde (19 nov 2026). */
export const VERLOOP_SCHALEN: Schaal[] = ["energie", "tijd", "plezier"];

/** De lijnen van Mijn verloop per set: de directie krijgt die van haar rol. */
export const verloopSchalen = (set: Vragenset): Schaal[] => (set === "team" ? VERLOOP_SCHALEN : GRAFIEK_SCHALEN[set]);

export type VerloopPunt = { week: string; waarde: number | null; later: boolean };
export type Verloop = {
  schaal: Schaal;
  punten: VerloopPunt[];
  laatste: { week: string; waarde: number } | null;
  /** Tegenover de ingevulde week daarvoor; null zonder twee ingevulde weken. */
  verschil: number | null;
  vorigeWeek: string | null;
};

/**
 * Mijn verloop: per schaal de eigen cijfers per week van het kwartaal. Een
 * week zonder evaluatie is een gat in de lijn, geen nul; weken die nog moeten
 * komen staan er al wel, zodat je ziet hoe ver het kwartaal is.
 */
export function verloop(evaluaties: Pick<Evaluatie, "week" | "antwoorden">[], weken: string[], schalen: Schaal[], vandaag: string): Verloop[] {
  const per = new Map(evaluaties.map((e) => [e.week, e.antwoorden]));
  return schalen.map((schaal) => {
    const punten: VerloopPunt[] = weken.map((week) => {
      const v = per.get(week)?.[schaal];
      return { week, waarde: typeof v === "number" ? v : null, later: weekStand(week, vandaag) === "toekomst" };
    });
    const ingevuld = punten.filter((p): p is VerloopPunt & { waarde: number } => p.waarde !== null);
    const laatste = ingevuld.at(-1);
    const vorige = ingevuld.at(-2);
    return {
      schaal,
      punten,
      laatste: laatste ? { week: laatste.week, waarde: laatste.waarde } : null,
      verschil: laatste && vorige ? trend(laatste.waarde, vorige.waarde) : null,
      vorigeWeek: vorige?.week ?? null,
    };
  });
}

/* ---------- twee zware weken ---------- */

/**
 * Twee weken achter elkaar een 4 of lager voor energie, of voor "werk paste in
 * de tijd": dan wacht je niet tot de kwartaalmeeting. Dezelfde regel staat in
 * de database (weekevaluatie_signaal in 0045), die de mail verstuurt.
 */
export const SIGNAAL_GRENS = 4;
export const SIGNAAL_SCHALEN: Schaal[] = ["energie", "tijd"];

/** Welke schalen in beide weken op of onder de grens zaten. */
export function signaal(nu: Antwoorden | undefined, ervoor: Antwoorden | undefined): Schaal[] {
  if (!nu || !ervoor) return [];
  return SIGNAAL_SCHALEN.filter((s) => {
    const a = nu[s];
    const b = ervoor[s];
    return typeof a === "number" && typeof b === "number" && a <= SIGNAAL_GRENS && b <= SIGNAAL_GRENS;
  });
}

export type Signaal = { user_id: string; week: string; schalen: Schaal[] };

/** Alle signalen in deze evaluaties: per collega elk paar opeenvolgende weken, op de tweede week. */
export function signalen(evaluaties: Pick<Evaluatie, "user_id" | "week" | "antwoorden">[]): Signaal[] {
  const per = new Map(evaluaties.map((e) => [`${e.user_id}|${e.week}`, e]));
  const uit: Signaal[] = [];
  for (const e of evaluaties) {
    const ervoor = per.get(`${e.user_id}|${plusWeken(e.week, -1)}`);
    const s = signaal(e.antwoorden, ervoor?.antwoorden);
    if (s.length) uit.push({ user_id: e.user_id, week: e.week, schalen: s });
  }
  return uit.sort((a, b) => b.week.localeCompare(a.week) || a.user_id.localeCompare(b.user_id));
}

/** "energie" of "energie en werk paste in de tijd", voor in een zin. */
export function schalenZin(schalen: Schaal[]): string {
  const namen = schalen.map((s) => vraag(s).kort.toLowerCase());
  return namen.length > 1 ? `${namen.slice(0, -1).join(", ")} en ${namen[namen.length - 1]}` : namen[0] ?? "";
}

/** De mail bij twee zware weken, aan wie het overzicht mag zien. Zonder de antwoorden zelf. */
export function signaalMail(naam: string, week: string, schalen: Schaal[]): { onderwerp: string; alineas: string[]; knop: string } {
  const nu = weekNummer(week).week;
  const ervoor = weekNummer(plusWeken(week, -1)).week;
  return {
    onderwerp: `Twee zware weken voor ${naam}`,
    alineas: [
      `${naam} gaf in week ${ervoor} en ${nu} allebei een ${SIGNAAL_GRENS} of lager voor ${schalenZin(schalen)}.`,
      "Dat is geen diagnose, wel een goed moment om even te bellen of langs te lopen, zonder te wachten op de kwartaalmeeting. Vraag naar het werk, niet naar de gezondheid.",
      "In het kwartaaloverzicht zie je de cijfers per week en wat er geschreven is.",
    ],
    knop: "Open het kwartaaloverzicht",
  };
}

/* ---------- voor de kwartaalmeeting ---------- */

/** Hoe zwaar een week was: het gemiddelde van energie en de drie drukvragen. Lager is zwaarder. */
export function zwaarte(a: Antwoorden): number | null {
  return gemiddelde((["energie", "tijd", "emotie", "herstel"] as Schaal[]).map((s) => a[s]).filter((x): x is number => typeof x === "number"));
}

/** De twee zwaarste weken, pas vanaf drie ingevulde weken (daarvoor is alles "de zwaarste"). */
export function zwaarsteWeken(evaluaties: Pick<Evaluatie, "week" | "antwoorden">[], n = 2): { week: string; zwaarte: number }[] {
  const met = evaluaties.map((e) => ({ week: e.week, zwaarte: zwaarte(e.antwoorden) })).filter((x): x is { week: string; zwaarte: number } => x.zwaarte !== null);
  if (met.length < 3) return [];
  return met.sort((a, b) => a.zwaarte - b.zwaarte || a.week.localeCompare(b.week)).slice(0, n);
}

/** Hoe vaak elk thema gekozen is, vaakst eerst; alleen wat gekozen is. */
export function telKeuzes(evaluaties: Pick<Evaluatie, "antwoorden">[], veld: KeuzeVeld): (Keuze & { aantal: number })[] {
  return KEUZES[veld]
    .map((k) => ({ ...k, aantal: evaluaties.filter((e) => e.antwoorden[veld]?.includes(k.sleutel)).length }))
    .filter((k) => k.aantal > 0)
    .sort((a, b) => b.aantal - a.aantal);
}

export type Bespreekpunt = { week: string; sleutel: Tekstvraag; vraag: string; tekst: string | null; themas: string[] };

/** Wat de collega heeft aangevinkt om te bespreken, nieuwste week eerst. */
export function bespreekpunten(evaluaties: Pick<Evaluatie, "week" | "antwoorden">[]): Bespreekpunt[] {
  const uit: Bespreekpunt[] = [];
  for (const e of [...evaluaties].sort((a, b) => b.week.localeCompare(a.week))) {
    for (const k of e.antwoorden.bespreken ?? []) {
      const v = vraag(k);
      const themas = v.keuzes ? (e.antwoorden[v.keuzes] ?? []).map((t) => keuzeLabel(v.keuzes!, t)) : [];
      uit.push({ week: e.week, sleutel: k, vraag: v.kort, tekst: e.antwoorden[k] ?? null, themas });
    }
  }
  return uit;
}

/** Alle antwoorden op één open vraag, nieuwste week eerst. */
export function teksten(evaluaties: Pick<Evaluatie, "week" | "antwoorden">[], sleutel: Tekstvraag): { week: string; tekst: string }[] {
  return [...evaluaties]
    .sort((a, b) => b.week.localeCompare(a.week))
    .flatMap((e) => (e.antwoorden[sleutel] ? [{ week: e.week, tekst: e.antwoorden[sleutel]! }] : []));
}

export type Melding = { week: string; soort: string | null; soortLabel: string; tekst: string; nu: boolean; verstuurd: boolean };

/** Wat een collega meldde of deelde, nieuwste week eerst, met de soort en of het meteen doorgestuurd is. */
export function meldingen(evaluaties: Pick<Evaluatie, "week" | "antwoorden">[]): Melding[] {
  return teksten(evaluaties, "melding").map(({ week, tekst }) => {
    const a = evaluaties.find((e) => e.week === week)!.antwoorden;
    const soort = a.melding_soort?.[0] ?? null;
    return { week, soort, soortLabel: soort ? keuzeLabel("melding_soort", soort) : "Gemeld of gedeeld", tekst, nu: Boolean(a.melding_nu), verstuurd: Boolean(a.melding_verstuurd) };
  });
}

/** Waar de vingerafdruk van een melding van gemaakt wordt: de soort en de tekst. Andere tekst is een nieuwe melding. */
export function meldingInhoud(a: Antwoorden): string | null {
  return a.melding && a.melding_nu ? `${a.melding_soort?.[0] ?? ""}|${a.melding}` : null;
}

/** De mail als een collega iets meteen wil laten weten. Met de tekst zelf: die koos hij om te delen. */
export function meldingMail(naam: string, week: string, soort: string | null, tekst: string): { onderwerp: string; alineas: string[]; citaat: string; knop: string } {
  const onderwerp: Record<string, string> = {
    zorg: `${naam} meldt iets wat niet goed gaat`,
    idee: `${naam} deelt een idee`,
    compliment: `${naam} deelt een compliment`,
    vraag: `${naam} heeft een vraag`,
  };
  return {
    onderwerp: (soort && onderwerp[soort]) || `${naam} wil iets melden`,
    alineas: [
      `${naam} schreef dit in de weekevaluatie van week ${weekNummer(week).week} en wil het niet laten wachten tot de kwartaalmeeting.`,
      `Beantwoord je deze mail, dan gaat je antwoord rechtstreeks naar ${naam}.`,
    ],
    citaat: tekst,
    knop: "Open in het kwartaaloverzicht",
  };
}

export type MaandRij = { sleutel: Schaal; label: string; kort: string; thema: Thema; waarden: (number | null)[] };

/** De maandvragen van één collega per maand van het kwartaal (uit de laatste week van elke maand). */
export function maandOverzicht(
  evaluaties: Pick<Evaluatie, "week" | "antwoorden">[],
  k: Kwartaal,
  set: Vragenset = "team",
): { maanden: string[]; rijen: MaandRij[]; ingevuld: number } {
  const maanden = maandenInKwartaal(k);
  const schalen = schalenVoor(set, "maand");
  const perMaand = new Map<string, Antwoorden>();
  for (const e of evaluaties) {
    if (!isMaandEinde(e.week)) continue;
    if (schalen.some((s) => typeof e.antwoorden[s.sleutel] === "number")) perMaand.set(maandVanWeek(e.week), e.antwoorden);
  }
  const rijen = schalen.map((v) => {
    return { sleutel: v.sleutel, label: v.label, kort: v.kort, thema: v.thema, waarden: maanden.map((m) => perMaand.get(m)?.[v.sleutel] ?? null) };
  });
  return { maanden, rijen, ingevuld: maanden.filter((m) => perMaand.has(m)).length };
}

export type DoelStand = { doel: Doel; gem: number | null; perWeek: { week: string; cijfer: number }[]; laatste: { week: string; tekst: string } | null };

/** Per doel de voortgang per week, het gemiddelde en de laatste toelichting. */
export function doelStanden(doelen: Doel[], evaluaties: Pick<Evaluatie, "week" | "antwoorden">[]): DoelStand[] {
  const op = [...evaluaties].sort((a, b) => a.week.localeCompare(b.week));
  return doelen.map((doel) => {
    const perWeek = op.flatMap((e) => (e.antwoorden.doelen?.[doel.id] ? [{ week: e.week, cijfer: e.antwoorden.doelen[doel.id].cijfer }] : []));
    const met = op.filter((e) => e.antwoorden.doelen?.[doel.id]?.tekst);
    const l = met[met.length - 1];
    return { doel, gem: gemiddelde(perWeek.map((p) => p.cijfer)), perWeek, laatste: l ? { week: l.week, tekst: l.antwoorden.doelen![doel.id].tekst! } : null };
  });
}

/** De doelen van een kwartaal, op volgorde. */
export function doelenVan<T extends Pick<Doel, "jaar" | "kwartaal" | "sort" | "titel">>(doelen: T[], k: Kwartaal): T[] {
  return doelen.filter((d) => d.jaar === k.jaar && d.kwartaal === k.kwartaal).sort((a, b) => a.sort - b.sort || a.titel.localeCompare(b.titel));
}

/* ---------- wie doet mee, wie miste ---------- */

export type Deelnemer = { user_id: string; email: string; rol: string; sinds: string | null };

/**
 * Wie telt mee. De super admin heeft het recht omdat die alles heeft, niet
 * omdat hij meedoet; die telt (en krijgt de herinnering) pas als hij zelf ooit
 * een evaluatie invulde. Iedere andere rol met het recht doet gewoon mee.
 */
export function doetMee(d: Pick<Deelnemer, "rol">, heeftOoitIngevuld: boolean): boolean {
  return d.rol !== "superadmin" || heeftOoitIngevuld;
}

export function deelnemers<T extends Pick<Deelnemer, "rol" | "user_id">>(lijst: T[], evaluaties: Pick<Evaluatie, "user_id">[]): T[] {
  const ooit = new Set(evaluaties.map((e) => e.user_id));
  return lijst.filter((d) => doetMee(d, ooit.has(d.user_id)));
}

export type Deelname = { ingevuld: string[]; gemist: string[]; open: string[]; verwacht: number };

/**
 * Welke weken iemand invulde, miste (gesloten en leeg) en nog kan invullen,
 * binnen een reeks weken. Wat ingevuld is telt altijd; een lege week van vóór
 * iemands komst niet.
 */
export function deelname(d: Pick<Deelnemer, "sinds">, weken: string[], ingevuld: Set<string>, vandaag: string): Deelname {
  const uit: Deelname = { ingevuld: [], gemist: [], open: [], verwacht: 0 };
  for (const w of weken) {
    const stand = weekStand(w, vandaag);
    if (stand === "toekomst") continue;
    if (ingevuld.has(w)) {
      uit.verwacht++;
      uit.ingevuld.push(w);
    } else if (teltVoor(w, d.sinds)) {
      uit.verwacht++;
      if (stand === "gesloten") uit.gemist.push(w);
      else uit.open.push(w);
    }
  }
  return uit;
}

/** Wie deze week nog niet invulde en wel meedoet: de ontvangers van de vrijdagherinnering. */
export function wieHerinneren<T extends Deelnemer>(lijst: T[], evaluaties: Pick<Evaluatie, "user_id" | "week">[], week: string): T[] {
  const dezeWeek = new Set(evaluaties.filter((e) => e.week === week).map((e) => e.user_id));
  return deelnemers(lijst, evaluaties).filter((d) => !dezeWeek.has(d.user_id) && teltVoor(week, d.sinds));
}

/**
 * Wie van de deelnemers een week invulde, op volgorde van invullen (`op` is
 * het moment van de eerste keer opslaan), en wie nog niet. `lijst` is al
 * gefilterd met deelnemers(); wie pas na die week kwam staat niet bij "nog
 * niet", net als in deelname().
 */
export function wieVuldeIn<T extends Pick<Deelnemer, "user_id" | "sinds">>(
  lijst: T[],
  evaluaties: Pick<Evaluatie, "user_id" | "week" | "created_at">[],
  week: string,
): { ingevuld: (T & { op: string })[]; nogNiet: T[] } {
  const op = new Map(evaluaties.filter((e) => e.week === week).map((e) => [e.user_id, e.created_at]));
  return {
    ingevuld: lijst.flatMap((d) => (op.has(d.user_id) ? [{ ...d, op: op.get(d.user_id)! }] : [])).sort((a, b) => a.op.localeCompare(b.op)),
    nogNiet: lijst.filter((d) => !op.has(d.user_id) && teltVoor(week, d.sinds)),
  };
}

/* ---------- de herinnering ---------- */

export type Herinnering = { onderwerp: string; aanhef: string; alineas: string[]; knop: string };

/** Wat er bij het invullen staat over waar de antwoorden voor zijn; ook in de herinnering. */
export const WAARVOOR =
  "Je antwoorden zijn om inzicht te houden en samen te blijven verbeteren, nooit voor beoordeling of salaris. We vragen naar je werk, niet naar je gezondheid.";

/** De vriendelijke mail van vrijdagmiddag. Kort: het invullen zelf duurt twee minuten. */
export function herinnering(voornaam: string | null, week: string, open: { vorigeWeekOok: boolean }, set: Vragenset = "team"): Herinnering {
  const nr = weekNummer(week).week;
  const maand = telwoord(schalenVoor(set, "maand").length);
  const extra = isKwartaalEinde(week)
    ? `Het is de laatste week van het kwartaal: er staan ook ${maand} maandvragen en een korte terugblik in, die neem je mee naar de kwartaalmeeting.`
    : isMaandEinde(week)
      ? `Het is de laatste week van de maand: er staan ook ${maand} korte maandvragen in.`
      : null;
  return {
    onderwerp: `Hoe was je week ${nr}?`,
    aanhef: `Hoi${voornaam ? ` ${voornaam}` : ""},`,
    alineas: [
      `Het is vrijdagmiddag: tijd voor je weekevaluatie van week ${nr} (${weekBereik(week)}). ${cijfersZin(set)} en een paar zinnen, dat is twee minuten werk. Je kunt hem tot en met zondag ${weekBereikDag(sluitOp(week))} nog aanpassen.`,
      ...(extra ? [extra] : []),
      open.vorigeWeekOok ? "Vorige week staat ook nog open; die kun je in hetzelfde scherm invullen." : WAARVOOR,
      "Fijn weekend!",
    ],
    knop: "Vul je weekevaluatie in",
  };
}

const LANG = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "UTC" });

/** "29 november", voor in een zin. */
export function weekBereikDag(datum: string): string {
  return LANG.format(utc(datum));
}

/* ---------- export ---------- */

export type ExportInvoer = {
  deelnemers: Deelnemer[];
  evaluaties: Evaluatie[];
  weken: string[];
  /** Naam per user_id, uit de medewerkers (0035); anders het e-mailadres. */
  namen: Map<string, string>;
  /** Declarabele uren per `${user_id}|${week}`, als de collega gekoppeld is. */
  uren: Map<string, { declarabel: number; afwezig: number }>;
  /** De doelen van het kwartaal, voor de kolom met voortgang. */
  doelen: Doel[];
  /** De huidige vragenset per user_id (0077), voor de weken die nog niet ingevuld zijn. */
  vragensets?: Map<string, Vragenset>;
  vandaag: string;
};

const WEEK_VRAGEN = SCHALEN.filter((s) => s.moment === "week");
const MAAND_VRAGEN = SCHALEN.filter((s) => s.moment === "maand");
const WEEK_GETALLEN = GETALVRAGEN.filter((g) => g.moment === "week");
/** De open vragen van de week in de volgorde van de export, na de toelichting bij de cijfers. */
const WEEK_TEKSTEN: Tekstvraag[] = [
  "levering_wat", "omzet_wat", "pijplijn_wat", "klantbehoud_wat", "aansluiting_wat",
  "hoogtepunt", "organisatie", "markt", "besluit",
];

export const EXPORT_KOP = [
  "Collega", "E-mail", "Jaar", "Week", "Periode", "Status", "Vragen",
  ...WEEK_VRAGEN.map((s) => s.kort),
  ...WEEK_GETALLEN.map((g) => `${g.kort} (${g.eenheid}, vier weken)`),
  "Toelichting bij de cijfers",
  ...WEEK_TEKSTEN.map((k) => vraag(k).kort), "Marktthema's",
  "Weekdoel van vorige week", "Weekdoel gehaald", "Wat hielp of tegenhield", "Weekdoel",
  "Knelpunt", "Knelpuntthema's", "Kennis gemist", "Kennisthema's", "Kon beter", "Nodig", "Volgende week",
  "Soort melding", "Gemeld of gedeeld", "Meteen doorgestuurd",
  "Voortgang doelen", "Te bespreken",
  ...MAAND_VRAGEN.map((s) => s.kort), "Verlies aan tijd of geld", "Gewonnen en verloren", "Toelichting maandvragen",
  "Over een jaar nog hier", "Waarom", "Vertrouwen in de koers", "Kwartaaldoelen terug", "Grootste risico", "Risicothema's", "Waar we mee stoppen", "Organisatie het komende jaar", "Waar we op inzetten", "Voorstel doelen",
  "Hoogtepunt van het kwartaal", "Volgend kwartaal anders",
  "Twee zware weken", "Declarabele uren", "Uren afwezig", "Ingevuld op",
];

const getal = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));

/**
 * Eén rij per collega per week van het kwartaal (ook de gemiste, dan met de
 * status "gemist" en lege cellen), zodat de tabel in Excel meteen te draaien
 * is. Alle cellen tekst, zoals xlsx() ze wegschrijft.
 */
export function exportRijen(i: ExportInvoer): string[][] {
  const rijen: string[][] = [EXPORT_KOP];
  const per = new Map(i.evaluaties.map((e) => [`${e.user_id}|${e.week}`, e]));
  const sig = new Map(signalen(i.evaluaties).map((s) => [`${s.user_id}|${s.week}`, s]));
  const doelTitel = new Map(i.doelen.map((d) => [d.id, d.titel]));
  for (const d of deelnemers(i.deelnemers, i.evaluaties)) {
    const naam = i.namen.get(d.user_id) || d.email;
    for (const w of i.weken) {
      const stand = weekStand(w, i.vandaag);
      if (stand === "toekomst") continue;
      const e = per.get(`${d.user_id}|${w}`);
      if (!e && !teltVoor(w, d.sinds)) continue;
      const a: Antwoorden = e?.antwoorden ?? {};
      const u = i.uren.get(`${d.user_id}|${w}`);
      const s = sig.get(`${d.user_id}|${w}`);
      const { jaar, week } = weekNummer(w);
      const set = e ? vragensetVan(a) : (i.vragensets?.get(d.user_id) ?? "team");
      rijen.push([
        naam, d.email, String(jaar), String(week), weekBereik(w),
        e ? "ingevuld" : stand === "open" ? "nog open" : "gemist",
        VRAGENSET_LABEL[set],
        ...WEEK_VRAGEN.map((v) => getal(a[v.sleutel])),
        ...WEEK_GETALLEN.map((g) => getal(a[g.sleutel])),
        a.cijfers_toelichting || "",
        ...WEEK_TEKSTEN.map((k) => a[k] || ""),
        (a.markt_themas ?? []).map((t) => keuzeLabel("markt_themas", t)).join(", "),
        a.weekdoel_was || "", a.weekdoel_stand?.[0] ? keuzeLabel("weekdoel_stand", a.weekdoel_stand[0]) : "", a.weekdoel_terug || "", a.weekdoel || "",
        a.knelpunt || "",
        (a.knelpunt_themas ?? []).map((t) => keuzeLabel("knelpunt_themas", t)).join(", "),
        a.kennis_mist || "",
        (a.kennis_themas ?? []).map((t) => keuzeLabel("kennis_themas", t)).join(", "),
        a.beter || "", a.nodig || "", a.volgende_week || "",
        a.melding && a.melding_soort?.[0] ? keuzeLabel("melding_soort", a.melding_soort[0]) : "",
        a.melding || "",
        a.melding ? (a.melding_verstuurd ? "ja" : a.melding_nu ? "gevraagd" : "nee") : "",
        Object.entries(a.doelen ?? {}).filter(([id]) => doelTitel.has(id)).map(([id, v]) => `${doelTitel.get(id)}: ${v.cijfer}${v.tekst ? ` (${v.tekst})` : ""}`).join("; "),
        (a.bespreken ?? []).map((k) => vraag(k).kort).join(", "),
        ...MAAND_VRAGEN.map((v) => getal(a[v.sleutel])), a.verspilling || "", a.winverlies || "", a.maand_toelichting || "",
        getal(a.blijven), a.blijven_waarom || "",
        getal(a.koers), a.doelen_terug || "", a.risico || "", (a.risico_themas ?? []).map((t) => keuzeLabel("risico_themas", t)).join(", "), a.stoppen || "", a.teamplan || "", a.marktkeuze || "", a.doelen_voorstel || "",
        a.kwartaal_hoogtepunt || "", a.kwartaal_anders || "",
        s ? schalenZin(s.schalen) : "",
        u ? getal(u.declarabel) : "", u ? getal(u.afwezig) : "",
        e ? e.updated_at.slice(0, 10) : "",
      ]);
    }
  }
  return rijen;
}

/** Bestandsnaam van de export: weekevaluaties-2026-Q4.xlsx. */
export function exportNaam(k: Kwartaal): string {
  return `weekevaluaties-${kwartaalSleutel(k)}.xlsx`;
}
