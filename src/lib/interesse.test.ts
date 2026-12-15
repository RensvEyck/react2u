import { describe, expect, it } from "vitest";
import { aandeel, interesse, interesseNaastFormulier, interesseZin, netwerkPerBedrijf, netwerkWeergaven, opsomming, sleutelVan, trechter } from "./interesse";

const w = (path: string, created_at: string, visitor_hash = "h1") => ({ path, created_at, visitor_hash });

describe("sleutelVan", () => {
  it("herkent de drie sleutelpagina's, ook in het Engels, en niets anders", () => {
    expect(sleutelVan("/contact")).toBe("contact");
    expect(sleutelVan("/kennismaken")).toBe("contact");
    expect(sleutelVan("/en/contact")).toBe("contact");
    expect(sleutelVan("/verzuimabonnementen")).toBe("prijzen");
    expect(sleutelVan("/tarieven")).toBe("prijzen");
    // Overstappen is het blok "Zo start je" (#starten), gemeten als sectie; de pagina zelf niet.
    expect(sleutelVan("/werkgevers#starten")).toBe("overstappen");
    expect(sleutelVan("/diensten#starten")).toBe("overstappen");
    expect(sleutelVan("/werkgevers")).toBeNull();
    expect(sleutelVan("/snel-een-bedrijfsarts#zo-werkt-het")).toBeNull();
    expect(sleutelVan("/arbodienst")).toBeNull();
    expect(sleutelVan("/recover")).toBeNull();
    expect(sleutelVan("/contactpersoon")).toBeNull();
  });
});

describe("interesse", () => {
  it("telt per sleutelpagina, in de vaste volgorde, met eerste en laatste keer", () => {
    const s = interesse([
      w("/verzuimabonnementen", "2026-12-02T09:05:00Z"),
      w("/recover", "2026-12-01T09:14:00Z"),
      w("/verzuimabonnementen", "2026-12-01T09:17:00Z"),
      w("/tarieven", "2026-12-03T10:00:00Z"),
      w("/contact", "2026-12-01T09:20:00Z"),
    ]);
    expect(s.map((x) => x.key)).toEqual(["contact", "prijzen"]);
    expect(s[1]).toMatchObject({ aantal: 3, eerste: "2026-12-01T09:17:00Z", laatste: "2026-12-03T10:00:00Z", paden: ["/verzuimabonnementen", "/tarieven"] });
    expect(s[0]).toMatchObject({ label: "Contactformulier", aantal: 1 });
  });

  it("is leeg zonder sleutelpagina's", () => {
    expect(interesse([w("/recover", "2026-12-01T09:14:00Z"), w("/arbodienst-eindhoven", "2026-12-01T09:15:00Z")])).toEqual([]);
  });
});

describe("de zinnen", () => {
  const drie = interesse([w("/contact", "2026-12-01T09:20:00Z"), w("/verzuimabonnementen", "2026-12-01T09:17:00Z"), w("/werkgevers#starten", "2026-12-01T09:30:00Z")]);
  it("somt op in gewoon Nederlands", () => {
    expect(opsomming([])).toBe("");
    expect(opsomming(["a"])).toBe("a");
    expect(opsomming(["a", "b"])).toBe("a en b");
    expect(opsomming(["a", "b", "c"])).toBe("a, b en c");
    expect(interesseZin(drie)).toBe("Bekeek het contactformulier, de prijzen en overstappen");
    expect(interesseZin(drie.slice(1, 2), "bekeek")).toBe("bekeek de prijzen");
    expect(interesseZin([])).toBeNull();
  });
  it("laat bij een verstuurd formulier het formulier zelf weg", () => {
    expect(interesseNaastFormulier(drie)).toBe("Bekeek ook de prijzen en overstappen");
    expect(interesseNaastFormulier(drie.slice(0, 1))).toBeNull();
  });
});

describe("netwerkWeergaven", () => {
  it("legt de weergaven van het herkende bedrijf bij de kaart met dezelfde sleutel, met de daghash", () => {
    const klanten = [{ id: "k1", bedrijf: "Bakkerij Van Dijk B.V.", sleutel: null }, { id: "k2", bedrijf: "Slagerij Pieters", sleutel: null }];
    const views = [
      { path: "/contact", created_at: "2026-12-01T09:20:00Z", visitor_hash: "h1", company: "Bakkerij van Dijk", company_domain: "vandijk.nl" },
      { path: "/recover", created_at: "2026-12-01T09:22:00Z", visitor_hash: "h1", company: "Bakkerij van Dijk", company_domain: "vandijk.nl" },
      { path: "/vacatures", created_at: "2026-12-01T10:00:00Z", visitor_hash: "h9", company: null, company_domain: null },
    ];
    const perBedrijf = netwerkPerBedrijf(views);
    expect([...perBedrijf.keys()]).toEqual(["vandijk.nl"]);
    const m = netwerkWeergaven(klanten, [{ key: "vandijk.nl", name: "Bakkerij van Dijk" }], perBedrijf);
    expect(m.get("k1")).toEqual([
      { path: "/contact", created_at: "2026-12-01T09:20:00Z", visitor_hash: "h1" },
      { path: "/recover", created_at: "2026-12-01T09:22:00Z", visitor_hash: "h1" },
    ]);
    expect(m.has("k2")).toBe(false);
  });
});

describe("trechter", () => {
  it("verdeelt dagbezoekers in aanvragers en kijkers en telt prijzen en overstappen", () => {
    const views = [
      // h1: verstuurde een aanvraag, bekeek de prijzen.
      w("/contact", "2026-12-01T09:20:00Z", "h1"), w("/verzuimabonnementen", "2026-12-01T09:17:00Z", "h1"),
      // h2: bekeek het formulier en overstappen, verstuurde niets.
      w("/contact", "2026-12-02T09:20:00Z", "h2"), w("/werkgevers#starten", "2026-12-02T09:25:00Z", "h2"),
      // h3: bekeek het formulier, verder niets.
      w("/contact", "2026-12-02T11:20:00Z", "h3"),
      // h4: alleen de prijzen, nooit het formulier: telt in geen van beide groepen.
      w("/verzuimabonnementen", "2026-12-02T12:00:00Z", "h4"),
      // h5: verstuurde via de belbalk, zonder het formulier te bekijken; prijzen én overstappen.
      w("/verzuimabonnementen", "2026-12-03T12:00:00Z", "h5"), w("/werkgevers#starten", "2026-12-03T12:05:00Z", "h5"),
      { path: "/contact", created_at: "2026-12-03T13:00:00Z", visitor_hash: null },
    ];
    const t = trechter(views, ["h1", "h5", "h-onbekend"]);
    expect(t.contactBekeken).toBe(3);
    expect(t.aanvragers).toEqual({ totaal: 2, prijzen: 2, overstappen: 1, beide: 1, geen: 0 });
    expect(t.kijkers).toEqual({ totaal: 2, prijzen: 0, overstappen: 1, beide: 0, geen: 1 });
  });
  it("aandeel rondt af en deelt niet door nul", () => {
    expect(aandeel(1, 3)).toBe(33);
    expect(aandeel(0, 0)).toBe(0);
  });
});
