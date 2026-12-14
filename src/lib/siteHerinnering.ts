/**
 * De herinnering per mail op poortwachterwijzer.nl en arbodienstoverstappen.nl
 * (migratie 0074): welke mails er bij een aanmelding horen, welke vandaag de
 * deur uit moeten, en wat erin staat. Puur, zodat het te testen is; de
 * database staat in siteHerinneringDb.ts, het versturen in mail.ts en de
 * dagelijkse ronde in api/cron/herinneringen.
 *
 * - poortwachterwijzer: een week voor elke termijn uit de Wet verbetering
 *   poortwachter, gerekend vanaf de eerste ziektedag. De evaluatie elke zes
 *   weken krijgt geen eigen mail (dat zouden er dertien zijn); hij staat als
 *   zin in de mails vanaf het plan van aanpak.
 * - arbodienstoverstappen: een maand en een week voor de uiterste opzegdatum.
 *
 * Datums zijn UTC-middag, zoals in lib/poortwachter.ts.
 */
import { dagenTussen, maandenTerug, opzegdatum } from "./overstap";
import { datumLangNl, isoDatum, parseDatum, plusDagen, termijnen } from "./poortwachter";

export const HERINNERING_SITES = ["poortwachterwijzer", "arbodienstoverstappen"] as const;
export type HerinneringSite = (typeof HERINNERING_SITES)[number];

export function isHerinneringSite(s: string): s is HerinneringSite {
  return (HERINNERING_SITES as readonly string[]).includes(s);
}

/** Een aanmelding, zoals hij in de tabel staat (zonder adres en token). */
export type Herinnering = {
  site: HerinneringSite;
  /** De eerste ziektedag of de einddatum van het contract, "JJJJ-MM-DD". */
  datum: string;
  /** De opzegtermijn in maanden; alleen op arbodienstoverstappen. */
  maanden: number | null;
};

/** Eén mail: de dag waarop hij gaat en de termijn waar hij over gaat. */
export type Moment = {
  sleutel: string;
  /** De dag waarop de mail gaat. */
  op: Date;
  /** De termijn zelf. */
  termijn: Date;
  titel: string;
  tekst: string;
  /** Wie aan zet is; alleen bij de poortwachtertermijnen. */
  wie: string | null;
  /** De week uit de wet; alleen bij de poortwachtertermijnen. */
  week: number | null;
  /** "uiterlijk" of "rond" deze dag. */
  aard: "uiterlijk" | "rond";
};

/** Hoeveel herinneringen één adres tegelijk mag hebben lopen. */
export const MAX_PER_ADRES = 5;

/** Alle mails die bij een aanmelding horen, op volgorde. Leeg bij een ongeldige datum. */
export function momenten(h: Herinnering): Moment[] {
  const datum = parseDatum(h.datum);
  if (!datum) return [];
  if (h.site === "poortwachterwijzer") {
    return termijnen(datum)
      .filter((t) => t.aard !== "herhalend")
      .map((t) => ({
        sleutel: t.sleutel, op: plusDagen(t.datum, -7), termijn: t.datum, titel: t.titel, tekst: t.tekst,
        wie: t.wie, week: t.week, aard: t.aard === "rond" ? "rond" as const : "uiterlijk" as const,
      }));
  }
  const maanden = h.maanden ?? 0;
  if (maanden < 1) return [];
  const opzeggen = opzegdatum(datum, maanden);
  const gedeeld = {
    termijn: opzeggen, titel: "Zeg je arbodienst op", wie: null, week: null, aard: "uiterlijk" as const,
    tekst: "Zeg schriftelijk op, met de einddatum erin, en vraag om een bevestiging.",
  };
  return [
    { sleutel: "maand", op: maandenTerug(opzeggen, 1), ...gedeeld },
    { sleutel: "week", op: plusDagen(opzeggen, -7), ...gedeeld },
  ];
}

/** De dag van de laatste termijn: daarna valt er niets meer te melden. */
export function eindigtOp(h: Herinnering): Date | null {
  const lijst = momenten(h);
  return lijst.length ? lijst[lijst.length - 1].termijn : null;
}

/** De mails die nog komen: de termijn ligt op of na vandaag en de mail is nog niet weg. */
export function komend(h: Herinnering, verstuurd: string[], vandaag: Date): Moment[] {
  return momenten(h).filter((m) => dagenTussen(vandaag, m.termijn) >= 0 && !verstuurd.includes(m.sleutel));
}

