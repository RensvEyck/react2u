/**
 * De directielaag van de weekevaluatie (0077): wat de algemeen en de
 * commercieel directeur elke week invullen, naast elkaar gezet voor het
 * directieoverleg. Rens, 18 dec 2026: "welke vragen kunnen we
 * stellen in de weekevaluatie aan de algemeen en commercieel directeur", en
 * op het voorstel: "moet echt s tier" en "het moeten echt directie vragen
 * zijn van een serius directieteam".
 *
 * Wat dit meer maakt dan een vragenlijst:
 *
 * - **Uit het systeem**: bij het invullen ziet een directeur wat de week
 *   feitelijk opleverde (offertes, contracten, inrichting, actiepunten). Die
 *   cijfers vraagt het formulier dus niet; het vraagt om oordeel.
 * - **Toetsbaar**: wat te toetsen is, wordt getoetst. Het beeld van de
 *   algemeen directeur over het team staat naast wat het team zelf invulde; de
 *   schatting van de commercieel directeur in nieuwe klanten naast wat er de
 *   vier weken erna werkelijk tekende, en naast wat het team volgens de
 *   algemeen directeur kan starten.
 * - **Sturen, niet terugkijken**: de vragen zijn wat een directieteam
 *   bespreekt. Hoe zeker ben je van levering en omzet (algemeen), van
 *   pijplijn, klantbehoud en aansluiting (commercieel); een 5 of lager vraagt
 *   meteen de maatregel en de eigenaar. Elke week het besluit dat de directie
 *   moet nemen, met een voorstel erbij.
 * - **Een lus**: elke week één weekdoel, de week erna de vraag of het gehaald
 *   is.
 * - **Op tafel**: een korte agenda die zegt wat er opvalt, met namen en
 *   cijfers, en bovenaan wat aandacht vraagt.
 * - **Elke maand een toets** op hoe de directie bestuurt (één lijn,
 *   meningsverschillen op tafel, besluiten uitgevoerd, mandaat, cijfers, tijd
 *   voor de koers), elk kwartaal koers, doelen, risico en prioriteiten.
 * - **Over de rol, niet over het gevoel**: de vragen over energie, plezier,
 *   werkdruk, loskomen, trots en blijven zijn voor het team; de directie
 *   krijgt ze niet (Rens, 18 dec 2026). Er is ook geen aparte vraag voor de
 *   bestuurder ("niet voor de bestuurder").
 *
 * Puur, zonder database: lib/weekevaluatieDb.ts haalt op, dit rekent.
 */

import { datumOver, weergaveVan, type Offerte } from "./offertes";
import { soortVan, type Contract } from "./contracten";
import { maandagVan, maandVanWeek, plusWeken, weekBereik } from "./uren";
import {
  cijferTekst, gemiddelde, isKwartaalEinde, isMaandEinde, keuzeLabel, maandenInKwartaal, maandKort, schalenVoor, teksten, telKeuzes, vraag, weekKort,
  type Antwoorden, type DirectieRol, type Evaluatie, type Keuze, type Kwartaal, type Schaal, type Tekstvraag, type Vragenset,
} from "./weekevaluatie";

const TZ = "Europe/Amsterdam";

/** De Nederlandse datum (jjjj-mm-dd) van een tijdstip. */
export function datumNL(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
}

/** Of een tijdstip in de week van deze maandag valt, Nederlandse tijd. */
export function inWeek(iso: string | null | undefined, week: string): boolean {
  if (!iso) return false;
  const d = datumNL(iso);
  return d >= week && d < plusWeken(week, 1);
}

/* ---------- uit het systeem ---------- */

export type FeitOfferte = Pick<Offerte, "status" | "verstuurd_at" | "getekend_at" | "bekeken_at" | "geldig_tot">;
export type FeitContract = Pick<Contract, "status" | "soort" | "getekend_at">;
export type FeitKlant = { status: string };
export type FeitActiepunt = { gedaan_at: string | null };

export type Feit = { sleutel: string; label: string; waarde: number; /** Een stand van nu, geen telling over de week. */ nu?: boolean };

/** Een feit met het label in enkelvoud of meervoud. */
const feit = (sleutel: string, waarde: number, enkel: string, meer: string, nu = false): Feit => ({ sleutel, waarde, label: waarde === 1 ? enkel : meer, ...(nu ? { nu } : {}) });

