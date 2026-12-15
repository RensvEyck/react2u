/**
 * Interesse: welke sleutelpagina's een lead bekeek. Rens, 14 dec 2026, over
 * het bezoek per klant: "of leads die het contactformulier hebben bekeken ook
 * de prijzen of de overstappenpagina hebben bekeken". Drie sleutelpagina's
 * dus: het contactformulier, de prijzen en overstappen. Puur: het bord, de
 * bellijst, de stamkaart, het Postvak IN, Bezoek → Klanten en de salesmail
 * tonen hetzelfde oordeel over dezelfde weergaven.
 *
 * Overstappen is geen eigen pagina maar het blok "Zo start je" op /werkgevers
 * (Rens, 15 dec: "https://react2u.nl/werkgevers#starten — dit is de overstap
 * pagina"; dezelfde tekst staat op /diensten). Dat blok meet de site apart
 * (lib/secties.ts, sectie_weergaven): het telt als weergave met het pad
 * "/werkgevers#starten" zodra het echt in beeld was, niet bij elk bezoek aan
 * /werkgevers.
 */

import { companyKey } from "./companies";
import { bedrijfSleutel } from "./klanten";

export type InteresseKey = "contact" | "prijzen" | "overstappen";

export type Sleutelpagina = {
  key: InteresseKey;
  /** Als kop of chip: "Prijzen". */
  label: string;
  /** In een zin: "bekeek de prijzen". */
  inZin: string;
  test: RegExp;
  /** Welke pagina's meetellen, voor de uitleg in het beheer. */
  paden: string;
};

