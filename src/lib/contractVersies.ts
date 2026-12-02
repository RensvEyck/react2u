/**
 * Een aangepaste contracttekst aankondigen (migratie 0064), op grond van het
 * wijzigingsbeding in het basiscontract (8.4 sinds de versie van december
 * 2026): React2u mailt de klant de nieuwe tekst met een toelichting en de datum
 * waarop hij ingaat, ten minste 30 dagen later tenzij de wet eerder eist, en
 * vanaf die datum geldt de tekst zonder nieuwe handtekening. De getekende versie
 * (`getekend_inhoud`, de hash) blijft wat hij is: de aankondigingen staan er
 * los naast in `contract_versies`, en wat nu geldt rekent deze module uit.
 *
 * Puur, zonder database: dezelfde helpers in het beheer, op de klantpagina, in
 * de pdf en in de mail. Het mailen en opslaan staat in app/admin/contractActions.ts.
 */
import { CONTRACT_TOELICHTING, contractStructuur, heeftWijzigingsbeding, standaardTekst, standaardVersie, versieVan, wijzigingsbeding } from "./contractTekst";
import { plusDagen, soortVan, type Contract, type GetekendContract } from "./contracten";
import { datumLang, datumOver } from "./offertes";

/** Een rij uit `contract_versies`, zoals het beheer hem leest. */
export type ContractVersie = {
  id: string;
  contract_id: string;
  tekst: string;
  tekst_versie: string;
  /** sha-256 van de tekst, zoals getekend_hash. */
  hash: string;
  /** jjjj-mm-dd: vanaf die dag geldt de tekst. */
  vanaf: string;
  toelichting: string | null;
  /** De wet- of regelgeving schreef een ingangsdatum binnen 30 dagen voor. */
  wettelijk: boolean;
  aangekondigd_at: string;
  aangekondigd_door: string | null;
  /** Het e-mailadres waar de aankondiging heen ging. */
  aan: string | null;
  ingetrokken_at: string | null;
  ingetrokken_door: string | null;
};

/** Wat `contract_versies_bekijken` (0064) de klant geeft: alleen lopende aankondigingen, zonder wie en waarheen. */
export type ContractVersiePubliek = Pick<ContractVersie, "id" | "tekst" | "tekst_versie" | "hash" | "vanaf" | "toelichting" | "aangekondigd_at">;

/** De termijn uit het beding: de ingangsdatum ligt ten minste zoveel dagen na de aankondiging. */
export const VERSIE_TERMIJN = 30;

/** Binnen zoveel dagen na de mail kan de klant bezwaar maken tegen een aanpassing die niet uit de wet volgt. */
export const BEZWAAR_TERMIJN = 30;

type Lopend = { vanaf: string; aangekondigd_at: string; ingetrokken_at?: string | null };

/** De aankondigingen die nog meetellen (niet ingetrokken), op volgorde van ingangsdatum. */
export function actieveVersies<T extends Lopend>(versies: T[] | null | undefined): T[] {
  return (versies || [])
    .filter((v) => !v.ingetrokken_at)
    .sort((a, b) => a.vanaf.localeCompare(b.vanaf) || a.aangekondigd_at.localeCompare(b.aangekondigd_at));
}

/** De aangekondigde tekst die nu geldt: de laatste waarvan de ingangsdatum voorbij is, of null. */
export function geldendeVersie<T extends Lopend>(versies: T[] | null | undefined, vandaag = datumOver(0)): T | null {
  const geweest = actieveVersies(versies).filter((v) => v.vanaf <= vandaag);
  return geweest[geweest.length - 1] ?? null;
}

/** De aangekondigde teksten die nog moeten ingaan, de eerste voorop. */
export function komendeVersies<T extends Lopend>(versies: T[] | null | undefined, vandaag = datumOver(0)): T[] {
  return actieveVersies(versies).filter((v) => v.vanaf > vandaag);
}

export type VersieStand = "komt" | "geldt" | "vervangen" | "ingetrokken";

/** Waar één aankondiging staat: komt nog, geldt nu, is door een latere vervangen, of is ingetrokken. */
export function versieStand(v: Lopend, alle: Lopend[], vandaag = datumOver(0)): VersieStand {
  if (v.ingetrokken_at) return "ingetrokken";
  if (v.vanaf > vandaag) return "komt";
  const geldt = geldendeVersie(alle, vandaag);
  return geldt && (geldt.vanaf !== v.vanaf || geldt.aangekondigd_at !== v.aangekondigd_at) ? "vervangen" : "geldt";
}

