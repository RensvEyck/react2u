import { describe, expect, it } from "vitest";
import {
  besteBelmoment, dagEnUur, duurTekst, heatStap, heatmapRijen, herkenning, kerncijfers, laterTekst, paginaNaam, routeStatistiek, routes, sectieVan,
  sessiesVan, uurdagRaster, type Bericht, type BezoekView, type Bezoeker, type OfferteGebeurtenisKort, type OfferteKort,
} from "./klantBezoek";

const view = (id: string, created_at: string, path: string, visitor_hash = "h1", referrer_host: string | null = null): BezoekView => ({
  id, path, created_at, visitor_hash, referrer_host, company: null, company_domain: null, company_source: null,
});

// Dinsdag 3 november 2026 (wintertijd: 09:12Z is 10.12 uur in Nederland).
const DAG1 = [
  view("a1", "2026-11-03T09:12:00Z", "/arbodienst-eindhoven", "h1", "google.com"),
  view("a2", "2026-11-03T09:14:00Z", "/recover"),
  view("a3", "2026-11-03T09:18:00Z", "/verzuimabonnementen"),
  view("a4", "2026-11-03T09:20:00Z", "/contact"),
];
// Woensdag 4 november, een andere daghash.
const DAG2 = [view("a5", "2026-11-04T10:00:00Z", "/verzuimabonnementen", "h2"), view("a6", "2026-11-04T10:03:00Z", "/tarieven", "h2")];

const BERICHT: Bericht = {
  id: "b1", subject: "Offerteaanvraag: React2u Recover", created_at: "2026-11-03T09:21:00Z", visitor_hash: "h1",
  herkomst: "google", bron: "verwijzer: google.com", landingspagina: "/arbodienst-eindhoven",
};

const OFFERTE: OfferteKort = {
  id: "o1", nummer: "2026-0031", status: "getekend", created_at: "2026-11-03T13:02:00Z", verstuurd_at: "2026-11-03T13:05:00Z",
  bekeken_at: "2026-11-03T15:40:00Z", aantal_bekeken: 3, keuze_at: null, getekend_at: "2026-11-05T09:15:00Z", afgewezen_at: null,
};

const GEBEURTENISSEN: OfferteGebeurtenisKort[] = [
  { offerte_id: "o1", soort: "aangemaakt", door: "rens@react2u.nl", at: "2026-11-03T13:02:00Z" },
  { offerte_id: "o1", soort: "verstuurd", door: "rens@react2u.nl", at: "2026-11-03T13:05:00Z" },
  { offerte_id: "o1", soort: "bekeken", door: null, at: "2026-11-03T15:40:00Z" },
  { offerte_id: "o1", soort: "bekeken", door: null, at: "2026-11-03T16:00:00Z" },
  { offerte_id: "o1", soort: "getekend", door: "Piet Jansen", at: "2026-11-05T09:15:00Z" },
];

describe("secties en namen", () => {
  it("deelt paden in", () => {
    expect(sectieVan("/")).toBe("start");
    expect(sectieVan("/werkgevers")).toBe("start");
    expect(sectieVan("/recover")).toBe("diensten");
    expect(sectieVan("/diensten/")).toBe("diensten");
    expect(sectieVan("/verzuimabonnementen")).toBe("tarieven");
    expect(sectieVan("/kennis/loonsanctie-check")).toBe("kennis");
    expect(sectieVan("/re-integratie", new Set(["/re-integratie"]))).toBe("kennis");
    expect(sectieVan("/arbodienst-eindhoven")).toBe("plaatsen");
    expect(sectieVan("/contact")).toBe("contact");
    expect(sectieVan("/verzuimprotocol")).toBe("werknemers");
    expect(sectieVan("/vacatures/casemanager")).toBe("vacatures");
    expect(sectieVan("/offerte/abc")).toBe("documenten");
    expect(sectieVan("/iets-anders")).toBe("overig");
  });
  it("geeft korte namen", () => {
    expect(paginaNaam("/")).toBe("Home");
    expect(paginaNaam("/recover")).toBe("Recover");
    expect(paginaNaam("/arbodienst-eindhoven")).toBe("Eindhoven");
    expect(paginaNaam("/arbodienst-provincie-noord-brabant")).toBe("Provincie Noord brabant");
    expect(paginaNaam("/kennis/loonsanctie-check")).toBe("Kennis: loonsanctie check");
    expect(paginaNaam("/offerte/abc")).toBe("Offerte (persoonlijke link)");
    expect(paginaNaam("/verzuimabonnementen/")).toBe("Verzuimabonnementen");
  });
});

