import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTable } from "./dbErrors";
import { firstName } from "./dashboard";
import { cel, optellen, plusWeken, urenIndex, type Medewerker, type Totaal, type UrenRij } from "./uren";
import {
  bespreekpunten, deelname, deelnemers, doelenVan, doelStanden, gemiddelden, isDirectieRol, isKwartaalEinde, maandOverzicht, meldingen, normaliseerAntwoorden,
  openWeken, plusKwartalen, signalen, teksten, telKeuzes, weekStand, wekenInKwartaal, wieVuldeIn, zwaarsteWeken,
  type Bespreekpunt, type Deelname, type Deelnemer, type DirectieRol, type Doel, type DoelStand, type Evaluatie, type Keuze, type Kwartaal, type MaandRij,
  type Melding, type Schaal, type SchaalSamenvatting, type Signaal, type Vragenset,
} from "./weekevaluatie";
import {
  directieFeiten, logboek, maandVergelijking, opTafel, prognoseSpiegel, prognoseWeken, nieuwPerWeek, weekdoelen, risicos, teamBeeld, terugblik, uitDeMarkt,
  type BeeldPunt, type Feit, type FeitActiepunt, type FeitContract, type FeitKlant, type FeitOfferte, type Lid, type LogWeek, type MaandVergelijking,
  type Tafelpunt, type PrognosePunt, type Weekdoel,
} from "./weekevaluatieDirectie";

/**
 * Het kwartaaloverzicht van de weekevaluaties (recht `omzet`): wat het scherm,
 * de export en het dashboard nodig hebben, in één keer opgehaald met de
 * ingelogde client (de policies van 0044 en 0045 bepalen wat er terugkomt).
 * De rekenregels staan in lib/weekevaluatie.ts; dit haalt alleen op en zet
 * per collega bij elkaar, als de agenda van zijn kwartaalmeeting.
 */

export type Collega = {
  d: Deelnemer;
  /** De vragen die hij nu krijgt: het team, of een van de directeuren (0077). */
  vragenset: Vragenset;
  /** De naam uit de medewerkers (0035) als de collega gekoppeld is, anders de voornaam uit het e-mailadres. */
  naam: string;
  medewerker: Medewerker | null;
  evaluaties: Evaluatie[];
  gem: Record<Schaal, SchaalSamenvatting>;
  gemVorig: Record<Schaal, SchaalSamenvatting>;
  deelname: Deelname;
  /** De declarabele uren van de verstreken weken van het kwartaal, als de collega gekoppeld is. */
  uren: Totaal | null;
  /** 1. De doelen van dit kwartaal met hun voortgang. */
  doelen: DoelStand[];
  /** De doelen die al voor volgend kwartaal klaarstaan. */
  doelenVolgend: Doel[];
  /** 2. De twee zwaarste weken, de signalen (twee zware weken achter elkaar) en de toelichting bij de cijfers. */
  zwaarste: { week: string; zwaarte: number }[];
  signalen: Signaal[];
  toelichtingen: { week: string; tekst: string }[];
  /** 3. Toewijding en groei per maand, met de toelichting. */
  maanden: { maanden: string[]; rijen: MaandRij[]; ingevuld: number };
  maandToelichtingen: { week: string; tekst: string }[];
  /** 4. Waar hij tegenaan liep, welke kennis hij miste en wat hij nodig heeft. */
  knelpunten: (Keuze & { aantal: number })[];
  kennis: (Keuze & { aantal: number })[];
  kennisTeksten: { week: string; tekst: string }[];
  nodig: { week: string; tekst: string }[];
  /** 5. Wat hij meldde of deelde. */
  meldingen: Melding[];
  /** 6. Wat hij zelf wil bespreken. */
  bespreken: Bespreekpunt[];
  /** 7. De terugblik uit de laatste week van het kwartaal, als die er is. */
  terugblik: Evaluatie | null;
};