/**
 * De mails die nog komen zoals de dagelijkse ronde ze stuurt (teVersturen):
 * wat al had moeten gaan, gaat de eerstvolgende ochtend (`meteen`) als één
 * mail per termijn. Zo belooft het formulier er niet twee als er één komt.
 */
export function komendeMails(h: Herinnering, verstuurd: string[], vandaag: Date): { moment: Moment; meteen: boolean }[] {
  const lijst = komend(h, verstuurd, vandaag);
  const nu = new Map<string, Moment>();
  for (const m of lijst) if (dagenTussen(m.op, vandaag) >= 0) nu.set(isoDatum(m.termijn), m);
  return [
    ...[...nu.values()].map((moment) => ({ moment, meteen: true })),
    ...lijst.filter((m) => dagenTussen(m.op, vandaag) < 0).map((moment) => ({ moment, meteen: false })),
  ];
}

/**
 * Wat er vandaag uit moet: elke mail waarvan de dag is aangebroken, de termijn
 * nog niet voorbij is en die nog niet weg is. Zo haalt een gemiste ochtend
 * zichzelf in, en krijgt wie zich aanmeldt binnen de week voor een termijn de
 * mail meteen. Horen twee mails bij dezelfde termijn (een maand en een week
 * vooraf), dan gaat alleen de laatste; `afvinken` noemt ze allebei.
 */
export function teVersturen(h: Herinnering, verstuurd: string[], vandaag: Date): { sturen: Moment[]; afvinken: string[] } {
  const aan = momenten(h).filter((m) => dagenTussen(m.op, vandaag) >= 0 && dagenTussen(vandaag, m.termijn) >= 0 && !verstuurd.includes(m.sleutel));
  const perTermijn = new Map<string, Moment>();
  for (const m of aan) perTermijn.set(isoDatum(m.termijn), m);
  return { sturen: [...perTermijn.values()], afvinken: aan.map((m) => m.sleutel) };
}

export type Controle = { ok: true; h: Herinnering; eindigt: Date } | { ok: false; fout: string };

/**
 * De invoer van het formulier op de site. De datum moet kloppen en er moet nog
 * iets te melden zijn; een eerste ziektedag in de toekomst of een contract dat
 * al opgezegd had moeten zijn levert niets op.
 */
export function controleer(site: string, datum: string, maanden: string, vandaag: Date): Controle {
  if (!isHerinneringSite(site)) return { ok: false, fout: "Hier kun je geen herinnering aanzetten." };
  const d = parseDatum(datum);
  if (!d) return { ok: false, fout: site === "poortwachterwijzer" ? "Vul eerst de eerste ziektedag in." : "Vul eerst de einddatum van je contract in." };
  const m = site === "arbodienstoverstappen" ? Number(maanden) : null;
  if (m !== null && !(Number.isInteger(m) && m >= 1 && m <= 12)) return { ok: false, fout: "Kies een opzegtermijn van 1 tot 12 maanden." };
  const h: Herinnering = { site, datum: isoDatum(d), maanden: m };
  if (site === "poortwachterwijzer" && dagenTussen(d, vandaag) < 0) return { ok: false, fout: "De eerste ziektedag ligt in de toekomst." };
  if (site === "arbodienstoverstappen" && dagenTussen(vandaag, d) > 366 * 6) return { ok: false, fout: "Die einddatum ligt te ver weg. Controleer het jaar." };
  const eindigt = eindigtOp(h);
  if (!eindigt || !komend(h, [], vandaag).length) {
    return { ok: false, fout: site === "poortwachterwijzer" ? "Voor deze ziektedag komt er geen termijn meer aan." : "De opzegdatum is al voorbij. Bel ons, dan kijken we wat nog kan." };
  }
  return { ok: true, h, eindigt };
}

/* ---------- de teksten ---------- */

const datumKort = (d: Date) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Over een week", "Over 3 dagen", "Morgen", "Vandaag", "Over een maand". */
export function overHoeLang(vandaag: Date, termijn: Date): string {
  const n = dagenTussen(vandaag, termijn);
  if (n <= 0) return "Vandaag";
  if (n === 1) return "Morgen";
  if (n === 7) return "Over een week";
  if (n >= 28 && n <= 31) return "Over een maand";
  return `Over ${n} dagen`;
}