export const VERSIE_STAND: Record<VersieStand, { label: string; kleur: string; achter: string }> = {
  komt: { label: "Gaat in", kleur: "#312e82", achter: "#eef0ff" },
  geldt: { label: "Geldt nu", kleur: "#0a7a4b", achter: "#e3f6ed" },
  vervangen: { label: "Vervangen", kleur: "#6b6a85", achter: "rgba(13,13,40,0.05)" },
  ingetrokken: { label: "Ingetrokken", kleur: "#6b6a85", achter: "rgba(13,13,40,0.05)" },
};

/**
 * De tekst die vandaag geldt voor een getekend contract: de laatste
 * aangekondigde versie die is ingegaan, anders de getekende tekst. `vanaf` is
 * leeg als het de getekende tekst is.
 */
export function geldendeTekst<T extends Lopend & { tekst: string; tekst_versie: string }>(
  inhoud: Pick<GetekendContract, "tekst" | "tekst_versie">,
  versies: T[] | null | undefined,
  vandaag = datumOver(0),
): { tekst: string; tekst_versie: string | null; vanaf: string | null } {
  const v = geldendeVersie(versies, vandaag);
  return v ? { tekst: v.tekst, tekst_versie: v.tekst_versie, vanaf: v.vanaf } : { tekst: inhoud.tekst, tekst_versie: inhoud.tekst_versie, vanaf: null };
}

/* ---------- wat kan worden aangekondigd ---------- */

export type Aankondigbaar = "ja" | "niet-getekend" | "reseller" | "aangepast" | "actueel" | "al-aangekondigd" | "geen-beding";

/**
 * Of de huidige standaardtekst bij dit contract kan worden aangekondigd, en
 * anders waarom niet. De laatste aankondiging telt als de tekst van het
 * contract, ook als hij nog niet is ingegaan: die hoeft niet nog eens.
 */
export function aankondigbaar(
  c: Pick<Contract, "status" | "soort" | "getekend_inhoud">,
  versies: (Lopend & { tekst_versie: string; tekst?: string })[] | null | undefined,
): Aankondigbaar {
  if (c.status !== "getekend" || !c.getekend_inhoud) return "niet-getekend";
  if (soortVan(c) === "reseller") return "reseller";
  const laatste = actieveVersies(versies).at(-1) ?? null;
  // Een aankondiging met precies de huidige standaardtekst telt als de huidige versie, wat het etiket ook zegt.
  if (laatste && (laatste.tekst_versie === standaardVersie() || laatste.tekst === standaardTekst())) return "al-aangekondigd";
  const huidige = laatste ? laatste.tekst_versie : versieVan(c.getekend_inhoud.tekst);
  if (huidige === null) return "aangepast";
  if (huidige === standaardVersie()) return "actueel";
  if (!heeftWijzigingsbeding(c.getekend_inhoud.tekst)) return "geen-beding";
  return "ja";
}

/** Waarom een contract (niet) in de lijst staat, voor het beheer. */
export const AANKONDIGBAAR_UITLEG: Record<Aankondigbaar, string> = {
  ja: "De getekende tekst heeft het wijzigingsbeding: de nieuwe tekst kan per mail worden aangekondigd en geldt vanaf de ingangsdatum zonder nieuwe handtekening.",
  "niet-getekend": "Nog niet getekend: werk de tekst bij in het formulier van het contract; de klant tekent dan meteen de nieuwe versie.",
  reseller: "Een resellerovereenkomst heeft geen wijzigingsbeding.",
  aangepast: "Dit contract heeft een aangepaste tekst. Bespreek een nieuwe versie met de klant en leg hem apart vast.",
  actueel: "Dit contract heeft al de huidige tekst.",
  "al-aangekondigd": "De huidige tekst is al aangekondigd bij dit contract.",
  "geen-beding":
    "De getekende tekst heeft geen wijzigingsbeding (de versie van november 2026). Een nieuwe tekst geldt hier pas als de klant ermee instemt, of na aanzegging bij de verlenging; stuur hem dan een nieuw contract ter ondertekening.",
};

/** Het e-mailadres voor de aankondiging: het bevestigde adres van wie tekende, anders dat van het contract. */
export function versieOntvanger(c: Pick<Contract, "email" | "getekend_email">): string | null {
  return c.getekend_email?.trim().toLowerCase() || c.email?.trim().toLowerCase() || null;
}

/* ---------- de ingangsdatum ---------- */

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** De gewone ingangsdatum: 30 dagen na vandaag. */
export function standaardVanaf(vandaag = datumOver(0)): string {
  return plusDagen(vandaag, VERSIE_TERMIJN);
}

