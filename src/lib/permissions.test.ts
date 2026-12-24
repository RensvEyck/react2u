import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, firstAllowedPath, isMijnReact2u, kanWisselen, metAfgeleideRechten, permissionForPath, zichtbareRechten, type Permission } from "./permissions";

const werknemer: Permission[] = ["weekevaluatie", "overleg"];
const beheerder: Permission[] = ["postvak", "bellijst", "paginas", "weekevaluatie", "overleg"];
const redacteur: Permission[] = ["paginas", "blog", "vacatures", "media", "seo"];

describe("Mijn React2u en Beheer", () => {
  it("geeft een werknemer altijd Mijn React2u, zonder wisselknop", () => {
    expect(isMijnReact2u(werknemer)).toBe(true);
    expect(kanWisselen(werknemer)).toBe(false);
  });

  it("laat wie beheerrechten en een recht uit het portaal heeft wisselen", () => {
    expect(isMijnReact2u(beheerder)).toBe(false);
    expect(kanWisselen(beheerder)).toBe(true);
    expect(kanWisselen(ALL_PERMISSIONS)).toBe(true);
  });

  it("laat wie niets uit het portaal heeft niet wisselen", () => {
    expect(kanWisselen(redacteur)).toBe(false);
  });

  it("toont in Mijn React2u alleen de rechten van het portaal", () => {
    expect(zichtbareRechten(beheerder, true)).toEqual(["weekevaluatie", "overleg"]);
    expect(isMijnReact2u(zichtbareRechten(ALL_PERMISSIONS, true))).toBe(true);
    expect(zichtbareRechten(beheerder, false)).toEqual(beheerder);
  });
});

describe("Documenten als eigen recht", () => {
  const casemanager: Permission[] = ["weekevaluatie", "overleg", "ideeen", "waarneming", "documenten"];

  it("hangt alle documentsoorten aan het recht documenten", () => {
    for (const pad of ["/admin/documenten", "/admin/documenten/evaluaties/nieuw", "/admin/offertes/sjablonen", "/admin/contracten/x", "/admin/onboarding/werknemers", "/admin/brochures", "/admin/offertevoorbeeld/x/pdf", "/admin/contractvoorbeeld/x", "/admin/onboardingvoorbeeld/x", "/admin/evaluatievoorbeeld/x"]) {
      expect(permissionForPath(pad)).toBe("documenten");
    }
  });

  it("laat sales bij sales: bellijst, klantenbord, klanten en partners vragen de bellijst", () => {
    for (const pad of ["/admin/bellijst", "/admin/klantenbord", "/admin/acquisitie", "/admin/klanten/x", "/admin/partners", "/admin/verkoop"]) {
      expect(permissionForPath(pad)).toBe("bellijst");
    }
  });

  it("houdt een casemanager met documenten in Mijn React2u", () => {
    expect(isMijnReact2u(casemanager)).toBe(true);
    expect(kanWisselen(casemanager)).toBe(false);
  });

  it("geeft wie de bellijst heeft ook de documenten, en niet andersom", () => {
    expect(metAfgeleideRechten(["bellijst", "vacatures"])).toEqual(["bellijst", "vacatures", "documenten"]);
    expect(metAfgeleideRechten(casemanager)).not.toContain("bellijst");
  });

  it("stuurt wie alleen documenten heeft naar de ene ingang", () => {
    expect(firstAllowedPath(["documenten"])).toBe("/admin/documenten");
  });
});
