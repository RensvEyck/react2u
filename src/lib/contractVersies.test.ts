import { describe, expect, it } from "vitest";
import { CONTRACT_NOVEMBER_2026, CONTRACT_STANDAARD, CONTRACT_VERSIE, heeftWijzigingsbeding, wijzigingsbeding } from "./contractTekst";
import type { Contract, GetekendContract } from "./contracten";
import {
  aankondigbaar, actieveVersies, bedingArtikel, controleerVanaf, geldendeTekst, geldendeVersie, komendeVersies, opsomming, standaardToelichting, standaardVanaf,
  versieOntvanger, versiePdfNaam, versieStand, wijzigingen, wijzigingenZin, type ContractVersie,
} from "./contractVersies";

const inhoud = (tekst: string, versie: string | null): GetekendContract => ({
  nummer: "C2026-0004", bedrijf: "Bakkerij Jansen", contactpersoon: null, opdrachtnemer: {}, opdrachtgever: {}, offerte_kenmerk: null,
  ingangsdatum: "2026-12-01", einddatum: "2027-11-30", tekst, tekst_versie: versie, aanvullend: null,
  afzender_naam: null, afzender_functie: null, afzender_email: null, verstuurd_at: null,
  getekend_naam: "Marieke Jansen", getekend_functie: "directeur", getekend_email: "marieke@jansen.test", getekend_plaats: "Eindhoven", getekend_at: "2026-11-04T09:12:33Z",
});
const getekend = (tekst: string, versie: string | null): Pick<Contract, "status" | "soort" | "getekend_inhoud"> => ({ status: "getekend", soort: "basiscontract", getekend_inhoud: inhoud(tekst, versie) });
const versie = (v: Partial<ContractVersie>): ContractVersie => ({
  id: "v1", contract_id: "c1", tekst: CONTRACT_STANDAARD, tekst_versie: CONTRACT_VERSIE, hash: "a".repeat(64), vanaf: "2027-02-01", toelichting: null, wettelijk: false,
  aangekondigd_at: "2027-01-01T10:00:00Z", aangekondigd_door: "sales@react2u.nl", aan: "marieke@jansen.test", ingetrokken_at: null, ingetrokken_door: null, ...v,
});

describe("het wijzigingsbeding", () => {
  it("staat in 8.4 van de decembertekst en niet in de novembertekst", () => {
    expect(wijzigingsbeding(CONTRACT_STANDAARD)).toBe("8.4");
    expect(heeftWijzigingsbeding(CONTRACT_NOVEMBER_2026)).toBe(false);
    expect(bedingArtikel(CONTRACT_STANDAARD)).toBe("artikel 8.4");
  });
});

describe("wat kan worden aangekondigd", () => {
  it("een getekend basiscontract met een oudere tekst die het beding heeft", () => {
    // Een toekomstige standaard: de huidige tekst als 'eerdere' versie.
    const oud = getekend(CONTRACT_STANDAARD, CONTRACT_VERSIE);
    expect(aankondigbaar(oud, [])).toBe("actueel");
    expect(aankondigbaar(getekend(CONTRACT_NOVEMBER_2026, "november 2026"), [])).toBe("geen-beding");
    expect(aankondigbaar(getekend(`${CONTRACT_STANDAARD}\n\n8.5. Iets extra.`, null), [])).toBe("aangepast");
    expect(aankondigbaar({ status: "verstuurd", soort: "basiscontract", getekend_inhoud: null }, [])).toBe("niet-getekend");
    expect(aankondigbaar({ ...oud, soort: "reseller" }, [])).toBe("reseller");
  });

  it("telt de laatste aankondiging als de tekst van het contract", () => {
    const nov = getekend(CONTRACT_NOVEMBER_2026, "november 2026");
    // Had november het beding gehad, dan was december al aangekondigd: dan niet nog eens.
    expect(aankondigbaar(nov, [versie({ tekst_versie: CONTRACT_VERSIE })])).toBe("al-aangekondigd");
    // Een ingetrokken aankondiging telt niet.
    expect(aankondigbaar(nov, [versie({ tekst_versie: CONTRACT_VERSIE, ingetrokken_at: "2027-01-02T10:00:00Z" })])).toBe("geen-beding");
    // Precies de huidige standaardtekst, met een ander etiket: ook al aangekondigd.
    const dec = getekend(CONTRACT_STANDAARD, CONTRACT_VERSIE);
    expect(aankondigbaar(dec, [versie({ tekst_versie: "maart 2027", tekst: CONTRACT_STANDAARD })])).toBe("al-aangekondigd");
    // Een aangekondigde oudere tekst dan de standaard: de standaard mag erachteraan.
    expect(aankondigbaar(dec, [versie({ tekst_versie: "oud etiket", tekst: `${CONTRACT_STANDAARD}\n\n8.5. Iets.` })])).toBe("ja");
  });

  it("mailt naar het bevestigde adres van wie tekende, anders dat van het contract", () => {
    expect(versieOntvanger({ email: "info@jansen.test", getekend_email: "Marieke@Jansen.test " })).toBe("marieke@jansen.test");
    expect(versieOntvanger({ email: "info@jansen.test", getekend_email: null })).toBe("info@jansen.test");
    expect(versieOntvanger({ email: null, getekend_email: null })).toBeNull();
  });
});