/**
 * Wat de week feitelijk opleverde, voor bij het invullen. De commercieel
 * directeur ziet de verkoop, de algemeen directeur de klanten en het werk.
 * Tellingen gaan over de week zelf; een stand ("staan open", "in inrichting")
 * is van vandaag en heet zo. Null voor het team.
 */
export function directieFeiten(
  set: Vragenset,
  week: string,
  d: { offertes: FeitOfferte[]; contracten: FeitContract[]; klanten: FeitKlant[]; actiepunten: FeitActiepunt[] },
  vandaag = datumOver(0),
): Feit[] | null {
  if (set === "team") return null;
  const basis = d.contracten.filter((c) => soortVan(c) === "basiscontract");
  const nieuw = basis.filter((c) => c.status === "getekend" && inWeek(c.getekend_at, week)).length;
  if (set === "commercieel_directeur") {
    return [
      feit("verstuurd", d.offertes.filter((o) => inWeek(o.verstuurd_at, week)).length, "offerte verstuurd", "offertes verstuurd"),
      feit("getekend", d.offertes.filter((o) => o.status === "getekend" && inWeek(o.getekend_at, week)).length, "offerte getekend", "offertes getekend"),
      feit("contracten", nieuw, "basiscontract getekend", "basiscontracten getekend"),
      feit("open", d.offertes.filter((o) => ["verstuurd", "bekeken"].includes(weergaveVan(o, vandaag))).length, "offerte staat open", "offertes staan open", true),
    ];
  }
  return [
    feit("nieuw", nieuw, "nieuwe klant (basiscontract getekend)", "nieuwe klanten (basiscontract getekend)"),
    feit("inrichten", d.klanten.filter((k) => k.status === "inrichten").length, "klant in inrichting", "klanten in inrichting", true),
    feit("klanten", d.klanten.filter((k) => k.status === "klant").length, "klant live", "klanten live", true),
    feit("acties", d.actiepunten.filter((a) => !a.gedaan_at).length, "open actiepunt uit het CM-overleg", "open actiepunten uit het CM-overleg", true),
  ];
}

/** Nieuwe klanten per week (maandag → aantal): getekende basiscontracten, Nederlandse tijd. */
export function nieuwPerWeek(contracten: FeitContract[], weken: string[]): Map<string, number> {
  const uit = new Map(weken.map((w) => [w, 0]));
  for (const c of contracten) {
    if (c.status !== "getekend" || !c.getekend_at || soortVan(c) !== "basiscontract") continue;
    const w = weken.find((x) => inWeek(c.getekend_at, x));
    if (w) uit.set(w, (uit.get(w) ?? 0) + 1);
  }
  return uit;
}

/* ---------- de directie ---------- */

export type Lid = {
  user_id: string;
  naam: string;
  rol: DirectieRol;
  /** De evaluaties van het kwartaal, oudste eerst. */
  evaluaties: Evaluatie[];
  /** Gesloten weken zonder evaluatie. */
  gemist: string[];
};

const voornaam = (l: Lid) => l.naam.split(/\s+/)[0];
const opWeek = (l: Lid | null) => new Map((l?.evaluaties ?? []).map((e) => [e.week, e.antwoorden]));

/* ---------- spiegels ---------- */

export type BeeldPunt = { week: string; beeld: number | null; team: number | null; n: number };

/**
 * Het team volgens de algemeen directeur naast het team zelf: per week haar
 * of zijn inschatting en het gemiddelde weekcijfer van de collega's die
 * invulden (de directie niet meegerekend).
 */
export function teamBeeld(ad: Lid | null, team: Pick<Evaluatie, "week" | "antwoorden">[], weken: string[]): BeeldPunt[] {
  const per = opWeek(ad);
  return weken.map((week) => {
    const cijfers = team.filter((e) => e.week === week).map((e) => e.antwoorden.cijfer).filter((x): x is number => typeof x === "number");
    return { week, beeld: per.get(week)?.teambeeld ?? null, team: gemiddelde(cijfers), n: cijfers.length };
  });
}

/** Over hoeveel weken een schatting in nieuwe klanten gaat. */
export const PROGNOSE_WEKEN = 4;