describe("heatmap", () => {
  it("kiest een stap op wortelschaal", () => {
    expect(heatStap(0, 5)).toBe(0);
    expect(heatStap(1, 1)).toBe(3);
    expect(heatStap(7, 7)).toBe(5);
    expect(heatStap(1, 100)).toBe(1);
    expect(heatStap(25, 100)).toBe(3);
  });
  it("zet vaste cellen voorop, ook zonder bezoek, en laat lege secties zonder vaste cellen weg", () => {
    const rijen = heatmapRijen([...DAG1, ...DAG2]);
    const keys = rijen.map((r) => r.sectie.key);
    expect(keys).toEqual(["start", "diensten", "tarieven", "kennis", "plaatsen", "contact"]);
    const diensten = rijen.find((r) => r.sectie.key === "diensten")!;
    expect(diensten.cellen[0]).toMatchObject({ path: "/diensten", weergaven: 0, vast: true });
    expect(diensten.cellen.find((c) => c.path === "/recover")).toMatchObject({ weergaven: 1, bezoeken: 1, naam: "Recover" });
    const tarieven = rijen.find((r) => r.sectie.key === "tarieven")!;
    expect(tarieven.cellen.map((c) => [c.path, c.weergaven, c.bezoeken])).toEqual([["/verzuimabonnementen", 2, 2], ["/tarieven", 1, 1]]);
    expect(tarieven.weergaven).toBe(3);
    expect(rijen.find((r) => r.sectie.key === "plaatsen")!.cellen[0]).toMatchObject({ naam: "Eindhoven", weergaven: 1, vast: false, laatst: "2026-11-03T09:12:00Z" });
  });
  it("telt dezelfde weergave niet dubbel", () => {
    const rijen = heatmapRijen([...DAG1, ...DAG1]);
    expect(rijen.find((r) => r.sectie.key === "plaatsen")!.cellen[0].weergaven).toBe(1);
  });
});

describe("wanneer", () => {
  it("rekent in Nederlandse tijd, maandag eerst", () => {
    expect(dagEnUur("2026-11-03T08:12:00Z")).toEqual({ dag: 1, uur: 9 });
    expect(dagEnUur("2026-07-01T08:12:00Z")).toEqual({ dag: 2, uur: 10 });
    expect(dagEnUur("2026-11-08T23:30:00Z")).toEqual({ dag: 0, uur: 0 });
  });
  it("vult het raster en kiest het beste belmoment", () => {
    const r = uurdagRaster([...DAG1, ...DAG2]);
    expect(r.raster[1][10]).toBe(4);
    expect(r.raster[2][11]).toBe(2);
    expect(r.max).toBe(4);
    expect(r.totaal).toBe(6);
    expect(besteBelmoment(r)).toEqual({ dag: 1, uur: 10, aandeel: 67 });
  });
  it("zwijgt bij te weinig bezoek of alleen weekend", () => {
    expect(besteBelmoment(uurdagRaster(DAG2))).toBeNull();
    expect(besteBelmoment(uurdagRaster([view("z1", "2026-11-07T10:00:00Z", "/"), view("z2", "2026-11-07T10:01:00Z", "/"), view("z3", "2026-11-08T10:00:00Z", "/")]))).toBeNull();
  });
});