describe("welke tekst geldt", () => {
  const v1 = versie({ id: "v1", tekst_versie: "maart 2027", vanaf: "2027-04-01", aangekondigd_at: "2027-03-01T10:00:00Z" });
  const v2 = versie({ id: "v2", tekst_versie: "september 2027", vanaf: "2027-10-01", aangekondigd_at: "2027-08-30T10:00:00Z" });
  const weg = versie({ id: "v0", tekst_versie: "februari 2027", vanaf: "2027-03-15", aangekondigd_at: "2027-02-10T10:00:00Z", ingetrokken_at: "2027-02-12T10:00:00Z" });

  it("sorteert op ingangsdatum en laat ingetrokken aankondigingen weg", () => {
    expect(actieveVersies([v2, weg, v1]).map((v) => v.id)).toEqual(["v1", "v2"]);
  });

  it("de laatste die is ingegaan, anders de getekende tekst", () => {
    expect(geldendeVersie([v1, v2], "2027-03-31")).toBeNull();
    expect(geldendeVersie([v1, v2], "2027-04-01")?.id).toBe("v1");
    expect(geldendeVersie([v1, v2], "2027-12-01")?.id).toBe("v2");
    expect(komendeVersies([v1, v2], "2027-04-01").map((v) => v.id)).toEqual(["v2"]);
    const i = inhoud(CONTRACT_STANDAARD, CONTRACT_VERSIE);
    expect(geldendeTekst(i, [v1, v2], "2027-01-01")).toEqual({ tekst: CONTRACT_STANDAARD, tekst_versie: CONTRACT_VERSIE, vanaf: null });
    expect(geldendeTekst(i, [v1, v2], "2027-05-01").tekst_versie).toBe("maart 2027");
  });

  it("kent per aankondiging de stand", () => {
    expect(versieStand(v1, [v1, v2], "2027-03-01")).toBe("komt");
    expect(versieStand(v1, [v1, v2], "2027-05-01")).toBe("geldt");
    expect(versieStand(v1, [v1, v2], "2027-10-01")).toBe("vervangen");
    expect(versieStand(weg, [weg, v1], "2027-05-01")).toBe("ingetrokken");
  });
});

describe("de ingangsdatum", () => {
  it("is standaard 30 dagen na vandaag, eerder alleen als de wet dat eist", () => {
    expect(standaardVanaf("2027-01-01")).toBe("2027-01-31");
    expect(controleerVanaf("2027-01-31", false, "2027-01-01")).toBeNull();
    expect(controleerVanaf("2027-01-30", false, "2027-01-01")).toContain("op zijn vroegst 31 januari 2027");
    expect(controleerVanaf("2027-01-15", true, "2027-01-01")).toBeNull();
    expect(controleerVanaf("2027-01-01", true, "2027-01-01")).toBe("De ingangsdatum moet na vandaag liggen.");
    expect(controleerVanaf("", false, "2027-01-01")).toBe("Vul een ingangsdatum in.");
  });
});

describe("wat er verandert", () => {
  it("ziet per onderdeel wat anders, nieuw of vervallen is", () => {
    const w = wijzigingen(CONTRACT_NOVEMBER_2026, CONTRACT_STANDAARD);
    expect(w.gewijzigd).toContain("overweging B");
    expect(w.gewijzigd).toContain("4.3");
    expect(w.gewijzigd).toContain("5.3.6");
    expect(w.nieuw).toEqual(["8.4"]);
    expect(w.verwijderd).toEqual([]);
    expect(wijzigingen(CONTRACT_STANDAARD, CONTRACT_STANDAARD)).toEqual({ gewijzigd: [], nieuw: [], verwijderd: [] });
    expect(wijzigingenZin({ gewijzigd: ["overweging B", "4.3"], nieuw: ["8.4"], verwijderd: ["artikel 9"] })).toBe("Gewijzigd: overweging B en 4.3. Nieuw: 8.4. Vervallen: de titel van artikel 9.");
    expect(wijzigingenZin({ gewijzigd: [], nieuw: [], verwijderd: [] })).toBe("");
    expect(opsomming(["a"])).toBe("a");
    expect(opsomming(["a", "b", "c"])).toBe("a, b en c");
  });

  it("heeft een toelichting per versie, en anders een algemene zin met de onderdelen", () => {
    expect(standaardToelichting(CONTRACT_VERSIE, wijzigingen(CONTRACT_NOVEMBER_2026, CONTRACT_STANDAARD))).toContain("artikel 14 van de Arbeidsomstandighedenwet");
    const t = standaardToelichting("maart 2027", { gewijzigd: ["2.1"], nieuw: [], verwijderd: [] });
    expect(t).toContain("Gewijzigd: 2.1.");
    expect(t).toContain("De looptijd, de tarieven en de opzegtermijn veranderen niet.");
  });

  it("noemt de pdf naar contract en versie", () => {
    expect(versiePdfNaam({ nummer: "C2026-0004", bedrijf: "Bakkerij Jansen / Zonen" }, "maart 2027")).toBe("Basiscontract C2026-0004 Bakkerij Jansen Zonen (tekst maart 2027).pdf");
  });
});