export type KwartaalOverzicht = {
  kwartaal: Kwartaal;
  vorig: Kwartaal;
  volgend: Kwartaal;
  weken: string[];
  /** De weken die al begonnen zijn: alleen daarover zijn er cijfers. */
  verstreken: string[];
  deelnemers: Deelnemer[];
  /** Alle evaluaties van wie meedoet, de directie inbegrepen (voor de export). */
  evaluaties: Evaluatie[];
  evaluatiesVorig: Evaluatie[];
  /** Alleen het team, zonder de directie: waar de gemiddelden, de thema's en de teamgrafiek over gaan. */
  teamEvaluaties: Evaluatie[];
  collegas: Collega[];
  namen: Map<string, string>;
  /** Declarabele uren per `${user_id}|${week}`. */
  uren: Map<string, { declarabel: number; afwezig: number }>;
  doelen: Doel[];
  team: Record<Schaal, SchaalSamenvatting>;
  teamVorig: Record<Schaal, SchaalSamenvatting>;
  knelpunten: (Keuze & { aantal: number })[];
  kennis: (Keuze & { aantal: number })[];
  signalen: Signaal[];
  /** Wat iedereen meldde of deelde, nieuwste eerst. */
  meldingen: (Melding & { user_id: string })[];
  ingevuld: number;
  verwacht: number;
  gemist: number;
  open: number;
  /** Of de doelen er al zijn (migratie 0045). */
  doelenAan: boolean;
  /** Wie welke directierol heeft (0077); leeg vóór de migratie. */
  rollen: Map<string, DirectieRol>;
  /** Of de rollen er al zijn (migratie 0077). */
  rollenAan: boolean;
};

type Sb = SupabaseClient;

const norm = (x: Evaluatie): Evaluatie => ({ ...x, antwoorden: normaliseerAntwoorden(x.antwoorden) });

const naamVan = (d: Pick<Deelnemer, "email">, mw: Medewerker | null | undefined) => mw?.naam || firstName(d.email) || d.email;

/** De doelen van twee kwartalen; vóór 0045 een lege lijst en `aan: false`. */
async function haalDoelen(sb: Sb, kwartalen: Kwartaal[]): Promise<{ doelen: Doel[]; aan: boolean }> {
  const res = await Promise.all(kwartalen.map((k) => sb.from("weekevaluatie_doelen").select("*").eq("jaar", k.jaar).eq("kwartaal", k.kwartaal)));
  if (res.some((r) => r.error)) return { doelen: [], aan: !res.some((r) => isMissingTable(r.error)) };
  return { doelen: res.flatMap((r) => (r.data as Doel[] | null) || []), aan: true };
}

/** Wie welke directierol heeft; vóór 0077 niemand, en `aan: false`. */
export async function haalRollen(sb: Sb): Promise<{ rollen: Map<string, DirectieRol>; aan: boolean }> {
  const { data, error } = await sb.from("weekevaluatie_rollen").select("user_id, rol");
  if (error) return { rollen: new Map(), aan: !isMissingTable(error) };
  return {
    rollen: new Map(((data as { user_id: string; rol: string }[] | null) || []).filter((r) => isDirectieRol(r.rol)).map((r) => [r.user_id, r.rol as DirectieRol])),
    aan: true,
  };
}

/**
 * Wat het systeem van een week weet, voor het formulier van een directeur
 * (lib/weekevaluatieDirectie.ts, `directieFeiten`). Met de ingelogde client:
 * zonder het recht om offertes, contracten of klanten te lezen (bellijst) of
 * het CM-overleg (overleg) is er een fout, en dan tonen we niets in plaats van
 * nullen die niet kloppen.
 */
