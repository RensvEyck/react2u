import { describe, expect, it } from "vitest";
import { GIDSEN } from "./gidsen";
import { normaliseer, verzuimvragen, zoekVragen } from "./verzuimvragen";

describe("verzuimvragen", () => {
  const lijst = verzuimvragen();

  it("haalt de vragen uit alle dertien gidsen", () => {
    expect(new Set(lijst.map((v) => v.gids.slug)).size).toBe(GIDSEN.length);
    expect(lijst.length).toBeGreaterThanOrEqual(80);
    expect(new Set(lijst.map((v) => v.id)).size).toBe(lijst.length);
  });

  it("linkt elke vraag naar zijn gids op react2u.nl, naar de vragen", () => {
    for (const v of lijst) expect(v.gids.href).toMatch(/^https:\/\/react2u\.nl\/[a-z-]+#[a-z0-9-]+$/);
  });

  it("zoekt op woorden, zonder hoofdletters en streepjes", () => {
    expect(normaliseer("Re-integratie, ÉÉN")).toBe("re integratie een");
    const loon = zoekVragen(lijst, "loonsanctie", null);
    expect(loon.length).toBeGreaterThan(3);
    expect(normaliseer(loon[0].vraag)).toContain("loonsanctie");
    expect(zoekVragen(lijst, "reintegratie", null).length).toBeGreaterThan(0);
    expect(zoekVragen(lijst, "xyzzy", null)).toEqual([]);
  });

  it("filtert op onderwerp", () => {
    const preventie = zoekVragen(lijst, "", "preventie");
    expect(preventie.length).toBeGreaterThan(0);
    expect(preventie.every((v) => v.onderwerp === "preventie")).toBe(true);
  });
});