/** Wat er niet klopt aan een ingangsdatum, of null. Eerder dan 30 dagen alleen als de wet dat voorschrijft (`wettelijk`). */
export function controleerVanaf(vanaf: string, wettelijk: boolean, vandaag = datumOver(0)): string | null {
  if (!DATUM.test(vanaf)) return "Vul een ingangsdatum in.";
  if (vanaf <= vandaag) return "De ingangsdatum moet na vandaag liggen.";
  if (!wettelijk && vanaf < standaardVanaf(vandaag)) {
    return `De ingangsdatum ligt ten minste ${VERSIE_TERMIJN} dagen na vandaag: op zijn vroegst ${datumLang(standaardVanaf(vandaag))}. Eerder kan alleen als de wet- of regelgeving dat voorschrijft; vink dat dan aan.`;
  }
  return null;
}

/* ---------- wat er verandert ---------- */

export type Wijzigingen = { gewijzigd: string[]; nieuw: string[]; verwijderd: string[] };

const schoon = (t: string) => t.replace(/\s+/g, " ").trim();

/** De onderdelen van een tekst op naam: "overweging B", "artikel 3" (de titel), "3.1". */
function onderdelen(tekst: string): Map<string, string> {
  const s = contractStructuur(tekst);
  const uit = new Map<string, string>();
  for (const o of s.overwegingen) if (o.letter) uit.set(`overweging ${o.letter}`, schoon(o.alineas.join(" ")));
  for (const a of s.artikelen) {
    uit.set(`artikel ${a.nr}`, schoon(a.titel));
    for (const b of a.bepalingen) if (b.nr) uit.set(b.nr, schoon(b.alineas.join(" ")));
  }
  return uit;
}

/** Welke onderdelen anders zijn in de nieuwe tekst, welke erbij kwamen en welke verdwenen, in de volgorde van de tekst. */
export function wijzigingen(oud: string, nieuw: string): Wijzigingen {
  const was = onderdelen(oud);
  const is = onderdelen(nieuw);
  const uit: Wijzigingen = { gewijzigd: [], nieuw: [], verwijderd: [] };
  for (const [k, v] of is) {
    if (!was.has(k)) uit.nieuw.push(k);
    else if (was.get(k) !== v) uit.gewijzigd.push(k);
  }
  for (const k of was.keys()) if (!is.has(k)) uit.verwijderd.push(k);
  return uit;
}

/** "a, b en c" */
export function opsomming(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} en ${items[items.length - 1]}`;
}

/** "de titel van artikel 8" voor een artikelkop, de rest zoals hij heet. */
const noem = (k: string) => (k.startsWith("artikel ") ? `de titel van ${k}` : k);

/** Eén zin over de wijzigingen: "Gewijzigd: overweging B en 4.3. Nieuw: 8.4." Leeg als er niets verschilt. */
export function wijzigingenZin(w: Wijzigingen): string {
  const delen = [
    w.gewijzigd.length ? `Gewijzigd: ${opsomming(w.gewijzigd.map(noem))}.` : "",
    w.nieuw.length ? `Nieuw: ${opsomming(w.nieuw.map(noem))}.` : "",
    w.verwijderd.length ? `Vervallen: ${opsomming(w.verwijderd.map(noem))}.` : "",
  ];
  return delen.filter(Boolean).join(" ");
}

/**
 * Het begin van de toelichting in de mail: wat er per versie veranderde
 * (CONTRACT_TOELICHTING), anders een algemene zin met de gewijzigde onderdelen.
 * De collega past hem aan voor het versturen.
 */
export function standaardToelichting(nieuweVersie: string, w: Wijzigingen): string {
  const vast = CONTRACT_TOELICHTING[nieuweVersie];
  if (vast) return vast;
  const zin = wijzigingenZin(w);
  return [
    `De tekst van het basiscontract is aangepast aan gewijzigde wet- en regelgeving en aan de eisen van de certificatieregeling arbodiensten${zin ? `. ${zin}` : "."}`,
    "De looptijd, de tarieven en de opzegtermijn veranderen niet.",
  ].join(" ");
}

/** "artikel 8.4" van de getekende tekst: waar het beding staat, voor in de mail en op de pagina. */
export function bedingArtikel(getekendeTekst: string): string {
  return `artikel ${wijzigingsbeding(getekendeTekst) ?? "8.4"}`;
}

/** Bestandsnaam van de pdf met de aangepaste tekst: "Basiscontract C2026-0001 Bakkerij Jansen (tekst maart 2027).pdf". */
export function versiePdfNaam(c: { nummer: string; bedrijf: string }, versie: string): string {
  const bedrijf = c.bedrijf.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `Basiscontract ${c.nummer} ${bedrijf} (tekst ${versie}).pdf`;
}
