import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { config } from "@/middleware";
import { andereSites, intern, LOSSE_SITE_HOSTS_PATROON, LOSSE_SITES, metVoorvoegsel, siteUrl, siteVoorHost, siteVoorSlug } from "./losseSites";

/** Relatieve luminantie (WCAG 2.1). */
function luminantie(hex: string): number {
  const kanaal = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * kanaal(0) + 0.7152 * kanaal(1) + 0.0722 * kanaal(2);
}
const contrast = (a: string, b: string) => {
  const [hoog, laag] = [luminantie(a), luminantie(b)].sort((x, y) => y - x);
  return (hoog + 0.05) / (laag + 0.05);
};
const contrastMetWit = (hex: string) => contrast(hex, "#FFFFFF");
/** Het indigo vlak van het instrument (--ls-donker in globals.css). */
const INDIGO = "#322E83";

describe("de vijf losse sites", () => {
  it("zijn er alle vijf, elk compleet", () => {
    expect(LOSSE_SITES.map((s) => s.host).sort()).toEqual([
      "arbodienstoverstappen.nl",
      "arbodienstvergelijken.nl",
      "loonsanctiecheck.nl",
      "poortwachterwijzer.nl",
      "verzuimvragen.nl",
    ]);
    for (const s of LOSSE_SITES) {
      expect(s.host).toBe(`${s.slug}.nl`);
      expect(s.woord.join("")).toBe(s.slug);
      expect(s.h1.length).toBeGreaterThan(20);
      expect(s.seoTitel.length, s.slug).toBeLessThanOrEqual(75);
      expect(s.seoOmschrijving.length, s.slug).toBeLessThanOrEqual(200);
      expect(s.vragen.length).toBeGreaterThanOrEqual(4);
      expect(s.uitleg.length).toBeGreaterThanOrEqual(2);
      expect(s.meekijken.punten.length).toBe(3);
    }
  });

  it("hebben een kleur waar witte tekst goed op leesbaar is", () => {
    for (const s of LOSSE_SITES) {
      expect(contrastMetWit(s.kleur), s.slug).toBeGreaterThanOrEqual(4.5);
      expect(contrastMetWit(s.diep), s.slug).toBeGreaterThanOrEqual(7);
      // Het accent staat als tekst en vlakje op het indigo van het instrument.
      expect(contrast(s.licht, INDIGO), s.slug).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("verwijzen naar react2u.nl met een pad dat daar bestaat", () => {
    for (const s of LOSSE_SITES) {
      expect(s.react2u.kop.length, s.slug).toBeGreaterThan(10);
      for (const l of [s.react2u.knop, ...s.react2u.lees]) expect(l.pad, s.slug).toMatch(/^\/[a-z0-9\-/#]+$/);
    }
  });

  it("zeggen niets wat React2u niet kan waarmaken", () => {
    const alles = JSON.stringify(LOSSE_SITES);
    // Alleen de keurmerken met een certificaat in de instelling (SBCA, ISO 9001).
    expect(alles).not.toMatch(/27001|27701/);
    // Geen naam van een medewerker op een publieke pagina; "Bel ons" zonder voornaam.
    expect(alles).not.toMatch(/\bRens\b|\bCindy\b|\bSusanne\b/);
    // Geen medische inhoud: geen diagnoses, wel de werkgeverskant.
    expect(alles).not.toMatch(/diagnose/i);
  });

  it("vindt de site bij de Host-header, met of zonder www en poort", () => {
    expect(siteVoorHost("loonsanctiecheck.nl")?.site.slug).toBe("loonsanctiecheck");
    expect(siteVoorHost("WWW.Loonsanctiecheck.nl:443")).toEqual({ site: siteVoorSlug("loonsanctiecheck"), www: true });
    expect(siteVoorHost("verzuimvragen.localhost:3000")?.site.slug).toBe("verzuimvragen");
    expect(siteVoorHost("react2u.nl")).toBeNull();
    expect(siteVoorHost("loonsanctiecheck.nl.evil.com")).toBeNull();
    expect(siteVoorHost(null)).toBeNull();
  });

  it("het hostpatroon in de middleware is hetzelfde als hier, en past op elk domein", () => {
    const tweede = config.matcher[1] as { has: { value: string }[] };
    expect(tweede.has[0].value).toBe(LOSSE_SITE_HOSTS_PATROON);
    const re = new RegExp(`^${LOSSE_SITE_HOSTS_PATROON}$`);
    for (const s of LOSSE_SITES) {
      expect(re.test(s.host)).toBe(true);
      expect(re.test(`www.${s.host}`)).toBe(true);
      expect(re.test(`${s.slug}.localhost`)).toBe(true);
    }
    expect(re.test("react2u.nl")).toBe(false);
  });

  it("next.config laat de doorverwijzingen van react2u.nl niet op de losse sites gelden", () => {
    const tekst = readFileSync("next.config.ts", "utf8");
    expect(tekst).toContain("LOSSE_SITE_HOSTS_PATROON");
  });

  it("zet het interne pad voor Bezoek", () => {
    expect(intern("verzuimvragen")).toBe("/sites/verzuimvragen");
    expect(intern("verzuimvragen", "/privacy")).toBe("/sites/verzuimvragen/privacy");
    expect(metVoorvoegsel("/sites/loonsanctiecheck", "/")).toBe("/sites/loonsanctiecheck");
    expect(metVoorvoegsel("/sites/loonsanctiecheck", "/privacy")).toBe("/sites/loonsanctiecheck/privacy");
    expect(metVoorvoegsel("/sites/loonsanctiecheck", "/sites/loonsanctiecheck/privacy")).toBe("/sites/loonsanctiecheck/privacy");
    expect(metVoorvoegsel("", "/privacy")).toBe("/privacy");
  });

  it("linkt naar de andere vier", () => {
    expect(andereSites("loonsanctiecheck").map((s) => s.slug)).not.toContain("loonsanctiecheck");
    expect(andereSites("loonsanctiecheck")).toHaveLength(4);
    expect(siteUrl(siteVoorSlug("poortwachterwijzer")!, "/privacy")).toBe("https://poortwachterwijzer.nl/privacy");
  });
});