export type PrognosePunt = {
  week: string;
  /** Wat de commercieel directeur in deze week verwachtte voor de vier weken erna. */
  verwacht: number | null;
  /** Wat het team in die vier weken volgens de algemeen directeur goed kon starten. */
  kan: number | null;
  /** Wat er in de vier weken erna werkelijk tekende; tot nu, als die weken nog niet om zijn. */
  getekend: number;
  /** Of de vier weken erna voorbij zijn, zodat de schatting te toetsen is. */
  compleet: boolean;
};

/** De weken van een schatting: de vier weken na de week waarin hij gemaakt werd. */
export function prognoseWeken(week: string): string[] {
  return Array.from({ length: PROGNOSE_WEKEN }, (_, i) => plusWeken(week, i + 1));
}

/**
 * Per week de schatting van de commercieel directeur, wat volgens de algemeen
 * directeur kon, en wat er de vier weken erna werkelijk tekende. `nieuw` moet
 * ook de vier weken na het kwartaal bevatten.
 */
export function prognoseSpiegel(ad: Lid | null, cd: Lid | null, nieuw: Map<string, number>, weken: string[], vandaag: string): PrognosePunt[] {
  const a = opWeek(ad);
  const c = opWeek(cd);
  const deze = maandagVan(vandaag);
  return weken.map((week) => {
    const na = prognoseWeken(week).filter((w) => w <= deze);
    return {
      week,
      verwacht: c.get(week)?.prognose ?? null,
      kan: a.get(week)?.capaciteit ?? null,
      getekend: na.reduce((som, w) => som + (nieuw.get(w) ?? 0), 0),
      compleet: plusWeken(week, PROGNOSE_WEKEN) < deze,
    };
  });
}

/* ---------- weekdoelen ---------- */

export type Weekdoel = {
  week: string;
  doel: string;
  /** Gehaald, deels of niet, uit de week erna; null zolang die er niet is. */
  stand: string | null;
  /** Wat hielp of tegenhield. */
  terug: string | null;
};

/** De weekdoelen van een directeur, oudste eerst, met wat de week erna zei. */
export function weekdoelen(l: Lid | null): Weekdoel[] {
  const per = opWeek(l);
  return (l?.evaluaties ?? [])
    .filter((e) => e.antwoorden.weekdoel)
    .map((e) => {
      const na = per.get(plusWeken(e.week, 1));
      return { week: e.week, doel: e.antwoorden.weekdoel!, stand: na?.weekdoel_stand?.[0] ?? null, terug: na?.weekdoel_terug ?? null };
    });
}

export type WeekdoelTelling = { gehaald: number; deels: number; niet: number; beoordeeld: number };

export function weekdoelTelling(lijst: Weekdoel[]): WeekdoelTelling {
  const t = (s: string) => lijst.filter((d) => d.stand === s).length;
  const gehaald = t("gehaald");
  const deels = t("deels");
  const niet = t("niet");
  return { gehaald, deels, niet, beoordeeld: gehaald + deels + niet };
}

/** "3 gehaald · 1 deels · 1 niet", of null zonder beoordeelde weekdoelen. */
export function weekdoelZin(t: WeekdoelTelling): string | null {
  if (!t.beoordeeld) return null;
  return [t.gehaald ? `${t.gehaald} gehaald` : null, t.deels ? `${t.deels} deels` : null, t.niet ? `${t.niet} niet` : null].filter(Boolean).join(" · ");
}

export const standLabel = (s: string) => keuzeLabel("weekdoel_stand", s);

/* ---------- op tafel ---------- */

export type Toon = "let-op" | "info" | "goed";
export type Tafelpunt = { toon: Toon; titel: string; tekst: string; wie?: DirectieRol; week?: string };

/** Vanaf hoeveel punten verschil het beeld van het team een gespreksonderwerp is. */
export const BEELD_VERSCHIL = 2;
/** Een 5 of lager is onvoldoende: daar vraagt het formulier door, en het komt op tafel. */
export const ONVOLDOENDE = 5;
/** Een stelling (eens/oneens) op of onder deze grens valt op. */
export const ONEENS = 5;
/** Een schatting die er zoveel naast zit, is een gespreksonderwerp. */
export const PROGNOSE_MARGE = 2;

const VOLGORDE: Record<Toon, number> = { "let-op": 0, info: 1, goed: 2 };

/** Het laatste ingevulde cijfer voor een schaal, met de week. */
function laatste(l: Lid | null, s: Schaal): { week: string; waarde: number; a: Antwoorden } | null {
  const e = [...(l?.evaluaties ?? [])].reverse().find((x) => typeof x.antwoorden[s] === "number");
  return e ? { week: e.week, waarde: e.antwoorden[s] as number, a: e.antwoorden } : null;
}

