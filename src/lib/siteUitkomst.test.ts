import { describe, expect, it } from "vitest";
import { CHECK_VRAGEN } from "./loonsanctieCheck";
import { schoonUitkomst, siteUitkomst, STUK, uitkomstTekst, VERGELIJK_KORT, type Ingevuld } from "./siteUitkomst";
import { VERGELIJK_VRAGEN } from "./vergelijker";

const LEEG: Ingevuld = {
  checkAntwoorden: {}, week: "", ziektedag: "", zoek: "", onderwerp: null,
  vergelijk: {}, namen: ["", "", ""], werknemers: "", einde: "", termijn: "3", anders: "",
};
const VANDAAG = new Date(Date.UTC(2026, 11, 14, 12));

describe("siteUitkomst", () => {
  it("geeft niets zolang er niets is ingevuld", () => {
    for (const slug of ["loonsanctiecheck", "poortwachterwijzer", "verzuimvragen", "arbodienstvergelijken", "arbodienstoverstappen"] as const) {
      expect(siteUitkomst(slug, LEEG, VANDAAG)).toBeNull();
    }
  });

  it("heeft voor elke vraag een korte naam", () => {
    for (const v of CHECK_VRAGEN) expect(STUK[v.id]).toBeTruthy();
    for (const v of VERGELIJK_VRAGEN) expect(VERGELIJK_KORT[v.id]).toBeTruthy();
  });

  it("loonsanctiecheck: noemt wat ontbreekt en wat onzeker is", () => {
    const alles = Object.fromEntries(CHECK_VRAGEN.map((v) => [v.id, "ja" as const]));
    const u = siteUitkomst("loonsanctiecheck", { ...LEEG, checkAntwoorden: { ...alles, "plan-van-aanpak": "nee", "42-weken": "nee", evaluaties: "onbekend" }, week: "60" }, VANDAAG)!;
    expect(u.kop).toContain("12 van 12 vragen beantwoord");
    expect(u.regels[0]).toBe("Ontbreekt: Plan van aanpak, Melding bij UWV");
    expect(u.regels[1]).toBe("Onzeker: Evaluaties, elke zes weken");
    expect(u.regels).toContain("Week van het verzuim: 60");
  });

  it("loonsanctiecheck: een open vraag telt onderweg niet als tekort", () => {
    const u = siteUitkomst("loonsanctiecheck", { ...LEEG, checkAntwoorden: { ziekmelding: "ja", probleemanalyse: "nee" } }, VANDAAG)!;
    expect(u.kop).toContain("2 van 12 vragen beantwoord");
    expect(u.regels).toEqual(["Ontbreekt: Probleemanalyse"]);
  });

  it("loonsanctiecheck: vragen die nog niet spelen tellen niet mee", () => {
    const u = siteUitkomst("loonsanctiecheck", { ...LEEG, checkAntwoorden: { ziekmelding: "ja" }, week: "5" }, VANDAAG)!;
    expect(u.kop).not.toContain("van 12");
    expect(u.regels).toContain("Niets ontbreekt in wat is beantwoord");
  });

  it("poortwachterwijzer: de week van nu en de eerstvolgende termijn", () => {
    const u = siteUitkomst("poortwachterwijzer", { ...LEEG, ziektedag: "2026-11-02" }, VANDAAG)!;
    expect(u.kop).toBe("Eerste ziektedag: 2 november 2026");
    expect(u.regels[0]).toBe("Nu in week 7 van het verzuim");
    expect(u.regels[1]).toBe("Eerstvolgende termijn: Plan van aanpak, uiterlijk 27 december 2026");
  });

  it("poortwachterwijzer: geen uitkomst bij een datum in de toekomst of van jaren terug", () => {
    expect(siteUitkomst("poortwachterwijzer", { ...LEEG, ziektedag: "2027-01-10" }, VANDAAG)).toBeNull();
    expect(siteUitkomst("poortwachterwijzer", { ...LEEG, ziektedag: "2023-01-10" }, VANDAAG)).toBeNull();
  });

  it("verzuimvragen: het zoekwoord en het onderwerp", () => {
    expect(siteUitkomst("verzuimvragen", { ...LEEG, zoek: "  loonsanctie " }, VANDAAG)).toEqual({ kop: "Zocht op: loonsanctie", regels: [] });
    expect(siteUitkomst("verzuimvragen", { ...LEEG, onderwerp: "Verzuim" }, VANDAAG)!.kop).toBe("Keek bij het onderwerp Verzuim");
  });

  it("arbodienstvergelijken: alleen de eigen arbodienst, met wat nee is", () => {
    const u = siteUitkomst("arbodienstvergelijken", {
      ...LEEG, namen: ["Arbo Noord", "", ""], werknemers: "40",
      vergelijk: { "cert|0": "ja", "aanspreekpunt|0": "nee", "contact|0": "onbekend", "cert|1": "nee" },
    }, VANDAAG)!;
    expect(u.kop).toBe("Huidige arbodienst Arbo Noord: 1 van 9 keer ja, 3 ingevuld");
    expect(u.regels).toEqual(["Nee bij: Vast aanspreekpunt", "Onzeker bij: Contact binnen een werkdag", "Aantal werknemers: 40"]);
  });

  it("arbodienstoverstappen: de opzegdatum en hoeveel dagen er nog zijn", () => {
    const u = siteUitkomst("arbodienstoverstappen", { ...LEEG, einde: "2027-12-31", termijn: "3" }, VANDAAG)!;
    expect(u.kop).toBe("Uiterlijk opzeggen: 30 september 2027");
    expect(u.regels[0]).toBe("Einddatum contract: 31 december 2027");
    expect(u.regels[1]).toBe("Opzegtermijn: 3 maanden");
    expect(u.regels[2]).toMatch(/^Nog \d+ dagen tot de opzegdatum$/);
  });

  it("als tekst: de kop en de regels onder elkaar", () => {
    expect(uitkomstTekst({ kop: "A", regels: ["b", "c"] })).toBe("A\nb\nc");
  });
});

describe("schoonUitkomst", () => {
  it("houdt gewone regels en kapt de rest af", () => {
    expect(schoonUitkomst("A\r\n\n  b  \n")).toBe("A\nb");
    expect(schoonUitkomst(Array.from({ length: 20 }, (_, i) => `regel ${i}`).join("\n")).split("\n")).toHaveLength(8);
    expect(schoonUitkomst("x".repeat(5000)).length).toBeLessThanOrEqual(240);
    expect(schoonUitkomst("a\u0000b\u0007c")).toBe("abc");
    expect(schoonUitkomst("")).toBe("");
  });
});
