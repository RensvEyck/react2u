/**
 * De arbodienst-vergelijker op arbodienstvergelijken.nl (lib/losseSites.ts).
 *
 * Twee delen: negen vragen die een werkgever aan elke arbodienst stelt (ja,
 * nee of weet ik niet, ingevuld door de werkgever zelf), en de prijsonderdelen
 * die een offerte uit elkaar trekken, omgerekend naar een jaar bij het gebruik
 * dat de werkgever opgeeft. Over andere arbodiensten zeggen we niets: die
 * kolommen vult de bezoeker. De kolom React2u gebruikt onze eigen antwoorden
 * en de tarieven uit de prijslijst (src/content/tarieven.json, Verrichtingen-
 * basis). Er wordt geen prijs afgeleid: alleen bedragen die op de prijslijst
 * staan, maal de aantallen die de bezoeker invult.
 */
import tarieven from "@/content/tarieven.json";

export type Antwoord = "ja" | "nee" | "onbekend";

export type VergelijkVraag = {
  id: string;
  vraag: string;
  /** Waarom de vraag telt, in één zin. */
  waarom: string;
  /** Het antwoord van React2u, alleen wat elders op react2u.nl al staat. */
  react2u: string;
};

export const VERGELIJK_VRAGEN: VergelijkVraag[] = [
  { id: "cert", vraag: "Is de arbodienst gecertificeerd?", waarom: "Zonder certificaat mag hij de wettelijke taken niet zelfstandig uitvoeren.", react2u: "SBCA-gecertificeerd, met ISO 9001" },
  { id: "aanspreekpunt", vraag: "Heb ik één vast aanspreekpunt?", waarom: "Een wisselend team betekent elke keer opnieuw uitleggen.", react2u: "Eén vaste casemanager die je bedrijf kent" },
  { id: "contact", vraag: "Is er binnen een werkdag contact na een ziekmelding?", waarom: "De eerste dagen bepalen vaak hoe lang het verzuim duurt.", react2u: "Reactie binnen één werkdag" },
  { id: "bedrijfsarts", vraag: "Kan een medewerker binnen een week bij de bedrijfsarts?", waarom: "Een wachttijd van weken kost de probleemanalyse van week 6.", react2u: "Spreekuur binnen een paar dagen" },
  { id: "kosten", vraag: "Staan de kosten per onderdeel op papier?", waarom: "Een laag abonnement met hoge uurtarieven is niet goedkoop.", react2u: "Openbare prijslijst, per onderdeel" },
  { id: "nietin", vraag: "Is duidelijk wat er niet in het abonnement zit?", waarom: "De bedrijfsarts, het tweede spoor en onderzoeken zijn vaak apart.", react2u: "Losse tarieven staan op de prijslijst" },
  { id: "dossier", vraag: "Zie ik de stand van elk dossier online?", waarom: "Zonder overzicht mis je termijnen.", react2u: "Online dossier met de termijnen en documenten" },
  { id: "preventie", vraag: "Helpen ze ook met preventie?", waarom: "Verzuim voorkomen is goedkoper dan begeleiden.", react2u: "RI&E, PMO en trainingen" },
  { id: "overdracht", vraag: "Nemen ze lopende dossiers over zonder gat?", waarom: "Een overstap mag geen termijn kosten.", react2u: "Ja, de casemanager neemt ze over" },
];

export type PrijsSoort = "abo" | "cm" | "ba" | "pa";

export type Prijsregel = {
  id: PrijsSoort;
  naam: string;
  eenheid: string;
  /** Het aantal waarmee het bedrag wordt vermenigvuldigd, als label voor de invoer. */
  aantal: keyof Gebruik;
};

export const PRIJSREGELS: Prijsregel[] = [
  { id: "abo", naam: "Abonnement", eenheid: "per werknemer per jaar", aantal: "werknemers" },
  { id: "cm", naam: "Casemanager", eenheid: "per uur", aantal: "cm" },
  { id: "ba", naam: "Bedrijfsarts", eenheid: "per uur", aantal: "ba" },
  { id: "pa", naam: "Probleemanalyse", eenheid: "per stuk", aantal: "pa" },
];

