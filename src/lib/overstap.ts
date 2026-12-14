/**
 * De overstap-planner op arbodienstoverstappen.nl (lib/losseSites.ts): de
 * uiterste opzegdatum van het huidige contract, de stappen van de overstap op
 * datum, het agendabestand en de opzegbrief. Alles rekent in de browser;
 * niets wordt opgeslagen of verstuurd.
 *
 * Datums zijn UTC-middag, zoals in lib/poortwachter.ts, zodat zomertijd en de
 * tijdzone van de bezoeker geen dag verschuiven.
 */
import { datumLangNl, icsDatum, icsTekst, isoDatum, plusDagen, vouw } from "./poortwachter";

function dagenInMaand(jaar: number, maand: number): number {
  return new Date(Date.UTC(jaar, maand + 1, 0)).getUTCDate();
}

/**
 * `n` hele maanden terug (of vooruit, met een negatieve n). Valt de datum op
 * de laatste dag van zijn maand, dan wordt het de laatste dag van de doelmaand
 * (30 juni min drie maanden is 31 maart, niet 30 maart); anders dezelfde dag,
 * of de laatste dag als de doelmaand korter is.
 */
export function maandenTerug(d: Date, n: number): Date {
  const j = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const dag = d.getUTCDate();
  const laatste = dag === dagenInMaand(j, m);
  const doel = new Date(Date.UTC(j, m - n, 1, 12));
  const max = dagenInMaand(doel.getUTCFullYear(), doel.getUTCMonth());
  doel.setUTCDate(laatste ? max : Math.min(dag, max));
  return doel;
}

/** De werkdag (maandag tot en met vrijdag) op of vóór deze datum. */
export function werkdagOpOfVoor(d: Date): Date {
  let x = d;
  while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x = plusDagen(x, -1);
  return x;
}

/**
 * De uiterste opzegdatum: de opzegtermijn in hele maanden terug vanaf de
 * einddatum, en valt die in een weekend, de werkdag ervoor. Dan ligt de brief
 * er zeker op tijd.
 */
export function opzegdatum(einde: Date, maanden: number): Date {
  return werkdagOpOfVoor(maandenTerug(einde, maanden));
}

/** Hele dagen van `van` tot `tot`; negatief als `tot` al voorbij is. */
export function dagenTussen(van: Date, tot: Date): number {
  const a = Date.UTC(van.getUTCFullYear(), van.getUTCMonth(), van.getUTCDate());
  const b = Date.UTC(tot.getUTCFullYear(), tot.getUTCMonth(), tot.getUTCDate());
  return Math.round((b - a) / 86400000);
}

