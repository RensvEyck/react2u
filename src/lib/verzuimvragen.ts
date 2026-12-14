/**
 * De vragen op verzuimvragen.nl (lib/losseSites.ts): alle veelgestelde vragen
 * uit de dertien gidsen op react2u.nl, op één plek en doorzoekbaar. De vraag en
 * het antwoord komen letterlijk uit src/content/<gids>.json (blok
 * `gidsVragen`), zodat een antwoord maar op één plek wordt bijgehouden; elke
 * vraag linkt naar de gids waar hij staat.
 *
 * De JSON-bestanden zijn de bron van de gidsen in de repository; de database
 * op productie is daar bij het uitrollen uit gevuld (docs/adr/0002). Wijkt een
 * antwoord in het beheer af, dan blijft hier de versie uit de repository staan
 * tot de JSON is bijgewerkt.
 */
import arbeidsdeskundigOnderzoek from "@/content/arbeidsdeskundig-onderzoek.json";
import arbodienst from "@/content/arbodienst.json";
import bedrijfsarts from "@/content/bedrijfsarts.json";
import casemanagerVerzuim from "@/content/casemanager-verzuim.json";
import eigenrisicodragerZiektewet from "@/content/eigenrisicodrager-ziektewet.json";
import loonsanctie from "@/content/loonsanctie.json";
import preventiemedewerker from "@/content/preventiemedewerker.json";
import reIntegratie from "@/content/re-integratie.json";
import rie from "@/content/rie.json";
import tweeJaarZiek from "@/content/twee-jaar-ziek.json";
import verzuimverzekering from "@/content/verzuimverzekering.json";
import wetVerbeteringPoortwachter from "@/content/wet-verbetering-poortwachter.json";
import ziekeWerknemer from "@/content/zieke-werknemer.json";
import { GIDSEN, gidsAnker, type OnderwerpSlug } from "./gidsen";
import { REACT2U } from "./losseSites";

type GidsJson = { blocks: { type: string; data?: { heading?: string; items?: { question?: string; answer?: string }[] } }[] };

const BRONNEN: Record<string, GidsJson> = {
  "arbeidsdeskundig-onderzoek": arbeidsdeskundigOnderzoek,
  arbodienst,
  bedrijfsarts,
  "casemanager-verzuim": casemanagerVerzuim,
  "eigenrisicodrager-ziektewet": eigenrisicodragerZiektewet,
  loonsanctie,
  preventiemedewerker,
  "re-integratie": reIntegratie,
  rie,
  "twee-jaar-ziek": tweeJaarZiek,
  verzuimverzekering,
  "wet-verbetering-poortwachter": wetVerbeteringPoortwachter,
  "zieke-werknemer": ziekeWerknemer,
} as Record<string, GidsJson>;

export const VRAAG_ONDERWERPEN: { slug: OnderwerpSlug; naam: string }[] = [
  { slug: "verzuim", naam: "Verzuim" },
  { slug: "re-integratie", naam: "Re-integratie" },
  { slug: "preventie", naam: "Preventie" },
  { slug: "wet-en-regels", naam: "Wet en regels" },
];

export type Verzuimvraag = {
  /** Uniek en stabiel: gids en volgnummer, voor de React-sleutel en een anker. */
  id: string;
  vraag: string;
  antwoord: string;
  onderwerp: OnderwerpSlug;
  gids: { slug: string; naam: string; href: string };
};

/** Alle vragen, in de volgorde van de gidsen en binnen een gids zoals ze daar staan. */
export function verzuimvragen(): Verzuimvraag[] {
  const lijst: Verzuimvraag[] = [];
  for (const g of GIDSEN) {
    const bron = BRONNEN[g.slug];
    if (!bron) continue;
    for (const blok of bron.blocks) {
      if (blok.type !== "gidsVragen") continue;
      const anker = blok.data?.heading ? `#${gidsAnker(blok.data.heading)}` : "";
      (blok.data?.items || []).forEach((it, i) => {
        const vraag = String(it.question || "").trim();
        const antwoord = String(it.answer || "").trim();
        if (!vraag || !antwoord) return;
        lijst.push({
          id: `${g.slug}-${i + 1}`,
          vraag,
          antwoord,
          onderwerp: g.onderwerp,
          gids: { slug: g.slug, naam: g.naam, href: `${REACT2U}/${g.slug}${anker}` },
        });
      });
    }
  }
  return lijst;
}

/** Zoekwoorden zonder hoofdletters en accenten, zodat "re-integratie" ook "reintegratie" vindt. */
export function normaliseer(tekst: string): string {
  return tekst
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9& ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Zoeken: elk woord moet ergens in de vraag, het antwoord of de gidsnaam
 * staan. Treffers in de vraag zelf komen eerst. Zonder zoekwoord: alles, in de
 * vaste volgorde.
 */
export function zoekVragen(lijst: Verzuimvraag[], zoek: string, onderwerp: OnderwerpSlug | null): Verzuimvraag[] {
  const woorden = normaliseer(zoek).split(" ").filter((w) => w.length > 1);
  const binnen = onderwerp ? lijst.filter((v) => v.onderwerp === onderwerp) : lijst;
  if (!woorden.length) return binnen;
  const gescoord = binnen
    .map((v) => {
      const kop = normaliseer(v.vraag).replace(/ /g, "");
      const kopWoorden = normaliseer(v.vraag);
      const alles = normaliseer(`${v.vraag} ${v.antwoord} ${v.gids.naam}`);
      const alleWoorden = alles.replace(/ /g, "");
      if (!woorden.every((w) => alles.includes(w) || alleWoorden.includes(w))) return null;
      const score = woorden.reduce((s, w) => s + (kopWoorden.includes(w) || kop.includes(w) ? 2 : 1), 0);
      return { v, score };
    })
    .filter((x): x is { v: Verzuimvraag; score: number } => x !== null);
  return gescoord.sort((a, b) => b.score - a.score).map((x) => x.v);
}