/** Wat de werkgever in een jaar gebruikt: medewerkers, uren en analyses. */
export type Gebruik = { werknemers: number; cm: number; ba: number; pa: number };

export const GEBRUIK_LABEL: Record<keyof Gebruik, string> = {
  werknemers: "Medewerkers",
  cm: "Uren casemanager per jaar",
  ba: "Uren bedrijfsarts per jaar",
  pa: "Probleemanalyses per jaar",
};

/** Een voorbeeld om mee te beginnen; de bezoeker past het aan. */
export const VOORBEELD_GEBRUIK: Gebruik = { werknemers: 25, cm: 10, ba: 6, pa: 2 };

/**
 * Een bedrag uit tekst: "€38,50", "€ 1.234,50", "240", "38.50". Met een
 * komma is de punt een duizendtal; zonder komma is een punt met precies drie
 * cijfers erna ook een duizendtal ("1.250"), anders een decimaalteken.
 */
export function bedrag(tekst: string | null | undefined): number | null {
  if (tekst === null || tekst === undefined) return null;
  const m = String(tekst).replace(/\s/g, "").match(/\d[\d.,]*/);
  if (!m) return null;
  let s = m[0].replace(/[.,]$/, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

type Abonnement = { naam?: string; prijs?: string; voorbeeld?: { regels?: { naam?: string; prijs?: string }[] } };

/**
 * De tarieven van React2u uit de prijslijst (Verrichtingenbasis): het
 * abonnement en de uurtarieven uit "Wat je dan per verrichting betaalt".
 * null als de prijslijst ze niet (meer) noemt; de test bewaakt dat ze er zijn.
 */
export function react2uTarieven(): Record<PrijsSoort, number | null> {
  const blokken = (tarieven as { blocks: { type: string; data?: { abonnementen?: Abonnement[] } }[] }).blocks;
  const abo = blokken.flatMap((b) => b.data?.abonnementen || []).find((a) => a.naam === "Verrichtingenbasis");
  const regel = (naam: string) => bedrag(abo?.voorbeeld?.regels?.find((r) => r.naam === naam)?.prijs);
  return { abo: bedrag(abo?.prijs), cm: regel("Casemanager"), ba: regel("Bedrijfsarts"), pa: regel("Probleemanalyse") };
}

/**
 * Wat een jaar kost: elk tarief maal zijn aantal. `ontbreekt` zijn de
 * onderdelen zonder tarief; die tellen niet mee. null als er nog geen enkel
 * tarief is ingevuld.
 */
export function jaarkosten(t: Partial<Record<PrijsSoort, number | null>>, g: Gebruik): { totaal: number; ontbreekt: PrijsSoort[] } | null {
  const ingevuld = PRIJSREGELS.filter((p) => typeof t[p.id] === "number");
  if (!ingevuld.length) return null;
  const totaal = ingevuld.reduce((som, p) => som + (t[p.id] as number) * Math.max(0, g[p.aantal] || 0), 0);
  return { totaal: Math.round(totaal * 100) / 100, ontbreekt: PRIJSREGELS.filter((p) => typeof t[p.id] !== "number").map((p) => p.id) };
}

export function telAntwoorden(a: Partial<Record<string, Antwoord>>): { ja: number; nee: number; open: number } {
  let ja = 0, nee = 0, open = 0;
  for (const v of VERGELIJK_VRAGEN) {
    const x = a[v.id] || "onbekend";
    if (x === "ja") ja++;
    else if (x === "nee") nee++;
    else open++;
  }
  return { ja, nee, open };
}

/** Wat je mist bij een arbodienst: de vragen met nee, en die nog open staan. */
export function gemist(a: Partial<Record<string, Antwoord>>): { nee: VergelijkVraag[]; open: VergelijkVraag[] } {
  return {
    nee: VERGELIJK_VRAGEN.filter((v) => a[v.id] === "nee"),
    open: VERGELIJK_VRAGEN.filter((v) => !a[v.id] || a[v.id] === "onbekend"),
  };
}

export function euro(n: number, centen = false): string {
  return `€ ${n.toLocaleString("nl-NL", { minimumFractionDigits: centen ? 2 : 0, maximumFractionDigits: centen ? 2 : 0 })}`;
}
