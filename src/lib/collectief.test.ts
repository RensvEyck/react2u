import { describe, expect, it } from "vitest";
import {
  BEDRIJFSARTS_BESCHIKBAARHEID, BEDRIJFSARTS_REGIOS, BEDRIJFSARTS_SITUATIES, BELOFTE_WERKDAGEN,
  binnenBelofte, dagenTussen, heeftMeting, metNieuweMeting, metingReeks, normalizeBelofte, parseDatum, periodeKort,
  wachttijdGetal, wachttijdUitkomst, weekAlsTekst, weekSamenvatting, weekUitTekst, werkdagenNa,
} from "./collectief";
import snel from "@/content/snel-een-bedrijfsarts.json";
import zelfstandig from "@/content/zelfstandig-bedrijfsarts.json";

/* eslint-disable @typescript-eslint/no-explicit-any */

describe("normalizeBelofte", () => {
  it("neemt alleen een getal met hooguit één decimaal als wachttijd, en schrijft het met een komma", () => {
    expect(normalizeBelofte({ wachttijd: "3.4", periode: "november 2026", aantal: "27" })).toEqual({ wachttijd: "3,4", periode: "november 2026", aantal: "27", geschiedenis: [] });
    expect(normalizeBelofte({ wachttijd: " 4 ", periode: "december 2026", aantal: "7" }).wachttijd).toBe("4");
    // Tekst in een getalveld telt als geen meting; de periode blijft staan.
    expect(normalizeBelofte({ wachttijd: "drie", periode: "x", aantal: "veel" })).toEqual({ wachttijd: "", periode: "x", aantal: "", geschiedenis: [] });
    expect(normalizeBelofte(null)).toEqual({ wachttijd: "", periode: "", aantal: "", geschiedenis: [] });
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

  it("bewaart de maanden ervoor, en laat een ongeldige maand weg", () => {
    const b = normalizeBelofte({ wachttijd: "3", periode: "februari 2027", geschiedenis: [{ periode: "januari 2027", wachttijd: "4,2", aantal: "19" }, { periode: "", wachttijd: "2" }, { periode: "december 2026", wachttijd: "x" }] });
    expect(b.geschiedenis).toEqual([{ periode: "januari 2027", wachttijd: "4,2", aantal: "19" }]);
    expect(metingReeks(b).map((m) => m.periode)).toEqual(["januari 2027", "februari 2027"]);
    expect(periodeKort("januari 2027")).toBe("jan");
    expect(periodeKort("Q1")).toBe("q1");
  });
});

describe("metNieuweMeting", () => {
  const jan = normalizeBelofte({ wachttijd: "4,2", periode: "januari 2027", aantal: "19" });

  it("schuift de huidige maand naar de geschiedenis als de periode verandert", () => {
    const feb = metNieuweMeting(jan, { wachttijd: "3,1", periode: "februari 2027", aantal: "25" });
    expect(feb.periode).toBe("februari 2027");
    expect(feb.geschiedenis).toEqual([{ periode: "januari 2027", wachttijd: "4,2", aantal: "19" }]);
    // Dezelfde periode opnieuw opslaan verbetert alleen de cijfers.
    const feb2 = metNieuweMeting(feb, { wachttijd: "3,0", periode: "februari 2027", aantal: "26" });
    expect(feb2.wachttijd).toBe("3,0");
    expect(feb2.geschiedenis).toHaveLength(1);
    // Een maand die al in de geschiedenis staat komt niet dubbel terug: januari wordt weer de huidige, februari schuift door.
    const terug = metNieuweMeting(feb2, { wachttijd: "4,0", periode: "januari 2027", aantal: "" });
    expect(terug.geschiedenis).toEqual([{ periode: "februari 2027", wachttijd: "3,0", aantal: "26" }]);
    expect(terug.periode).toBe("januari 2027");
  });

  it("wist met een lege wachttijd de huidige maand, niet de geschiedenis", () => {
    const leeg = metNieuweMeting(metNieuweMeting(jan, { wachttijd: "3", periode: "februari 2027", aantal: "" }), { wachttijd: "", periode: "", aantal: "" });
    expect(heeftMeting(leeg)).toBe(false);
    expect(leeg.geschiedenis.map((m) => m.periode)).toEqual(["januari 2027", "februari 2027"]);
  });
});

describe("de rekenhulp: wat wachten kost aan tijd", () => {
  const maandag = parseDatum("2026-12-07")!;

  it("telt werkdagen zonder weekend", () => {
    expect(werkdagenNa(maandag, 5).toISOString().slice(0, 10)).toBe("2026-12-14");
    expect(werkdagenNa(parseDatum("2026-12-11")!, 1).toISOString().slice(0, 10)).toBe("2026-12-14");
    expect(dagenTussen(maandag, parseDatum("2026-12-14")!)).toBe(7);
  });

  it("zet week 6, het spreekuur bij React2u en het spreekuur elders op datum", () => {
    const u = wachttijdUitkomst(maandag, 3);
    expect(u.week6.toISOString().slice(0, 10)).toBe("2027-01-17");
    expect(u.react2u.toISOString().slice(0, 10)).toBe("2026-12-14");
    expect(u.elders.toISOString().slice(0, 10)).toBe("2026-12-28");
    expect(u.ruimteReact2u).toBe(34);
    expect(u.ruimteElders).toBe(20);
    expect(u.verschil).toBe(14);
    expect(u.dag).toEqual({ react2u: 8, elders: 22, week6: 42 });
    // Acht weken wachten: dan is week 6 al voorbij.
    expect(wachttijdUitkomst(maandag, 8).ruimteElders).toBeLessThan(0);
  });
});

describe("de weekplanner", () => {
  it("maakt van een keuze één regel en leest die weer terug", () => {
    const keuze = { di: "online", do: "eindhoven" } as const;
    const regel = weekAlsTekst(keuze);
    expect(regel).toBe("di online, do in Eindhoven");
    expect(weekUitTekst(regel)).toEqual(keuze);
    expect(weekUitTekst("za online, ma ergens")).toEqual({});
    expect(weekSamenvatting(keuze)).toEqual({ dagen: 2, perPlek: { online: 1, eindhoven: 1, locatie: 0 } });
  });
});

describe("de pagina's van het bedrijfsartsencollectief", () => {
  const types = (p: { blocks: { type: string }[] }) => p.blocks.map((b) => b.type);
  const blok = (p: { blocks: { type: string; data: unknown }[] }, type: string) => p.blocks.find((b) => b.type === type)?.data as any;

  it("beginnen met een kop die de h1 levert en eindigen met contact of het formulier", () => {
    // De kop is een dgKop zoals op /werkgevers (4 dec 2026: het zegel en de meter overlapten de foto); de meter staat als strook eronder.
    expect(types(snel)[0]).toBe("dgKop");
    expect(types(snel)[1]).toBe("bcMeter");
    expect(types(snel).at(-1)).toBe("homeContact");
    expect(types(zelfstandig)[0]).toBe("bcManifest");
    expect(types(zelfstandig).at(-1)).toBe("bcAanmelden");
    // De kopblokken dragen een `heading`, want daarop kiest BlockRenderer de h1.
    expect(blok(snel, "dgKop").heading).toBeTruthy();
    expect(blok(zelfstandig, "bcManifest").heading).toBeTruthy();
    // Beide pagina's hebben veelgestelde vragen (FAQPage), een rekenhulp of planner en een vergelijking.
    for (const p of [snel, zelfstandig]) {
      expect(types(p)).toContain("dgVragen");
      expect(types(p)).toContain("bcVergelijk");
    }
    expect(types(snel)).toContain("bcWachttijd");
    expect(types(zelfstandig)).toContain("bcWeek");
  });

  it("noemen de belofte overal in dezelfde maat: vijf werkdagen", () => {
    const tekst = JSON.stringify(snel);
    expect(tekst).toContain("vijf werkdagen");
    expect(blok(snel, "bcMeter").meter.belofteWaarde).toBe(`binnen ${BELOFTE_WERKDAGEN} werkdagen`);
    expect(tekst).toContain('"/kennismaken"');
    expect(tekst).toContain('"/verzuimabonnementen"');
  });

  it("vergelijken eerlijk: elke rij heeft evenveel cellen als kolommen, met bekende waarden", () => {
    for (const p of [snel, zelfstandig]) {
      const v = blok(p, "bcVergelijk");
      for (const r of v.rijen) {
        expect(r.cellen).toHaveLength(v.kolommen.length);
        for (const c of r.cellen) expect(["ja", "nee", "deels"]).toContain(c.waarde);
      }
      expect(v.uitgelicht).toBe(v.kolommen.length - 1);
    }
  });

  it("zetten een arts en het citaat pas live na bevestiging", () => {
    const gezichten = blok(snel, "bcGezichten");
    for (const a of gezichten.artsen) {
      if (a.bevestigd) expect(a.naam).toBeTruthy();
      else expect(typeof a.bevestigd).toBe("boolean");
    }
    expect(gezichten.regios).toHaveLength(3);
    const woord = blok(zelfstandig, "bcWoord");
    expect(typeof woord.goedgekeurd).toBe("boolean");
    expect(woord.naam).toBe("Rens van Eyck");
  });

  it("vraagt de arts geen BIG-nummer of cv, alleen wat het gesprek nodig heeft", () => {
    const form = blok(zelfstandig, "bcAanmelden").form;
    expect(Object.keys(form)).toEqual(expect.arrayContaining(["naam", "email", "telefoon", "situatie", "regio", "beschikbaarheid", "knop", "bedankt", "weekKop"]));
    expect(JSON.stringify(form).toLowerCase()).not.toContain("big");
    expect(BEDRIJFSARTS_SITUATIES[0]).toBe("Zelfstandig bedrijfsarts");
    expect(BEDRIJFSARTS_REGIOS[0]).toBe("Zuidoost-Brabant");
    expect(BEDRIJFSARTS_BESCHIKBAARHEID).toContain("Eén dag per week");
  });

  it("noemt alleen tarieven die op de prijslijst staan", () => {
    const t = blok(zelfstandig, "bcTransparant");
    expect(t.bedragen.map((b: any) => b.prijs)).toEqual(["€240", "€186,50"]);
    expect(JSON.stringify(t.aandeel)).not.toMatch(/\d+\s?%/);
  });
});