export async function haalFeiten(sb: Sb, set: Vragenset, week: string, vandaag: string): Promise<Feit[] | null> {
  if (set === "team") return null;
  const leeg = { data: [] as never[], error: null };
  const cd = set === "commercieel_directeur";
  const [o, c, k, a] = await Promise.all([
    cd ? sb.from("offertes").select("status, verstuurd_at, getekend_at, bekeken_at, geldig_tot").neq("status", "concept").limit(5000) : leeg,
    sb.from("contracten").select("status, soort, getekend_at").gte("getekend_at", `${plusWeken(week, -1)}T00:00:00Z`).limit(1000),
    // Werkgevers, zoals het bord en de klantenlijst tellen: een concern één keer (0066).
    cd ? leeg : sb.from("klanten").select("status").in("status", ["inrichten", "klant"]).is("hoofd_id", null).limit(5000),
    cd ? leeg : sb.from("cm_actiepunten").select("gedaan_at").is("gedaan_at", null).limit(5000),
  ]);
  if (o.error || c.error || k.error || a.error) return null;
  return directieFeiten(set, week, {
    offertes: (o.data as FeitOfferte[] | null) || [],
    contracten: (c.data as FeitContract[] | null) || [],
    klanten: (k.data as FeitKlant[] | null) || [],
    actiepunten: (a.data as FeitActiepunt[] | null) || [],
  }, vandaag);
}