/** Wat de bezoeker aanzet, in één zin: voor het formulier, de bevestigingsmail en de pagina. */
export function watJeKrijgt(h: Herinnering): string {
  const d = parseDatum(h.datum);
  if (h.site === "poortwachterwijzer") {
    return `Een mail een week voor elke poortwachtertermijn, gerekend vanaf de eerste ziektedag${d ? ` ${datumKort(d)}` : ""}.`;
  }
  const opzeggen = d && h.maanden ? opzegdatum(d, h.maanden) : null;
  return `Een mail een maand en een week voor de uiterste opzegdatum${opzeggen ? `, ${datumKort(opzeggen)}` : ""}.`;
}

export type MailTekst = {
  onderwerp: string;
  /** Kleine regel boven de kop. */
  boven: string;
  kop: string;
  alineas: string[];
  knop: { tekst: string; pad: string };
  /** Hoe React2u bij deze stap helpt; staat apart onderaan de kaart. */
  hulp: { kop: string; tekst: string };
  /** Waarom de ontvanger deze mail krijgt; de link om te stoppen komt erachter. */
  waarom: string;
};

/** De bevestigingsmail: nog niets aangezet, eerst de klik. */
export function bevestigTekst(h: Herinnering, host: string): MailTekst {
  return {
    onderwerp: `Bevestig je herinnering van ${host}`,
    boven: host,
    kop: "Zet je herinnering aan",
    alineas: [
      `Je vroeg op ${host} om een herinnering per mail. ${watJeKrijgt(h)}`,
      "Klik op de knop om dat aan te zetten. Zonder die klik sturen we niets.",
    ],
    knop: { tekst: "Zet de herinnering aan", pad: "" },
    hulp: { kop: "", tekst: "" },
    waarom: `Heb je dit niet zelf gevraagd? Dan hoef je niets te doen: zonder bevestiging verdwijnt je adres na een week.`,
  };
}

/** De herinnering zelf, voor één termijn. `telefoon` is het nummer van React2u zoals het op de site staat. */
export function herinneringTekst(h: Herinnering, m: Moment, vandaag: Date, host: string, telefoon: string): MailTekst {
  const over = overHoeLang(vandaag, m.termijn);
  const dag = datumLangNl(m.termijn);
  const d = parseDatum(h.datum);
  if (h.site === "poortwachterwijzer") {
    // Vanaf het plan van aanpak loopt de evaluatie elke zes weken mee.
    const naPlan = (m.week ?? 0) > 8;
    return {
      onderwerp: `${over}: ${m.titel}`,
      boven: m.week ? `Wet verbetering poortwachter, week ${m.week}` : "Wet verbetering poortwachter",
      kop: `${m.titel}, ${m.aard} ${dag}`,
      alineas: [
        `${m.tekst}${m.wie ? ` Aan zet: ${m.wie.startsWith("UWV") ? m.wie : m.wie.charAt(0).toLowerCase() + m.wie.slice(1)}.` : ""}`,
        ...(naPlan ? ["Tussendoor: bespreek minstens elke zes weken hoe het gaat, stel het plan van aanpak bij en leg elk gesprek vast."] : []),
      ],
      knop: { tekst: "Bekijk alle termijnen", pad: `/?datum=${h.datum}#termijnen` },
      hulp: {
        kop: "Hulp bij deze stap?",
        tekst: `Een casemanager van React2u kijkt met je mee, ook als je nu bij een andere arbodienst zit. Bel ${telefoon} of antwoord op deze mail.`,
      },
      waarom: `Je krijgt deze mail omdat je op ${host} een herinnering hebt aangezet${d ? ` voor de eerste ziektedag ${datumKort(d)}` : ""}.`,
    };
  }
  return {
    onderwerp: `${over}: zeg je arbodienst op`,
    boven: "Overstappen van arbodienst",
    kop: `Zeg uiterlijk ${dag} op`,
    alineas: [
      `${d ? `Je contract loopt tot ${datumKort(d)}` : "Je contract loopt af"}${h.maanden ? `, met een opzegtermijn van ${h.maanden} ${h.maanden === 1 ? "maand" : "maanden"}` : ""}. De meeste contracten verlengen stilzwijgend: zeg je niet op tijd op, dan zit je er weer een jaar aan vast.`,
      m.tekst,
    ],
    knop: { tekst: "Maak je opzegbrief", pad: "/#brief" },
    hulp: {
      kop: "Nog geen nieuwe arbodienst?",
      tekst: `React2u neemt lopende dossiers over zonder gat, met één vaste casemanager. Bel ${telefoon} of antwoord op deze mail; je krijgt binnen één werkdag reactie.`,
    },
    waarom: `Je krijgt deze mail omdat je op ${host} een herinnering hebt aangezet voor de opzegdatum van je contract.`,
  };
}