export const SLEUTELPAGINAS: Sleutelpagina[] = [
  { key: "contact", label: "Contactformulier", inZin: "het contactformulier", test: /^(\/en)?\/(contact|kennismaken)(\/|$)/, paden: "/contact en /kennismaken" },
  { key: "prijzen", label: "Prijzen", inZin: "de prijzen", test: /^(\/en)?\/(verzuimabonnementen|tarieven|prijzen|prijslijst)(\/|$)/, paden: "/verzuimabonnementen" },
  { key: "overstappen", label: "Overstappen", inZin: "overstappen", test: /^(\/en)?\/(werkgevers|diensten)#starten$/, paden: "het blok Zo start je op /werkgevers#starten (ook op /diensten), als het echt in beeld was" },
];

export const SLEUTEL_VOLGORDE: InteresseKey[] = SLEUTELPAGINAS.map((s) => s.key);

/**
 * Eén paginaweergave, genoeg voor dit oordeel. Een gemeten sectie doet mee
 * met het pad plus anker ("/werkgevers#starten"). De daghash staat erbij waar
 * hij bekend is: daarmee zijn de secties van hetzelfde bezoek op te halen.
 */
export type Weergave = { path: string; created_at: string; visitor_hash?: string | null };

export type InteresseSignaal = {
  key: InteresseKey;
  label: string;
  inZin: string;
  /** Hoe vaak bekeken. */
  aantal: number;
  eerste: string;
  laatste: string;
  /** De pagina's die meetelden, uniek, in volgorde van eerste weergave. */
  paden: string[];
};

/** Bij welke sleutelpagina hoort dit pad; null als het geen sleutelpagina is. */
export function sleutelVan(path: string): InteresseKey | null {
  return SLEUTELPAGINAS.find((s) => s.test.test(path))?.key ?? null;
}

/** De signalen uit een rij weergaven, in de vaste volgorde contact, prijzen, overstappen; alleen wat bekeken is. */
export function interesse(views: Weergave[]): InteresseSignaal[] {
  const per = new Map<InteresseKey, InteresseSignaal>();
  for (const v of [...views].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const key = sleutelVan(v.path);
    if (!key) continue;
    const s = per.get(key);
    if (s) {
      s.aantal++;
      s.laatste = v.created_at;
      if (!s.paden.includes(v.path)) s.paden.push(v.path);
    } else {
      const sp = SLEUTELPAGINAS.find((x) => x.key === key)!;
      per.set(key, { key, label: sp.label, inZin: sp.inZin, aantal: 1, eerste: v.created_at, laatste: v.created_at, paden: [v.path] });
    }
  }
  return SLEUTEL_VOLGORDE.map((k) => per.get(k)).filter((s): s is InteresseSignaal => Boolean(s));
}

/** Een opsomming in gewoon Nederlands: "het contactformulier, de prijzen en overstappen". */
export function opsomming(delen: string[]): string {
  if (delen.length <= 1) return delen[0] || "";
  return `${delen.slice(0, -1).join(", ")} en ${delen[delen.length - 1]}`;
}

/** "Bekeek het contactformulier, de prijzen en overstappen"; null zonder signalen. */
export function interesseZin(signalen: InteresseSignaal[], werkwoord = "Bekeek"): string | null {
  if (!signalen.length) return null;
  return `${werkwoord} ${opsomming(signalen.map((s) => s.inZin))}`;
}

/**
 * Voor de salesmail en het Postvak IN, bij iemand die het formulier al
 * verstuurde: het contactformulier zelf is dan geen nieuws. "Bekeek ook de
 * prijzen en overstappen"; null als er naast het formulier niets was.
 */
export function interesseNaastFormulier(signalen: InteresseSignaal[]): string | null {
  const rest = signalen.filter((s) => s.key !== "contact");
  return rest.length ? `Bekeek ook ${opsomming(rest.map((s) => s.inZin))}` : null;
}

/* ---------- het bedrijfsnetwerk per kaart ---------- */

type NetwerkView = { path: string; created_at: string; visitor_hash: string; company: string | null; company_domain?: string | null };

/**
 * De weergaven vanaf een bedrijfsnetwerk, per bedrijf (de sleutel van
 * `summarize` in lib/companies.ts), met de daghash erbij: zo komen ook de
 * gemeten secties van die bezoeken mee.
 */
export function netwerkPerBedrijf(views: NetwerkView[]): Map<string, Weergave[]> {
  const uit = new Map<string, Weergave[]>();
  for (const v of views) {
    if (!v.company && !v.company_domain) continue;
    const key = companyKey(v.company, v.company_domain ?? null);
    let ws = uit.get(key);
    if (!ws) uit.set(key, (ws = []));
    ws.push({ path: v.path, created_at: v.created_at, visitor_hash: v.visitor_hash });
  }
  return uit;
}

/**
 * De paginaweergaven vanaf het bedrijfsnetwerk per kaart (bedrijfsherkenning,
 * lib/companies.ts), op dezelfde sleutel als bezoekPerKlant in lib/klanten.ts.
 * Zo tellen ze mee in de interesse van een kaart die (nog) geen formulier
 * verstuurde of link opende. `bedrijven` zijn de herkende bedrijven (zonder de
 * genegeerde), `perBedrijf` hun weergaven uit {@link netwerkPerBedrijf}.
 */
export function netwerkWeergaven<T extends { id: string; bedrijf: string; sleutel: string | null }>(
  klanten: T[],
  bedrijven: { key: string; name: string }[],
  perBedrijf: Map<string, Weergave[]>,
): Map<string, Weergave[]> {
  const perSleutel = new Map<string, string>();
  for (const b of bedrijven) {
    const s = bedrijfSleutel(b.name);
    if (s && !perSleutel.has(s)) perSleutel.set(s, b.key);
  }
  const uit = new Map<string, Weergave[]>();
  for (const k of klanten) {
    const key = perSleutel.get(k.sleutel || bedrijfSleutel(k.bedrijf));
    const ws = key ? perBedrijf.get(key) : null;
    if (ws?.length) uit.set(k.id, ws);
  }
  return uit;
}

/* ---------- de trechter over alle bezoekers ---------- */

export type InteresseGroep = {
  /** Dagbezoekers in deze groep. */
  totaal: number;
  prijzen: number;
  overstappen: number;
  /** Prijzen én overstappen. */
  beide: number;
  /** Geen van beide. */
  geen: number;
};

export type Trechter = {
  /** Wie een formulier verstuurde (de hash staat op een aanvraag) en van wie we weergaven hebben. */
  aanvragers: InteresseGroep;
  /** Wie het contactformulier bekeek maar niets verstuurde. */
  kijkers: InteresseGroep;
  /** Dagbezoekers die het contactformulier bekeken, verstuurd of niet. */
  contactBekeken: number;
};

const legeGroep = (): InteresseGroep => ({ totaal: 0, prijzen: 0, overstappen: 0, beide: 0, geen: 0 });

function telMee(g: InteresseGroep, keys: Set<InteresseKey>) {
  g.totaal++;
  const p = keys.has("prijzen");
  const o = keys.has("overstappen");
  if (p) g.prijzen++;
  if (o) g.overstappen++;
  if (p && o) g.beide++;
  if (!p && !o) g.geen++;
}

/**
 * Over alle bezoekers, anoniem, per daghash: wie het contactformulier bekeek
 * of een aanvraag verstuurde, bekeek die ook de prijzen of overstappen?
 * `aanvragen` zijn de hashes op de verstuurde formulieren (contact_messages,
 * conversions van het soort formulier).
 */
export function trechter(views: (Weergave & { visitor_hash: string | null })[], aanvragen: Iterable<string>): Trechter {
  const verstuurd = new Set([...aanvragen].filter(Boolean));
  const perHash = new Map<string, Set<InteresseKey>>();
  for (const v of views) {
    if (!v.visitor_hash) continue;
    const key = sleutelVan(v.path);
    let set = perHash.get(v.visitor_hash);
    if (!set) perHash.set(v.visitor_hash, (set = new Set()));
    if (key) set.add(key);
  }
  const uit: Trechter = { aanvragers: legeGroep(), kijkers: legeGroep(), contactBekeken: 0 };
  for (const [hash, keys] of perHash) {
    if (keys.has("contact")) uit.contactBekeken++;
    if (verstuurd.has(hash)) telMee(uit.aanvragers, keys);
    else if (keys.has("contact")) telMee(uit.kijkers, keys);
  }
  return uit;
}

/** Procenten, afgerond; 0 bij een lege groep. */
export function aandeel(n: number, totaal: number): number {
  return totaal ? Math.round((n / totaal) * 100) : 0;
}
