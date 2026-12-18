/**
 * De directielaag van de weekevaluatie (0077): wat de algemeen en de
 * commercieel directeur elke week invullen, naast elkaar gezet voor het
 * overleg met de bestuurder. Rens, 18 dec 2026: "welke vragen kunnen we
 * stellen in de weekevaluatie aan de algemeen en commercieel directeur", en
 * op het voorstel: "moet echt s tier".
 *
 * Drie dingen maken dit meer dan een vragenlijst:
 *
 * - **Uit het systeem**: bij het invullen ziet een directeur wat de week
 *   feitelijk opleverde (offertes, contracten, inrichting, actiepunten). Die
 *   cijfers vraagt het formulier dus niet; het vraagt om oordeel en gevoel.
 * - **Spiegels**: de inschatting van de algemeen directeur over het team staat
 *   naast wat het team zelf invulde, en het vertrouwen van de commercieel
 *   directeur in de pijplijn naast wat er werkelijk tekende.
 * - **Op tafel**: een korte agenda die zegt wat er opvalt, met namen en
 *   cijfers, zodat het overleg begint bij wat ertoe doet.
 *
 * Puur, zonder database: lib/weekevaluatieDb.ts haalt op, dit rekent.
 */

import { datumOver, weergaveVan, type Offerte } from "./offertes";
import { soortVan, type Contract } from "./contracten";
import { maandVanWeek, plusWeken, weekBereik } from "./uren";
import {
  cijferTekst, gemiddelde, isKwartaalEinde, isMaandEinde, maandenInKwartaal, maandKort, schalenVoor, schalenZin, teksten, telKeuzes, weekKort,
  type Antwoorden, type DirectieRol, type Evaluatie, type Keuze, type Kwartaal, type Schaal, type Signaal, type Vragenset,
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

/** Getekende offertes per week (maandag → aantal), Nederlandse tijd. */
export function getekendPerWeek(offertes: Pick<FeitOfferte, "status" | "getekend_at">[], weken: string[]): Map<string, number> {
  const uit = new Map(weken.map((w) => [w, 0]));
  for (const o of offertes) {
    if (o.status !== "getekend" || !o.getekend_at) continue;
    const w = weken.find((x) => inWeek(o.getekend_at, x));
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

export type VertrouwenPunt = { week: string; vertrouwen: number | null; getekend: number };

/** Het vertrouwen van de commercieel directeur in de pijplijn naast wat er die week tekende. */
export function pijplijnSpiegel(cd: Lid | null, getekend: Map<string, number>, weken: string[]): VertrouwenPunt[] {
  const per = opWeek(cd);
  return weken.map((week) => ({ week, vertrouwen: per.get(week)?.pijplijn ?? null, getekend: getekend.get(week) ?? 0 }));
}

/* ---------- op tafel ---------- */

export type Toon = "let-op" | "info" | "goed";
export type Tafelpunt = { toon: Toon; titel: string; tekst: string; wie?: DirectieRol; week?: string };

/** Vanaf hoeveel punten verschil het beeld van het team een gespreksonderwerp is. */
export const BEELD_VERSCHIL = 2;
/** Een cijfer op of onder deze grens valt op. */
export const LAAG = 4;
/** Een stelling (eens/oneens) op of onder deze grens valt op. */
export const ONEENS = 5;

const VOLGORDE: Record<Toon, number> = { "let-op": 0, info: 1, goed: 2 };

/** Het laatste ingevulde cijfer voor een schaal, met de week. */
function laatste(l: Lid | null, s: Schaal): { week: string; waarde: number } | null {
  const e = [...(l?.evaluaties ?? [])].reverse().find((x) => typeof x.antwoorden[s] === "number");
  return e ? { week: e.week, waarde: e.antwoorden[s] as number } : null;
}

/** Het laatste maandantwoord op een stelling. */
function laatsteMaand(l: Lid | null, s: Schaal): { maand: string; waarde: number } | null {
  const e = [...(l?.evaluaties ?? [])].reverse().find((x) => isMaandEinde(x.week) && typeof x.antwoorden[s] === "number");
  return e ? { maand: maandVanWeek(e.week), waarde: e.antwoorden[s] as number } : null;
}

const MAAND_LANG = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const maandLang = (m: string) => MAAND_LANG[Number(m.slice(5, 7)) - 1] ?? m;

/**
 * Wat er deze weken op tafel hoort, belangrijkste eerst. Elke regel noemt wie,
 * welke week en welke cijfers, zodat niemand eerst hoeft te zoeken. Zonder
 * iets dat opvalt één rustige regel.
 */
export function opTafel(i: {
  ad: Lid | null;
  cd: Lid | null;
  beeld: BeeldPunt[];
  pijplijn: VertrouwenPunt[];
  /** Twee zware weken achter elkaar, uit de signalen van het kwartaal. */
  signalen: Signaal[];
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

  // 2. De pijplijn: zakt het vertrouwen, of is er veel vertrouwen en tekent er niets?
  if (cd) {
    const met = i.pijplijn.filter((p) => p.vertrouwen !== null);
    const drie = met.slice(-3);
    if (drie.length === 3 && drie[0].vertrouwen! > drie[1].vertrouwen! && drie[1].vertrouwen! > drie[2].vertrouwen! && drie[0].vertrouwen! - drie[2].vertrouwen! >= 2) {
      uit.push({
        toon: "let-op", wie: cd.rol, week: drie[2].week, titel: "Vertrouwen in de pijplijn zakt",
        tekst: `${voornaam(cd)} gaf ${drie.map((p) => `${p.vertrouwen} (${weekKort(p.week)})`).join(", dan ")}.`,
      });
    }
    const vier = i.pijplijn.slice(-4);
    const ingevuld = vier.filter((p) => p.vertrouwen !== null);
    const getekend = vier.reduce((s, p) => s + p.getekend, 0);
    if (ingevuld.length >= 3 && ingevuld.every((p) => p.vertrouwen! >= 7) && getekend === 0) {
      uit.push({
        toon: "let-op", wie: cd.rol, titel: "Veel vertrouwen, nog niets getekend",
        tekst: `${voornaam(cd)} gaf de pijplijn de laatste weken steeds een 7 of hoger, maar in ${weekKort(vier[0].week)} tot en met ${weekKort(vier[vier.length - 1].week)} tekende er geen offerte.`,
      });
    } else if (getekend >= 2) {
      uit.push({ toon: "goed", wie: cd.rol, titel: "Er tekent wat", tekst: `${getekend} offertes getekend in ${weekKort(vier[0].week)} tot en met ${weekKort(vier[vier.length - 1].week)}.` });
    }
  }

  // 3. Toe aan het eigen werk: twee weken achter elkaar laag.
  for (const l of leden) {
    const per = opWeek(l);
    const e = [...l.evaluaties].reverse().find((x) => typeof x.antwoorden.focus === "number" && typeof per.get(plusWeken(x.week, -1))?.focus === "number");
    if (!e) continue;
    const nu = e.antwoorden.focus!;
    const ervoor = per.get(plusWeken(e.week, -1))!.focus!;
    if (nu <= LAAG && ervoor <= LAAG) {
      uit.push({
        toon: "let-op", wie: l.rol, week: e.week, titel: "De brandjes winnen",
        tekst: `${voornaam(l)} kwam in ${weekKort(plusWeken(e.week, -1))} en ${weekKort(e.week)} nauwelijks toe aan het eigen werk (${ervoor} en ${nu}).`,
      });
    }
  }

  // 4. Grip op de uitvoering, en of verkoop en uitvoering bij elkaar passen.
  const grip = laatste(ad, "grip");
  if (ad && grip && grip.waarde <= LAAG) {
    uit.push({ toon: "let-op", wie: ad.rol, week: grip.week, titel: "Zorgen over de uitvoering", tekst: `${voornaam(ad)} gaf in ${weekKort(grip.week)} een ${grip.waarde} voor grip op de uitvoering: er blijft iets liggen.` });
  }
  const aansluiting = laatste(cd, "aansluiting");
  const bezetting = laatsteMaand(ad, "bezetting");
  if (cd && aansluiting && aansluiting.waarde <= ONEENS) {
    const ook = ad && bezetting && bezetting.waarde <= ONEENS ? ` ${voornaam(ad)} gaf in ${maandLang(bezetting.maand)} een ${bezetting.waarde} voor "het team kan de klanten aan".` : "";
    uit.push({ toon: "let-op", wie: cd.rol, week: aansluiting.week, titel: "Verkoop en uitvoering lopen uit de pas", tekst: `${voornaam(cd)} gaf in ${weekKort(aansluiting.week)} een ${aansluiting.waarde} voor "past bij wat het team kan waarmaken".${ook}` });
  } else if (ad && bezetting && bezetting.waarde <= ONEENS) {
    uit.push({ toon: "let-op", wie: ad.rol, titel: "Het team kan de klanten nauwelijks aan", tekst: `${voornaam(ad)} gaf in ${maandLang(bezetting.maand)} een ${bezetting.waarde} voor "het team kan het huidige aantal klanten goed aan".` });
  }

  // 5. De directie samen: één lijn, ruimte, afspraken (maandvragen).
  if (ad && cd) {
    const a = laatsteMaand(ad, "eenlijn");
    const c = laatsteMaand(cd, "eenlijn");
    if (a && c && a.maand === c.maand && (Math.abs(a.waarde - c.waarde) >= 3 || Math.min(a.waarde, c.waarde) <= ONEENS)) {
      uit.push({ toon: "let-op", titel: "Niet op één lijn", tekst: `In ${maandLang(a.maand)} gaf ${voornaam(ad)} een ${a.waarde} en ${voornaam(cd)} een ${c.waarde} voor "we trekken dezelfde kant op".` });
    }
  }
  for (const l of leden) {
    const m = laatsteMaand(l, "mandaat");
    if (m && m.waarde <= ONEENS) uit.push({ toon: "let-op", wie: l.rol, titel: "Te weinig ruimte om te beslissen", tekst: `${voornaam(l)} gaf in ${maandLang(m.maand)} een ${m.waarde} voor "ik heb de ruimte om te beslissen wat bij mijn rol hoort".` });
    const af = laatsteMaand(l, "afspraken");
    if (af && af.waarde <= ONEENS) uit.push({ toon: "let-op", wie: l.rol, titel: "Afspraken worden niet nagekomen", tekst: `${voornaam(l)} gaf in ${maandLang(af.maand)} een ${af.waarde} voor "wat we als directie afspreken, gebeurt ook".` });
  }

  // 6. Twee zware weken (dezelfde regel als bij het team).
  for (const s of i.signalen) {
    const l = leden.find((x) => x.user_id === s.user_id);
    if (l) uit.push({ toon: "let-op", wie: l.rol, week: s.week, titel: "Twee zware weken", tekst: `${voornaam(l)} gaf in ${weekKort(plusWeken(s.week, -1))} en ${weekKort(s.week)} een ${LAAG} of lager voor ${schalenZin(s.schalen)}.` });
  }

  // 7. Wat ze nodig hebben, uit de laatste week waarin het staat (van de laatste twee).
  for (const l of leden) {
    const n = teksten(l.evaluaties, "nodig")[0];
    const recent = l.evaluaties.slice(-2).map((e) => e.week);
    if (n && recent.includes(n.week)) uit.push({ toon: "info", wie: l.rol, week: n.week, titel: `${voornaam(l)} heeft nodig`, tekst: n.tekst });
  }

  // 8. Gemiste weken.
  for (const l of leden) {
    if (l.gemist.length) uit.push({ toon: "info", wie: l.rol, titel: `${voornaam(l)} miste ${l.gemist.length === 1 ? "een week" : `${l.gemist.length} weken`}`, tekst: `Niet ingevuld: ${l.gemist.map(weekKort).join(", ")}.` });
  }

  if (!uit.some((p) => p.toon !== "goed") && leden.some((l) => l.evaluaties.length)) {
    uit.push({ toon: "goed", titel: "Niets wat opvalt", tekst: "De cijfers van de directie geven deze weken geen reden om iets op tafel te leggen." });
  }
  return uit.sort((a, b) => VOLGORDE[a.toon] - VOLGORDE[b.toon]);
}

/* ---------- logboek ---------- */

export type LogWeek = { week: string; ad: Antwoorden | null; cd: Antwoorden | null };

const LOG_SLEUTELS = ["besluit", "teamsignaal", "deal", "markt", "knelpunt", "nodig", "volgende_week", "cijfers_toelichting"] as const;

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
  const e = (l?.evaluaties ?? []).find((x) => isKwartaalEinde(x.week) && (x.antwoorden.koers !== undefined || x.antwoorden.blijven !== undefined || x.antwoorden.risico));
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