/** Het laatste maandantwoord op een stelling. */
function laatsteMaand(l: Lid | null, s: Schaal): { maand: string; waarde: number } | null {
  const e = [...(l?.evaluaties ?? [])].reverse().find((x) => isMaandEinde(x.week) && typeof x.antwoorden[s] === "number");
  return e ? { maand: maandVanWeek(e.week), waarde: e.antwoorden[s] as number } : null;
}

/** Een tekst uit de laatste twee ingevulde weken, nieuwste eerst. */
function recenteTekst(l: Lid, k: Tekstvraag): { week: string; tekst: string } | null {
  const recent = new Set(l.evaluaties.slice(-2).map((e) => e.week));
  return teksten(l.evaluaties, k).find((t) => recent.has(t.week)) ?? null;
}

const MAAND_LANG = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const maandLang = (m: string) => MAAND_LANG[Number(m.slice(5, 7)) - 1] ?? m;
const klanten = (n: number) => `${n} nieuwe ${n === 1 ? "klant" : "klanten"}`;
const citaat = (t: string) => `"${t.replace(/\s+/g, " ").trim()}"`;

const klein = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** Een stelling als zin in een citaat: zonder hoofdletter en punt. */
const stellingZin = (s: Schaal) => klein(vraag(s).label).replace(/\.$/, "");

/** Wat een directeur elke week bestuurt: een 5 of lager komt op tafel, met de doorvraag erbij. */
const ZORGEN: { rol: DirectieRol; schaal: Schaal; doorvraag: Tekstvraag; titel: string }[] = [
  { rol: "algemeen_directeur", schaal: "levering", doorvraag: "levering_wat", titel: "Afspraken met klanten in gevaar" },
  { rol: "algemeen_directeur", schaal: "omzet", doorvraag: "omzet_wat", titel: "Omzet niet op koers" },
  { rol: "commercieel_directeur", schaal: "pijplijn", doorvraag: "pijplijn_wat", titel: "Te weinig in de pijplijn" },
  { rol: "commercieel_directeur", schaal: "klantbehoud", doorvraag: "klantbehoud_wat", titel: "Een klant staat op het spel" },
  { rol: "commercieel_directeur", schaal: "aansluiting", doorvraag: "aansluiting_wat", titel: "Verkoop en uitvoering lopen uit de pas" },
];

/** De maandstellingen die bij een 5 of lager op tafel komen (één lijn heeft een eigen regel, met beide cijfers). */
const STELLINGEN: { schaal: Schaal; toon: Toon; titel: string; rol?: DirectieRol }[] = [
  { schaal: "openheid", toon: "let-op", titel: "Meningsverschillen blijven buiten het overleg" },
  { schaal: "afspraken", toon: "let-op", titel: "Besluiten worden niet uitgevoerd" },
  { schaal: "mandaat", toon: "let-op", titel: "Het mandaat is niet helder" },
  { schaal: "onderbouwd", toon: "info", titel: "Besluiten zonder cijfers" },
  { schaal: "aanhetbedrijf", toon: "info", titel: "Weinig tijd voor koers en verbetering" },
  { schaal: "borging", toon: "let-op", titel: "De uitvoering leunt op één persoon", rol: "algemeen_directeur" },
  { schaal: "onderscheid", toon: "info", titel: "Werkgevers zien het onderscheid niet", rol: "commercieel_directeur" },
];

/**
 * Wat er deze weken op tafel hoort, belangrijkste eerst: wat aandacht vraagt,
 * dan ter info en wat goed gaat. Elke regel noemt wie, welke week en welke cijfers, zodat niemand eerst
 * hoeft te zoeken. Zonder iets dat opvalt één rustige regel.
 */