/** Null als migratie 0044 nog niet gedraaid is. */
export async function haalKwartaal(sb: Sb, kwartaal: Kwartaal, vandaag: string): Promise<KwartaalOverzicht | null> {
  const vorig = plusKwartalen(kwartaal, -1);
  const volgend = plusKwartalen(kwartaal, 1);
  const weken = wekenInKwartaal(kwartaal);
  const wekenVorig = wekenInKwartaal(vorig);
  const [d, e, m, u, doelRes, rolRes] = await Promise.all([
    sb.rpc("weekevaluatie_deelnemers"),
    sb.from("weekevaluaties").select("*").gte("week", plusWeken(wekenVorig[0], -1)).lte("week", weken[weken.length - 1]).order("week").limit(5000),
    sb.from("medewerkers").select("*").not("user_id", "is", null),
    sb.from("uren").select("medewerker_id, week, declarabel, afwezig").gte("week", weken[0]).lte("week", weken[weken.length - 1]).limit(5000),
    haalDoelen(sb, [kwartaal, volgend]),
    haalRollen(sb),
  ]);
  if (isMissingTable(e.error) || d.error?.code === "PGRST202") return null;
  if (e.error) throw new Error(e.error.message);

  const alle = ((d.data as Deelnemer[] | null) || []).map((x) => ({ ...x, sinds: x.sinds ? String(x.sinds).slice(0, 10) : null }));
  const rijen = ((e.data as Evaluatie[] | null) || []).map(norm);
  // Of een super admin ooit meedeed staat niet per se in deze twee kwartalen.
  const superadmins = alle.filter((x) => x.rol === "superadmin").map((x) => x.user_id);
  const ooit = superadmins.length ? await sb.from("weekevaluaties").select("user_id").in("user_id", superadmins).limit(100) : { data: [] as { user_id: string }[] };
  const lijst = deelnemers(alle, [...rijen, ...(((ooit.data as { user_id: string }[] | null) || []))]);

  const medewerkers = ((m.data as Medewerker[] | null) || []).map((x) => ({ ...x, contracturen: Number(x.contracturen), uurtarief: x.uurtarief === null ? null : Number(x.uurtarief) }));
  const perAccount = new Map(medewerkers.filter((x) => x.user_id).map((x) => [x.user_id as string, x]));
  const index = urenIndex(((u.data as UrenRij[] | null) || []));
  const verstreken = weken.filter((w) => weekStand(w, vandaag) !== "toekomst");
  const inKwartaal = rijen.filter((x) => x.week >= weken[0] && x.week <= weken[weken.length - 1]);
  const inVorig = rijen.filter((x) => x.week >= wekenVorig[0] && x.week <= wekenVorig[wekenVorig.length - 1]);
  // De signalen van dit kwartaal; de week ervoor (uit het vorige kwartaal) telt mee als eerste van een paar.
  const alleSignalen = signalen(rijen).filter((s) => s.week >= weken[0]);
  const ids = new Set(lijst.map((x) => x.user_id));

  const namen = new Map<string, string>();
  const uren = new Map<string, { declarabel: number; afwezig: number }>();
  const collegas: Collega[] = lijst.map((d) => {
    const mw = perAccount.get(d.user_id) || null;
    const naam = naamVan(d, mw);
    namen.set(d.user_id, mw?.naam || d.email);
    const eigen = inKwartaal.filter((x) => x.user_id === d.user_id);
    const eigenVorig = inVorig.filter((x) => x.user_id === d.user_id);
    let totaal: Totaal | null = null;
    if (mw) {
      const cellen = verstreken.map((w) => {
        const rij = index.get(`${mw.id}|${w}`);
        if (rij) uren.set(`${d.user_id}|${w}`, { declarabel: rij.declarabel, afwezig: rij.afwezig });
        return cel(mw, rij);
      });
      totaal = optellen(cellen);
    }
    const eigenDoelen = doelRes.doelen.filter((x) => x.user_id === d.user_id);
    const vragenset: Vragenset = rolRes.rollen.get(d.user_id) ?? "team";
    return {
      d, vragenset, naam, medewerker: mw, evaluaties: eigen,
      gem: gemiddelden(eigen), gemVorig: gemiddelden(eigenVorig),
      deelname: deelname(d, weken, new Set(eigen.map((x) => x.week)), vandaag),
      uren: totaal,
      doelen: doelStanden(doelenVan(eigenDoelen, kwartaal), eigen),
      doelenVolgend: doelenVan(eigenDoelen, volgend),
      zwaarste: zwaarsteWeken(eigen),
      signalen: alleSignalen.filter((s) => s.user_id === d.user_id),
      toelichtingen: teksten(eigen, "cijfers_toelichting"),
      maanden: maandOverzicht(eigen, kwartaal, vragenset),
      maandToelichtingen: teksten(eigen, "maand_toelichting"),
      knelpunten: telKeuzes(eigen, "knelpunt_themas"),
      kennis: telKeuzes(eigen, "kennis_themas"),
      kennisTeksten: teksten(eigen, "kennis_mist"),
      nodig: teksten(eigen, "nodig"),
      meldingen: meldingen(eigen),
      bespreken: bespreekpunten(eigen),
      terugblik: eigen.find((x) => isKwartaalEinde(x.week) && (x.antwoorden.blijven !== undefined || x.antwoorden.kwartaal_anders || x.antwoorden.kwartaal_hoogtepunt)) || null,
    };
  });

  // Het team zonder de directie: de directie heeft een eigen pagina, en het beeld
  // van de algemeen directeur over het team moet naast het team zelf staan.
  const teamIds = new Set(lijst.filter((x) => !rolRes.rollen.has(x.user_id)).map((x) => x.user_id));
  const teamRijen = inKwartaal.filter((x) => teamIds.has(x.user_id));
  const teamVorigRijen = inVorig.filter((x) => teamIds.has(x.user_id));
  return {
    kwartaal, vorig, volgend, weken, verstreken, deelnemers: lijst,
    evaluaties: inKwartaal.filter((x) => ids.has(x.user_id)), evaluatiesVorig: inVorig.filter((x) => ids.has(x.user_id)),
    teamEvaluaties: teamRijen, collegas, namen, uren,
    doelen: doelRes.doelen.filter((x) => x.jaar === kwartaal.jaar && x.kwartaal === kwartaal.kwartaal),
    team: gemiddelden(teamRijen), teamVorig: gemiddelden(teamVorigRijen),
    knelpunten: telKeuzes(teamRijen, "knelpunt_themas"),
    kennis: telKeuzes(teamRijen, "kennis_themas"),
    signalen: alleSignalen.filter((s) => ids.has(s.user_id)),
    meldingen: collegas.flatMap((c) => c.meldingen.map((m) => ({ ...m, user_id: c.d.user_id }))).sort((a, b) => b.week.localeCompare(a.week)),
    ingevuld: collegas.reduce((s, c) => s + c.deelname.ingevuld.length, 0),
    verwacht: collegas.reduce((s, c) => s + c.deelname.verwacht, 0),
    gemist: collegas.reduce((s, c) => s + c.deelname.gemist.length, 0),
    open: collegas.reduce((s, c) => s + c.deelname.open.length, 0),
    doelenAan: doelRes.aan,
    rollen: rolRes.rollen,
    rollenAan: rolRes.aan,
  };
}