export function maandJaarNl(d: Date): string {
  const s = d.toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function datumKortNl(d: Date): string {
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export type OverstapStap = {
  sleutel: string;
  titel: string;
  wie: string;
  tekst: string;
  /** De dag waar de stap aan hangt; de agenda zet hem op die dag. */
  datum: Date;
  /** Zoals hij in de lijst staat: "Uiterlijk 31 maart 2027", "December 2026", "Nu". */
  wanneer: string;
  /** De opzegging: de enige harde termijn. */
  hard: boolean;
};

export type Overstap = {
  einde: Date;
  start: Date;
  maanden: number;
  opzeggen: Date;
  /** Dagen van vandaag tot de opzegdatum; negatief als hij voorbij is. */
  dagenOver: number;
  stappen: OverstapStap[];
};

/**
 * De hele planning. Stap 1 en 2 hangen aan de opzegdatum (drie en twee
 * maanden ervoor); liggen die al achter ons, dan staat er "Nu". Stap 4 tot en
 * met 7 hangen aan de startdatum bij de nieuwe arbodienst.
 */
export function overstap(einde: Date, maanden: number, start: Date, vandaag: Date): Overstap {
  const opzeggen = opzegdatum(einde, maanden);
  const nuOfMaand = (d: Date) => (dagenTussen(vandaag, d) < 0 ? "Nu" : maandJaarNl(d));
  const nuOfDatum = (d: Date) => (dagenTussen(vandaag, d) < 0 ? vandaag : d);
  const behoefte = maandenTerug(opzeggen, 3);
  const vergelijk = maandenTerug(opzeggen, 2);
  const contract = plusDagen(start, -42);
  const dossiers = plusDagen(start, -28);
  const informeren = plusDagen(start, -7);
  const evaluatie = maandenTerug(start, -3);
  const termijn = maanden === 1 ? "één maand" : `${["", "één", "twee", "drie", "vier", "vijf", "zes"][maanden] || maanden} maanden`;

  const stappen: OverstapStap[] = [
    {
      sleutel: "behoefte", titel: "Weet wat je nodig hebt", wie: "Werkgever", hard: false,
      datum: nuOfDatum(behoefte), wanneer: nuOfMaand(behoefte),
      tekst: "Hoeveel medewerkers, hoeveel verzuim, welke risico's uit de RI&E, en wat je nu mist: snelheid, een vast gezicht, overzicht, preventie. Die lijst is je meetlat.",
    },
    {
      sleutel: "vergelijk", titel: "Vergelijk op wat telt", wie: "Werkgever", hard: false,
      datum: nuOfDatum(vergelijk), wanneer: nuOfMaand(vergelijk),
      tekst: "Certificering, hoe snel je bij de bedrijfsarts terechtkunt, een vaste casemanager, de tarieven per onderdeel en wat er niet in zit.",
    },
    {
      sleutel: "opzeggen", titel: "Zeg je huidige contract op", wie: "Werkgever", hard: true,
      datum: opzeggen, wanneer: `Uiterlijk ${datumKortNl(opzeggen)}`,
      tekst: `Schriftelijk, met de einddatum erin, en vraag om een bevestiging. De opzegtermijn is ${termijn}. De brief hieronder staat al klaar.`,
    },
    {
      sleutel: "contract", titel: "Teken het basiscontract met de nieuwe arbodienst", wie: "Werkgever en arbodienst", hard: false,
      datum: nuOfDatum(contract), wanneer: dagenTussen(vandaag, contract) < 0 ? "Nu" : `Vóór ${datumKortNl(contract)}`,
      tekst: "Controleer of alle wettelijke onderdelen erin staan. Heb je een ondernemingsraad of personeelsvertegenwoordiging, dan heeft die instemmingsrecht bij de keuze.",
    },
    {
      sleutel: "dossiers", titel: "Draag de lopende dossiers over", wie: "Oude en nieuwe arbodienst", hard: false,
      datum: nuOfDatum(dossiers), wanneer: dagenTussen(vandaag, dossiers) < 0 ? "Nu" : `Vanaf ${datumKortNl(dossiers)}`,
      tekst: "Vier weken vóór de start. De medische dossiers gaan van bedrijfsarts naar bedrijfsarts, met toestemming van de medewerker; de nieuwe casemanager neemt de termijnen over.",
    },
    {
      sleutel: "informeren", titel: "Informeer je medewerkers", wie: "Werkgever", hard: false,
      datum: nuOfDatum(informeren), wanneer: dagenTussen(vandaag, informeren) < 0 ? "Nu" : `Week van ${datumKortNl(informeren)}`,
      tekst: "Wie de nieuwe arbodienst is, hoe je je ziek meldt en waar het spreekuur is. Zet het in het verzuimprotocol.",
    },
    {
      sleutel: "evaluatie", titel: "Evalueer na drie maanden", wie: "Werkgever en arbodienst", hard: false,
      datum: evaluatie, wanneer: maandJaarNl(evaluatie),
      tekst: "Wordt er gebeld zoals afgesproken? Klopt de rapportage? Zijn de termijnen gehaald?",
    },
  ];
  return { einde, start, maanden, opzeggen, dagenOver: dagenTussen(vandaag, opzeggen), stappen };
}

/**
 * Het agendabestand: elke stap als hele dag, de opzegging met een herinnering
 * een week vooraf. `hulp` is een slotzin in elke afspraak (agendaHulp in
 * lib/losseSites.ts).
 */
export function overstapIcs(o: Overstap, site: string, hulp = ""): string {
  const stempel = `${icsDatum(new Date())}T000000Z`;
  const regels: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//React2u//Overstap-planner//NL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsTekst(`Overstap arbodienst, einde contract ${datumKortNl(o.einde)}`)}`,
  ];
  for (const s of o.stappen) {
    regels.push(
      "BEGIN:VEVENT",
      `UID:overstap-${isoDatum(o.einde)}-${s.sleutel}@react2u.nl`,
      `DTSTAMP:${stempel}`,
      `DTSTART;VALUE=DATE:${icsDatum(s.datum)}`,
      `DTEND;VALUE=DATE:${icsDatum(plusDagen(s.datum, 1))}`,
      `SUMMARY:${icsTekst(`Overstap arbodienst: ${s.titel}`)}`,
      `DESCRIPTION:${icsTekst(`${s.hard ? "Uiterlijk op deze dag. " : ""}${s.tekst} Meer: ${site}${hulp ? `\n\n${hulp}` : ""}`)}`,
      `URL:${site}`,
    );
    if (s.hard) regels.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsTekst("Over een week: arbodienst opzeggen")}`, "TRIGGER:-P7D", "END:VALARM");
    regels.push("END:VEVENT");
  }
  regels.push("END:VCALENDAR");
  return regels.map(vouw).join("\r\n") + "\r\n";
}

export type BriefGegevens = {
  bedrijf: string;
  adres: string;
  plaats: string;
  arbodienst: string;
  arbodienstAdres: string;
  contractnummer: string;
  naam: string;
  functie: string;
};

export const LEGE_BRIEF: BriefGegevens = { bedrijf: "", adres: "", plaats: "", arbodienst: "", arbodienstAdres: "", contractnummer: "", naam: "", functie: "" };

export type Alinea = { soort: "adres" | "plaatsdatum" | "betreft" | "tekst" | "groet" | "ondertekening"; regels: string[] };

/**
 * De opzegbrief in alinea's, met [haken] waar nog iets in moet. Eén bron voor
 * de weergave op de pagina, het klembord en het Word-bestand.
 */
/** De opzegbrief; zonder einddatum staat er [einddatum contract], net als bij de andere lege velden. */
export function opzegbrief(g: BriefGegevens, o: { einde: Date | null; maanden: number }, vandaag: Date | null): Alinea[] {
  const v = (x: string, plek: string) => x.trim() || `[${plek}]`;
  const bedrijf = v(g.bedrijf, "Je bedrijfsnaam");
  const arbo = v(g.arbodienst, "Naam arbodienst");
  const termijn = o.maanden === 1 ? "één maand" : `${["", "één", "twee", "drie", "vier", "vijf", "zes"][o.maanden] || o.maanden} maanden`;
  const nummer = g.contractnummer.trim() ? `, contractnummer ${g.contractnummer.trim()},` : "";
  const adresAfzender = g.adres.trim() ? g.adres.trim().split(/\n|,\s*/) : ["[Adres]", "[Postcode en plaats]"];
  const adresArbo = g.arbodienstAdres.trim() ? g.arbodienstAdres.trim().split(/\n|,\s*/) : ["[Adres arbodienst]"];
  return [
    { soort: "adres", regels: [bedrijf, ...adresAfzender] },
    { soort: "adres", regels: [arbo, "T.a.v. de afdeling contractbeheer", ...adresArbo] },
    { soort: "plaatsdatum", regels: [`${v(g.plaats, "Plaats")}, ${vandaag ? datumKortNl(vandaag) : "[datum]"}`] },
    { soort: "betreft", regels: ["Betreft: opzegging basiscontract arbodienstverlening"] },
    { soort: "tekst", regels: ["Geachte heer, mevrouw,"] },
    {
      soort: "tekst",
      regels: [`Hiermee zeggen wij het basiscontract arbodienstverlening tussen ${bedrijf} en ${arbo}${nummer} op tegen de einddatum van ${o.einde ? datumKortNl(o.einde) : "[einddatum contract]"}, met inachtneming van de opzegtermijn van ${termijn}.`],
    },
    {
      soort: "tekst",
      regels: ["Wij verzoeken u deze opzegging schriftelijk te bevestigen en de lopende dossiers in overleg met onze nieuwe arbodienst over te dragen, met toestemming van de betrokken medewerkers, zodat geen termijn uit de Wet verbetering poortwachter wordt gemist."],
    },
    { soort: "groet", regels: ["Met vriendelijke groet,"] },
    { soort: "ondertekening", regels: [v(g.naam, "Naam"), `${v(g.functie, "Functie")}, ${bedrijf}`] },
  ];
}

export function briefAlsTekst(alineas: Alinea[]): string {
  return alineas.map((a) => a.regels.join("\n")).join("\n\n") + "\n";
}

function html(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * De brief als Word-bestand: HTML met de Word-naamruimte, zoals Word die zelf
 * als .doc kan bewaren. Word, LibreOffice en Pages openen het als gewoon
 * document; geen extra pakket nodig.
 */
export function briefAlsWord(alineas: Alinea[]): string {
  const body = alineas
    .map((a) => {
      const tekst = a.regels.map(html).join("<br>");
      return a.soort === "betreft" ? `<p><b>${tekst}</b></p>` : `<p>${tekst}</p>`;
    })
    .join("\n");
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Opzegging basiscontract arbodienstverlening</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5}p{margin:0 0 12pt}</style></head>
<body>
${body}
</body></html>`;
}

export { datumLangNl, isoDatum };