describe("herkenning", () => {
  it("verzamelt hashes langs drie wegen", () => {
    const bezoekers: Bezoeker[] = [
      { klant_id: "k", visitor_hash: "h1", bron: "offerte", bron_id: null, eerste_at: "2026-11-03T15:40:00Z", laatste_at: "2026-11-03T16:00:00Z", aantal: 2 },
      { klant_id: "k", visitor_hash: "h3", bron: "brochure", bron_id: null, eerste_at: "2026-11-01T10:00:00Z", laatste_at: "2026-11-01T10:00:00Z", aantal: 1 },
    ];
    const h = herkenning(bezoekers, [BERICHT, { ...BERICHT, id: "b2", visitor_hash: null }], [view("n1", "2026-10-01T10:00:00Z", "/", "h9"), view("n2", "2026-11-03T09:12:00Z", "/", "h1")]);
    expect([...h.hashes].sort()).toEqual(["h1", "h3", "h9"]);
    expect(h.wegen).toEqual([
      { soort: "link", label: "opende de offertelink", aantal: 2 },
      { soort: "link", label: "opende de brochurelink", aantal: 1 },
      { soort: "aanvraag", label: "stuurde een aanvraag", aantal: 1 },
      { soort: "netwerk", label: "herkend aan het bedrijfsnetwerk", aantal: 1 },
    ]);
  });
});

describe("tijd in woorden", () => {
  it("rondt netjes af", () => {
    expect(duurTekst(45_000)).toBe("45 sec");
    expect(duurTekst(3 * 60_000)).toBe("3 min");
    expect(duurTekst(2 * 3_600_000 + 10 * 60_000)).toBe("2 uur 10 min");
    expect(duurTekst(7 * 3_600_000)).toBe("7 uur");
    expect(duurTekst(23 * 3_600_000 + 59 * 60_000)).toBe("23 uur");
    expect(duurTekst(23 * 3_600_000 + 59 * 60_000 + 50_000)).toBe("1 dag");
    expect(duurTekst(29 * 3_600_000)).toBe("1 dag 5 uur");
    expect(duurTekst(47 * 3_600_000 + 54 * 60_000)).toBe("2 dagen");
    expect(duurTekst(5 * 86_400_000 + 3 * 3_600_000)).toBe("5 dagen");
    expect(duurTekst(21 * 86_400_000)).toBe("3 weken");
    expect(laterTekst("2026-11-03T09:20:00Z", "2026-11-03T09:20:10Z")).toBe("meteen");
    expect(laterTekst("2026-11-03T09:20:00Z", "2026-11-03T09:21:00Z")).toBe("1 min later");
  });
});

describe("sessies en kerncijfers", () => {
  it("groepeert per halfuur, nieuwste eerst", () => {
    const s = sessiesVan([...DAG2, ...DAG1]);
    expect(s.map((x) => x.pages.length)).toEqual([2, 4]);
    expect(kerncijfers([...DAG1, ...DAG2])).toEqual({ bezoeken: 2, paginas: 6, eerste: "2026-11-03T09:12:00Z", laatst: "2026-11-04T10:03:00Z", dagen: 2 });
  });
});