export type DirectieOverzicht = {
  o: KwartaalOverzicht;
  ad: Collega | null;
  cd: Collega | null;
  /** Wie een rol kan krijgen: iedereen die meedoet. */
  kandidaten: Collega[];
  beeld: BeeldPunt[];
  /** De schatting in nieuwe klanten naast wat kon en wat er tekende. */
  prognose: PrognosePunt[];
  /** Of de getekende contracten te lezen waren. */
  contractenAan: boolean;
  weekdoelen: { ad: Weekdoel[]; cd: Weekdoel[] };
  tafel: Tafelpunt[];
  log: LogWeek[];
  markt: ReturnType<typeof uitDeMarkt>;
  maanden: MaandVergelijking;
  terugblik: { ad: ReturnType<typeof terugblik>; cd: ReturnType<typeof terugblik> };
  risicos: (Keuze & { aantal: number })[];
};

/**
 * De directiepagina van het kwartaaloverzicht (recht `omzet`): de twee
 * directeuren naast elkaar, met de spiegels, wat er op tafel hoort, het
 * logboek, de markt, de maandstellingen en de terugblik. Bouwt op
 * haalKwartaal; null als 0044 nog niet gedraaid is.
 */
export async function haalDirectie(sb: Sb, kwartaal: Kwartaal, vandaag: string): Promise<DirectieOverzicht | null> {
  const o = await haalKwartaal(sb, kwartaal, vandaag);
  if (!o) return null;
  const weken = o.verstreken;
  // De vier weken na het kwartaal tellen mee voor de schattingen van de laatste weken.
  const metNa = weken.length ? [...weken, ...prognoseWeken(weken[weken.length - 1])] : [];
  const con = weken.length
    ? await sb.from("contracten").select("status, soort, getekend_at").eq("status", "getekend").gte("getekend_at", `${plusWeken(weken[0], -1)}T00:00:00Z`).limit(5000)
    : { data: [], error: null };
  const vind = (rol: DirectieRol) => o.collegas.find((c) => c.vragenset === rol) ?? null;
  const ad = vind("algemeen_directeur");
  const cd = vind("commercieel_directeur");
  const lid = (c: Collega | null): Lid | null =>
    c ? { user_id: c.d.user_id, naam: c.naam, rol: c.vragenset as DirectieRol, evaluaties: [...c.evaluaties].sort((a, b) => a.week.localeCompare(b.week)), gemist: c.deelname.gemist } : null;
  const a = lid(ad);
  const c = lid(cd);
  const beeld = teamBeeld(a, o.teamEvaluaties, weken);
  const prognose = prognoseSpiegel(a, c, nieuwPerWeek((con.data as FeitContract[] | null) || [], metNa), weken, vandaag);
  const ids = new Set([ad?.d.user_id, cd?.d.user_id].filter(Boolean));
  return {
    o, ad, cd, kandidaten: o.collegas, beeld, prognose, contractenAan: !con.error,
    weekdoelen: { ad: weekdoelen(a), cd: weekdoelen(c) },
    tafel: opTafel({ ad: a, cd: c, beeld, prognose: con.error ? prognose.map((p) => ({ ...p, compleet: false })) : prognose, signalen: o.signalen.filter((s) => ids.has(s.user_id)) }),
    log: logboek(a, c, weken),
    markt: uitDeMarkt(c),
    maanden: maandVergelijking(a, c, kwartaal),
    terugblik: { ad: terugblik(a), cd: terugblik(c) },
    risicos: risicos(a, c),
  };
}