export function opTafel(i: {
  ad: Lid | null;
  cd: Lid | null;
  beeld: BeeldPunt[];
  prognose: PrognosePunt[];
}): Tafelpunt[] {
  const uit: Tafelpunt[] = [];
  const { ad, cd } = i;
  const leden = [ad, cd].filter((l): l is Lid => Boolean(l));

  // 1. Het beeld van het team.
  if (ad) {
    const met = i.beeld.filter((p) => p.beeld !== null && p.team !== null);
    const l = met.at(-1);
    if (l) {
      const verschil = Math.round((l.beeld! - l.team!) * 10) / 10;
      if (Math.abs(verschil) >= BEELD_VERSCHIL) {
        uit.push({
          toon: "let-op", wie: ad.rol, week: l.week, titel: "Beeld van het team wijkt af",
          tekst: `${voornaam(ad)} schatte het team in ${weekKort(l.week)} op een ${l.beeld}; het team gaf zichzelf gemiddeld een ${cijferTekst(l.team)}. ${verschil > 0 ? "Het team heeft het zwaarder dan het lijkt." : "Het team is positiever dan gedacht."}`,
        });
      } else if (met.length >= 3 && met.slice(-3).every((p) => Math.abs(p.beeld! - p.team!) < 1.5)) {
        uit.push({ toon: "goed", wie: ad.rol, titel: "Beeld van het team klopt", tekst: `De laatste drie weken zat ${voornaam(ad)} binnen anderhalve punt van wat het team zelf gaf.` });
      }
    }
  }

  // 2. Prognose en startcapaciteit: wat er verwacht wordt naast wat de uitvoering kan starten, in dezelfde week.
  if (ad && cd) {
    const p = [...i.prognose].reverse().find((x) => x.verwacht !== null && x.kan !== null);
    if (p && p.verwacht! > p.kan!) {
      uit.push({
        toon: "let-op", week: p.week, titel: "De prognose ligt boven de startcapaciteit",
        tekst: `${voornaam(cd)} verwacht in de vier weken na ${weekKort(p.week)} ${klanten(p.verwacht!)}; volgens ${voornaam(ad)} kan de uitvoering er ${p.kan} verantwoord starten.`,
      });
    } else if (p && p.kan! - p.verwacht! >= PROGNOSE_MARGE) {
      uit.push({
        toon: "info", week: p.week, titel: "Ruimte voor meer klanten",
        tekst: `De uitvoering kan er in de vier weken na ${weekKort(p.week)} volgens ${voornaam(ad)} ${p.kan} starten; ${voornaam(cd)} verwacht er ${p.verwacht}.`,
      });
    }
  }

  // 3. De prognose naast wat er tekende, zodra de vier weken erna om zijn.
  if (cd) {
    const getoetst = i.prognose.filter((p) => p.compleet && p.verwacht !== null);
    const twee = getoetst.slice(-2);
    const zin = (p: PrognosePunt) => `${weekKort(p.week)} ${klanten(p.verwacht!)}, er tekenden er ${p.getekend}`;
    if (twee.length === 2 && twee.every((p) => p.verwacht! - p.getekend >= PROGNOSE_MARGE)) {
      uit.push({ toon: "let-op", wie: cd.rol, week: twee[1].week, titel: "De prognose ligt steeds te hoog", tekst: `${voornaam(cd)} verwachtte in ${twee.map(zin).join("; in ")}.` });
    } else if (twee.length === 2 && twee.every((p) => p.getekend - p.verwacht! >= PROGNOSE_MARGE)) {
      uit.push({ toon: "goed", wie: cd.rol, week: twee[1].week, titel: "Er tekent meer dan verwacht", tekst: `${voornaam(cd)} verwachtte in ${twee.map(zin).join("; in ")}.` });
    } else {
      const p = getoetst.at(-1);
      if (p && Math.abs(p.getekend - p.verwacht!) < PROGNOSE_MARGE) {
        uit.push({ toon: "goed", wie: cd.rol, week: p.week, titel: "De prognose klopte", tekst: `${voornaam(cd)} verwachtte in ${zin(p)}.` });
      } else if (p) {
        uit.push({ toon: "info", wie: cd.rol, week: p.week, titel: "Prognose en werkelijkheid", tekst: `${voornaam(cd)} verwachtte in ${zin(p)}.` });
      }
    }
  }

  // 4. Wat een directeur bestuurt, met een 5 of lager: de laatste week, met de maatregel erbij.
  for (const l of leden) {
    for (const r of ZORGEN.filter((x) => x.rol === l.rol)) {
      const z = laatste(l, r.schaal);
      if (!z || z.waarde > ONVOLDOENDE) continue;
      const wat = z.a[r.doorvraag];
      uit.push({
        toon: "let-op", wie: l.rol, week: z.week, titel: r.titel,
        tekst: `${voornaam(l)} gaf in ${weekKort(z.week)} een ${z.waarde} voor "${klein(vraag(r.schaal).kort)}".${wat ? ` ${citaat(wat)}` : ""}`,
      });
    }
  }

  // 5. Weekdoelen: twee keer op rij niet gehaald, geen weekdoel meer, of steeds gehaald.
  for (const l of leden) {
    const lijst = weekdoelen(l);
    const beoordeeld = lijst.filter((d) => d.stand);
    const laatsteTwee = beoordeeld.slice(-2);
    const t = weekdoelTelling(lijst);
    const recent = l.evaluaties.slice(-2);
    if (laatsteTwee.length === 2 && laatsteTwee.every((d) => d.stand === "niet")) {
      uit.push({
        toon: "let-op", wie: l.rol, week: laatsteTwee[1].week, titel: "Twee weekdoelen op rij niet gehaald",
        tekst: `${voornaam(l)}: ${laatsteTwee.map((d) => `${weekKort(d.week)} ${citaat(d.doel)}`).join(", ")}.`,
      });
    } else if (recent.length === 2 && recent.every((e) => !e.antwoorden.weekdoel)) {
      uit.push({ toon: "info", wie: l.rol, week: recent[1].week, titel: `${voornaam(l)} zette geen weekdoel`, tekst: `Niet in ${weekKort(recent[0].week)} en niet in ${weekKort(recent[1].week)}.` });
    } else if (t.beoordeeld >= 4 && t.gehaald / t.beoordeeld >= 0.75) {
      uit.push({ toon: "goed", wie: l.rol, titel: `${voornaam(l)} haalt de weekdoelen`, tekst: `${t.gehaald} van de ${t.beoordeeld} weekdoelen dit kwartaal gehaald.` });
    }
  }

  // 6. Een besluit dat de directie moet nemen, met het voorstel.
  for (const l of leden) {
    const b = recenteTekst(l, "besluit");
    if (b) uit.push({ toon: "info", wie: l.rol, week: b.week, titel: `${voornaam(l)} vraagt een besluit`, tekst: b.tekst });
  }

  // 7. Hoe de directie bestuurt (maandvragen): één lijn, en elke stelling met een 5 of lager.
  if (ad && cd) {
    const a = laatsteMaand(ad, "eenlijn");
    const c = laatsteMaand(cd, "eenlijn");
    if (a && c && a.maand === c.maand && (Math.abs(a.waarde - c.waarde) >= 3 || Math.min(a.waarde, c.waarde) <= ONEENS)) {
      uit.push({ toon: "let-op", titel: "Niet op één lijn", tekst: `In ${maandLang(a.maand)} gaf ${voornaam(ad)} een ${a.waarde} en ${voornaam(cd)} een ${c.waarde} voor "${stellingZin("eenlijn")}".` });
    }
  }
  for (const l of leden) {
    for (const st of STELLINGEN.filter((x) => !x.rol || x.rol === l.rol)) {
      const m = laatsteMaand(l, st.schaal);
      if (m && m.waarde <= ONEENS) uit.push({ toon: st.toon, wie: l.rol, titel: st.titel, tekst: `${voornaam(l)} gaf in ${maandLang(m.maand)} een ${m.waarde} voor "${stellingZin(st.schaal)}".` });
    }
  }

  // 8. Weinig vertrouwen in de koers, uit de terugblik van het kwartaal.
  for (const l of leden) {
    const t = terugblik(l);
    if (t && typeof t.koers === "number" && t.koers <= ONVOLDOENDE) {
      uit.push({ toon: "let-op", wie: l.rol, titel: "Weinig vertrouwen in de koers", tekst: `${voornaam(l)} gaf een ${t.koers} voor "${klein(vraag("koers").kort)}".${t.risico ? ` Grootste risico: ${citaat(t.risico)}` : ""}` });
    }
  }

  // 9. Gemiste weken.
  for (const l of leden) {
    if (l.gemist.length) uit.push({ toon: "info", wie: l.rol, titel: `${voornaam(l)} miste ${l.gemist.length === 1 ? "een week" : `${l.gemist.length} weken`}`, tekst: `Niet ingevuld: ${l.gemist.map(weekKort).join(", ")}.` });
  }

  if (!uit.some((p) => p.toon === "let-op") && leden.some((l) => l.evaluaties.length)) {
    uit.push({ toon: "goed", titel: "Niets wat opvalt", tekst: "De cijfers van de directie geven deze weken geen reden om iets op tafel te leggen." });
  }
  return uit.sort((a, b) => VOLGORDE[a.toon] - VOLGORDE[b.toon]);
}