describe("route naar de offerte", () => {
  const nu = new Date("2026-11-10T12:00:00Z");
  const r = routes({
    offertes: [OFFERTE], gebeurtenissen: GEBEURTENISSEN, berichten: [BERICHT], views: [...DAG1, ...DAG2],
    klikken: [{ kind: "bel", path: "/verzuimabonnementen", created_at: "2026-11-03T09:19:00Z", visitor_hash: "h1" }], nu,
  });

  it("zet de stappen op volgorde: het bezoek, de aanvraag, de offerte, wat de klant daarna nog bekeek, de handtekening", () => {
    expect(r).toHaveLength(1);
    const [route] = r;
    expect(route.stappen.map((s) => s.soort)).toEqual([
      "binnenkomst", "pagina", "pagina", "klik", "pagina", "aanvraag", "aangemaakt", "verstuurd", "bekeken", "sessie", "getekend",
    ]);
    expect(route.stappen[0]).toMatchObject({ titel: "Kwam binnen op Eindhoven", detail: "via Google", duur: 120_000, na: null });
    expect(route.stappen[1]).toMatchObject({ titel: "Recover", duur: 240_000, na: "2 min later" });
    expect(route.stappen[3]).toMatchObject({ titel: "Klikte op het telefoonnummer", detail: "op Verzuimabonnementen" });
    expect(route.stappen[4]).toMatchObject({ titel: "Contact", duur: null });
    expect(route.stappen[5]).toMatchObject({ titel: "Vroeg een offerte aan", detail: "zegt ons gevonden te hebben via google", na: "1 min later" });
    expect(route.stappen[6]).toMatchObject({ titel: "Offerte 2026-0031 opgesteld", detail: "door rens", door: "wij", na: "3 uur 41 min later" });
    expect(route.stappen[8]).toMatchObject({ titel: "Opende de offerte", detail: "3 keer geopend", door: "klant" });
    expect(route.stappen[9]).toMatchObject({ titel: "Keek ook naar Verzuimabonnementen, Tarieven", detail: "2 pagina's" });
    expect(route.stappen[10]).toMatchObject({ titel: "Tekende de offerte", detail: "door Piet Jansen" });
  });

  it("vat samen", () => {
    expect(r[0].samenvatting).toEqual({
      eersteBezoek: "2026-11-03T09:12:00Z", aanvraag: "2026-11-03T09:21:00Z", verstuurd: "2026-11-03T13:05:00Z",
      uitkomst: { soort: "getekend", moment: "2026-11-05T09:15:00Z" }, doorlooptijd: "2 dagen", paginasVoorAanvraag: 4,
    });
    expect(r[0].bericht?.id).toBe("b1");
  });

  it("maakt zonder offerte een route van de aanvraag alleen, en slaat een ingetrokken offerte over", () => {
    const los = routes({ offertes: [{ ...OFFERTE, status: "ingetrokken" }], gebeurtenissen: [], berichten: [BERICHT], views: DAG1, nu });
    expect(los).toHaveLength(1);
    expect(los[0].offerte).toBeNull();
    expect(los[0].stappen.map((s) => s.soort)).toEqual(["binnenkomst", "pagina", "pagina", "pagina", "aanvraag"]);
    expect(los[0].samenvatting.uitkomst).toBeNull();
  });

  it("gebruikt zonder bezoek wat het bericht zelf wist, en zonder bericht het laatste bezoek vóór de offerte", () => {
    const zonderBezoek = routes({ offertes: [OFFERTE], gebeurtenissen: GEBEURTENISSEN, berichten: [{ ...BERICHT, visitor_hash: null }], views: [], nu });
    expect(zonderBezoek[0].stappen.slice(0, 2).map((s) => [s.soort, s.titel])).toEqual([["binnenkomst", "Kwam binnen op Eindhoven"], ["aanvraag", "Vroeg een offerte aan"]]);
    const zonderBericht = routes({ offertes: [OFFERTE], gebeurtenissen: GEBEURTENISSEN, berichten: [], views: DAG1, nu });
    expect(zonderBericht[0].stappen.map((s) => s.soort)).toEqual(["binnenkomst", "pagina", "pagina", "pagina", "aangemaakt", "verstuurd", "bekeken", "getekend"]);
    expect(zonderBericht[0].samenvatting.paginasVoorAanvraag).toBe(4);
  });

  it("telt over alle routes", () => {
    const st = routeStatistiek([...r, ...routes({ offertes: [], gebeurtenissen: [], berichten: [{ ...BERICHT, id: "b9", visitor_hash: "h2", created_at: "2026-11-04T10:05:00Z", subject: "Kennismaken" }], views: DAG2, nu })]);
    expect(st.metAanvraag).toBe(2);
    expect(st.getekend).toBe(1);
    expect(st.mediaanPaginas).toBe(3);
    expect(st.mediaanMinuten).toBe(7);
    expect(st.mediaanDoorlooptijd).toBe("2 dagen");
    expect(st.binnenkomst).toEqual([{ label: "Eindhoven", path: "/arbodienst-eindhoven", aantal: 1, aandeel: 50 }, { label: "Verzuimabonnementen", path: "/verzuimabonnementen", aantal: 1, aandeel: 50 }]);
    expect(st.laatsteVoorAanvraag.map((x) => x.label)).toEqual(["Contact", "Tarieven"]);
    expect(st.onderweg[0]).toEqual({ label: "Verzuimabonnementen", path: "/verzuimabonnementen", aantal: 2, aandeel: 100 });
  });
});