export type DashboardSignaal = Signaal & { naam: string };

export type TeamPersoon = { user_id: string; naam: string; /** Wanneer hij de week voor het eerst opsloeg; null als hij nog niet invulde. */ op: string | null };
export type TeamWeek = { week: string; ingevuld: TeamPersoon[]; nogNiet: TeamPersoon[] };
export type TeamKort = {
  /** Twee zware weken achter elkaar, in de open weken. */
  signalen: DashboardSignaal[];
  /** Vorige week en deze week: wie invulde en wie nog niet. */
  weken: [TeamWeek, TeamWeek];
  /** Hoeveel collega's meedoen (de super admin pas na zijn eerste eigen invulling). */
  deelnemers: number;
};

/**
 * De weekevaluaties van het team in het kort, voor het dashboard van wie het
 * overzicht mag zien (recht `omzet`): per open week wie invulde en wie nog
 * niet, en de signalen. Null zonder recht of vóór 0044.
 */
export async function haalTeamKort(sb: Sb, vandaag: string): Promise<TeamKort | null> {
  const [vorige, deze] = openWeken(vandaag);
  const [e, d, m] = await Promise.all([
    sb.from("weekevaluaties").select("user_id, week, antwoorden, created_at").gte("week", plusWeken(vorige, -1)).lte("week", deze).limit(1000),
    sb.rpc("weekevaluatie_deelnemers"),
    sb.from("medewerkers").select("naam, user_id").not("user_id", "is", null),
  ]);
  if (e.error || d.error) return null;
  const rijen = ((e.data as Pick<Evaluatie, "user_id" | "week" | "antwoorden" | "created_at">[] | null) || []).map((x) => ({ ...x, antwoorden: normaliseerAntwoorden(x.antwoorden) }));
  const alle = ((d.data as Deelnemer[] | null) || []).map((x) => ({ ...x, sinds: x.sinds ? String(x.sinds).slice(0, 10) : null }));
  // Een super admin doet pas mee na zijn eerste eigen invulling, en die kan van lang geleden zijn.
  const twijfel = alle.filter((x) => x.rol === "superadmin" && !rijen.some((r) => r.user_id === x.user_id)).map((x) => x.user_id);
  const ooit = twijfel.length ? await sb.from("weekevaluaties").select("user_id").in("user_id", twijfel).limit(100) : { data: [] as { user_id: string }[] };
  const lijst = deelnemers(alle, [...rijen, ...((ooit.data as { user_id: string }[] | null) || [])]);
  const mw = new Map(((m.data as { naam: string; user_id: string }[] | null) || []).map((x) => [x.user_id, x]));
  const naam = (x: Deelnemer) => naamVan(x, mw.get(x.user_id) as Medewerker | undefined);
  const opNaam = (a: TeamPersoon, b: TeamPersoon) => a.naam.localeCompare(b.naam, "nl");
  const week = (w: string): TeamWeek => {
    const r = wieVuldeIn(lijst, rijen, w);
    return {
      week: w,
      ingevuld: r.ingevuld.map((x) => ({ user_id: x.user_id, naam: naam(x), op: x.op })),
      nogNiet: r.nogNiet.map((x) => ({ user_id: x.user_id, naam: naam(x), op: null })).sort(opNaam),
    };
  };
  const mensen = new Map(alle.map((x) => [x.user_id, x]));
  return {
    signalen: signalen(rijen)
      .filter((s) => s.week >= vorige && mensen.has(s.user_id))
      .map((s) => ({ ...s, naam: naam(mensen.get(s.user_id)!) })),
    weken: [week(vorige), week(deze)],
    deelnemers: lijst.length,
  };
}