/* ---------- logboek ---------- */

export type LogWeek = { week: string; ad: Antwoorden | null; cd: Antwoorden | null };

/** Wat het logboek per week toont, in deze volgorde. */
export const LOG_SLEUTELS = [
  "besluit", "organisatie", "markt", "levering_wat", "omzet_wat", "pijplijn_wat", "klantbehoud_wat", "aansluiting_wat", "cijfers_toelichting",
] as const satisfies readonly Tekstvraag[];

/** Per week wat de directeuren schreven, nieuwste eerst; weken zonder tekst vallen weg. */
export function logboek(ad: Lid | null, cd: Lid | null, weken: string[]): LogWeek[] {
  const a = opWeek(ad);
  const c = opWeek(cd);
  const heeft = (x: Antwoorden | undefined) => Boolean(x && LOG_SLEUTELS.some((k) => x[k]));
  return [...weken]
    .reverse()
    .filter((w) => heeft(a.get(w)) || heeft(c.get(w)))
    .map((w) => ({ week: w, ad: a.get(w) ?? null, cd: c.get(w) ?? null }));
}

/** Wat de commercieel directeur in de markt hoorde: de thema's geteld, de zinnen erbij. */
export function uitDeMarkt(cd: Lid | null): { themas: (Keuze & { aantal: number })[]; zinnen: { week: string; tekst: string }[] } {
  const e = cd?.evaluaties ?? [];
  return { themas: telKeuzes(e, "markt_themas"), zinnen: teksten(e, "markt") };
}

