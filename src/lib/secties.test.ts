import { describe, expect, it } from "vitest";
import { genoegGezien, isGemetenSectie, sectiePad } from "./secties";

describe("secties", () => {
  it("meet alleen de secties uit de lijst", () => {
    expect(isGemetenSectie("starten")).toBe(true);
    expect(isGemetenSectie("zo-werkt-het")).toBe(false);
    expect(isGemetenSectie(undefined)).toBe(false);
    expect(isGemetenSectie("starten; drop table")).toBe(false);
  });

  it("telt een sectie als gezien bij de helft in beeld, of de helft van het scherm", () => {
    // Desktop: de sectie past op het scherm, tweederde in beeld.
    expect(genoegGezien({ ratio: 0.66, zichtbaar: 420, scherm: 900 })).toBe(true);
    // Net een rand in beeld: voorbijscrollen.
    expect(genoegGezien({ ratio: 0.2, zichtbaar: 130, scherm: 900 })).toBe(false);
    // Telefoon: de sectie is twee schermen hoog, dus nooit voor de helft in beeld, wel het hele scherm vol.
    expect(genoegGezien({ ratio: 0.42, zichtbaar: 800, scherm: 800 })).toBe(true);
    expect(genoegGezien({ ratio: 0.2, zichtbaar: 300, scherm: 800 })).toBe(false);
    expect(genoegGezien({ ratio: 0, zichtbaar: 0, scherm: 800 })).toBe(false);
  });

  it("schrijft een sectie als pad met anker", () => {
    expect(sectiePad("/werkgevers", "starten")).toBe("/werkgevers#starten");
  });
});
