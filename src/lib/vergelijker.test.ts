import { describe, expect, it } from "vitest";
import { bedrag, euro, gemist, jaarkosten, react2uTarieven, telAntwoorden, VERGELIJK_VRAGEN, VOORBEELD_GEBRUIK } from "./vergelijker";

describe("bedragen uit tekst", () => {
  it("leest de schrijfwijzen van een offerte", () => {
    expect(bedrag("€38,50")).toBe(38.5);
    expect(bedrag("€240 per uur")).toBe(240);
    expect(bedrag("€ 1.234,50")).toBe(1234.5);
    expect(bedrag("1.250")).toBe(1250);
    expect(bedrag("38.50")).toBe(38.5);
    expect(bedrag("0")).toBe(0);
    expect(bedrag("")).toBeNull();
    expect(bedrag("gratis")).toBeNull();
  });
});

describe("de tarieven van React2u", () => {
  it("komen uit de prijslijst (Verrichtingenbasis), alle vier", () => {
    const t = react2uTarieven();
    expect(t).toEqual({ abo: 38.5, cm: 142.5, ba: 240, pa: 240 });
  });
});

describe("jaarkosten", () => {
  it("tarief maal aantal, opgeteld", () => {
    const k = jaarkosten({ abo: 38.5, cm: 142.5, ba: 240, pa: 240 }, VOORBEELD_GEBRUIK);
    expect(k).toEqual({ totaal: 38.5 * 25 + 142.5 * 10 + 240 * 6 + 240 * 2, ontbreekt: [] });
  });

  it("onderdelen zonder tarief tellen niet mee en staan in ontbreekt", () => {
    expect(jaarkosten({ abo: 40 }, VOORBEELD_GEBRUIK)).toEqual({ totaal: 1000, ontbreekt: ["cm", "ba", "pa"] });
    expect(jaarkosten({ abo: 40, cm: 0 }, VOORBEELD_GEBRUIK)).toEqual({ totaal: 1000, ontbreekt: ["ba", "pa"] });
  });

  it("niets ingevuld is niets", () => {
    expect(jaarkosten({}, VOORBEELD_GEBRUIK)).toBeNull();
  });
});

describe("antwoorden", () => {
  it("telt en zegt wat je mist", () => {
    const a = { cert: "ja", aanspreekpunt: "nee", contact: "onbekend" } as const;
    expect(telAntwoorden(a)).toEqual({ ja: 1, nee: 1, open: VERGELIJK_VRAGEN.length - 2 });
    const g = gemist(a);
    expect(g.nee.map((v) => v.id)).toEqual(["aanspreekpunt"]);
    expect(g.open).toHaveLength(VERGELIJK_VRAGEN.length - 2);
  });

  it("de antwoorden van React2u gaan niet verder dan react2u.nl zelf", () => {
    const alles = VERGELIJK_VRAGEN.map((v) => v.react2u).join(" ");
    expect(alles).not.toMatch(/27001|27701/);
    expect(VERGELIJK_VRAGEN).toHaveLength(9);
  });

  it("schrijft euro's op z'n Nederlands", () => {
    expect(euro(4307.5)).toBe("€ 4.308");
    expect(euro(38.5, true)).toBe("€ 38,50");
  });
});
