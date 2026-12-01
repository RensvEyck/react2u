import { describe, expect, it } from "vitest";
import {
  BEDRIJFSARTS_BESCHIKBAARHEID, BEDRIJFSARTS_REGIOS, BEDRIJFSARTS_SITUATIES, BELOFTE_WERKDAGEN,
  binnenBelofte, heeftMeting, normalizeBelofte, wachttijdGetal,
} from "./collectief";
import snel from "@/content/snel-een-bedrijfsarts.json";
import zelfstandig from "@/content/zelfstandig-bedrijfsarts.json";

/* eslint-disable @typescript-eslint/no-explicit-any */

describe("normalizeBelofte", () => {
  it("neemt alleen een getal met hooguit één decimaal als wachttijd, en schrijft het met een komma", () => {
    expect(normalizeBelofte({ wachttijd: "3.4", periode: "november 2026", aantal: "27" })).toEqual({ wachttijd: "3,4", periode: "november 2026", aantal: "27" });
    expect(normalizeBelofte({ wachttijd: " 4 ", periode: "december 2026", aantal: "7" }).wachttijd).toBe("4");
    // Tekst in een getalveld telt als geen meting; de periode blijft staan.
    expect(normalizeBelofte({ wachttijd: "drie", periode: "x", aantal: "veel" })).toEqual({ wachttijd: "", periode: "x", aantal: "" });
    expect(normalizeBelofte(null)).toEqual({ wachttijd: "", periode: "", aantal: "" });
  });

  it("toont pas een meting met wachttijd én periode, en weet of die binnen de belofte valt", () => {
    expect(heeftMeting(normalizeBelofte({ wachttijd: "4" }))).toBe(false);
    const ok = normalizeBelofte({ wachttijd: "4,5", periode: "januari 2027" });
    expect(heeftMeting(ok)).toBe(true);
    expect(wachttijdGetal(ok)).toBe(4.5);
    expect(binnenBelofte(ok)).toBe(true);
    expect(binnenBelofte(normalizeBelofte({ wachttijd: "6", periode: "januari 2027" }))).toBe(false);
    expect(binnenBelofte(normalizeBelofte({}))).toBeNull();
    expect(BELOFTE_WERKDAGEN).toBe(5);
  });
});

describe("de pagina's van het bedrijfsartsencollectief", () => {
  const types = (p: { blocks: { type: string }[] }) => p.blocks.map((b) => b.type);
  const blok = (p: { blocks: { type: string; data: unknown }[] }, type: string) => p.blocks.find((b) => b.type === type)?.data as any;

  it("beginnen met een kop die de h1 levert en eindigen met contact of het formulier", () => {
    expect(types(snel)[0]).toBe("bcBelofte");
    expect(types(snel).at(-1)).toBe("homeContact");
    expect(types(zelfstandig)[0]).toBe("dgKop");
    expect(types(zelfstandig).at(-1)).toBe("bcAanmelden");
    // Beide pagina's hebben veelgestelde vragen: die worden FAQPage in de structured data.
    expect(types(snel)).toContain("dgVragen");
    expect(types(zelfstandig)).toContain("dgVragen");
  });

  it("noemen de belofte overal in dezelfde maat: vijf werkdagen", () => {
    const tekst = JSON.stringify(snel);
    expect(tekst).toContain("vijf werkdagen");
    expect(blok(snel, "bcBelofte").meter.belofteWaarde).toBe(`binnen ${BELOFTE_WERKDAGEN} werkdagen`);
    // De werkgeversbelofte linkt naar de kennismaking en de prijslijst, niet naar het artsenformulier.
    expect(tekst).toContain('"/kennismaken"');
    expect(tekst).toContain('"/verzuimabonnementen"');
  });

  it("zetten een arts en het citaat pas live na bevestiging", () => {
    const gezichten = blok(snel, "bcGezichten");
    for (const a of gezichten.artsen) {
      // Een bevestigde arts heeft een naam; een kaart zonder naam is een concept.
      if (a.bevestigd) expect(a.naam).toBeTruthy();
      else expect(typeof a.bevestigd).toBe("boolean");
    }
    const woord = blok(zelfstandig, "bcWoord");
    expect(typeof woord.goedgekeurd).toBe("boolean");
    expect(woord.naam).toBe("Rens van Eyck");
  });

  it("vraagt de arts geen BIG-nummer of cv, alleen wat het gesprek nodig heeft", () => {
    const form = blok(zelfstandig, "bcAanmelden").form;
    expect(Object.keys(form)).toEqual(expect.arrayContaining(["naam", "email", "telefoon", "situatie", "regio", "beschikbaarheid", "knop", "bedankt"]));
    expect(JSON.stringify(form).toLowerCase()).not.toContain("big");
    expect(BEDRIJFSARTS_SITUATIES[0]).toBe("Zelfstandig bedrijfsarts");
    expect(BEDRIJFSARTS_REGIOS[0]).toBe("Zuidoost-Brabant");
    expect(BEDRIJFSARTS_BESCHIKBAARHEID).toContain("Eén dag per week");
  });
});