/* ---------- per maand en per kwartaal ---------- */

export type MaandVergelijking = {
  maanden: string[];
  rijen: { sleutel: Schaal; label: string; kort: string; ad: (number | null)[] | null; cd: (number | null)[] | null }[];
};

/**
 * De maandstellingen van de twee directeuren naast elkaar: per stelling de
 * maanden van het kwartaal, eerst de algemeen dan de commercieel directeur.
 * Een stelling die alleen bij één rol hoort, is bij de ander null.
 */
export function maandVergelijking(ad: Lid | null, cd: Lid | null, k: Kwartaal): MaandVergelijking {
  const maanden = maandenInKwartaal(k);
  const waarden = (l: Lid | null, s: Schaal) => {
    const per = new Map<string, number>();
    for (const e of l?.evaluaties ?? []) if (isMaandEinde(e.week) && typeof e.antwoorden[s] === "number") per.set(maandVanWeek(e.week), e.antwoorden[s] as number);
    return maanden.map((m) => per.get(m) ?? null);
  };
  const adSchalen = new Set(schalenVoor("algemeen_directeur", "maand").map((v) => v.sleutel));
  const cdSchalen = new Set(schalenVoor("commercieel_directeur", "maand").map((v) => v.sleutel));
  const rijen = [...schalenVoor("algemeen_directeur", "maand"), ...schalenVoor("commercieel_directeur", "maand").filter((v) => !adSchalen.has(v.sleutel))].map((v) => ({
    sleutel: v.sleutel, label: v.label, kort: v.kort,
    ad: ad && adSchalen.has(v.sleutel) ? waarden(ad, v.sleutel) : null,
    cd: cd && cdSchalen.has(v.sleutel) ? waarden(cd, v.sleutel) : null,
  }));
  return { maanden, rijen };
}

/** De terugblik van het kwartaal van één directeur, als die er is. */
export function terugblik(l: Lid | null): Antwoorden | null {
  const e = (l?.evaluaties ?? []).find((x) => isKwartaalEinde(x.week) && (x.antwoorden.koers !== undefined || x.antwoorden.risico));
  return e?.antwoorden ?? null;
}

/** De risico's van beide directeuren, geteld. */
export function risicos(ad: Lid | null, cd: Lid | null): (Keuze & { aantal: number })[] {
  return telKeuzes([...(ad?.evaluaties ?? []), ...(cd?.evaluaties ?? [])].filter((e) => isKwartaalEinde(e.week)), "risico_themas");
}

/** "wk 51 · 14–20 dec", voor in een kop. */
export function weekKop(week: string): string {
  return `${weekKort(week)} · ${weekBereik(week)}`;
}

/** "okt", "nov", "dec": de maandkoppen. */
export const maandKop = maandKort;
