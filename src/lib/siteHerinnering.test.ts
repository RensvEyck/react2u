import { describe, expect, it } from "vitest";
import { isoDatum } from "./poortwachter";
import { bevestigTekst, controleer, eindigtOp, herinneringTekst, komend, komendeMails, momenten, overHoeLang, teVersturen, watJeKrijgt, type Herinnering } from "./siteHerinnering";

const dag = (iso: string) => new Date(`${iso}T12:00:00Z`);
const PW: Herinnering = { site: "poortwachterwijzer", datum: "2026-11-02", maanden: null };
const OV: Herinnering = { site: "arbodienstoverstappen", datum: "2027-12-31", maanden: 3 };

describe("momenten", () => {
  it("poortwachterwijzer: een week voor elke termijn, zonder de evaluatie elke zes weken", () => {
    const lijst = momenten(PW);
    expect(lijst.map((m) => m.sleutel)).toEqual([
      "ziekmelding", "probleemanalyse", "plan-van-aanpak", "42-weken", "eerstejaarsevaluatie",
      "tweede-spoor", "wia-brief", "eindevaluatie", "wia-aanvraag", "einde-loondoorbetaling",
    ]);
    const pa = lijst.find((m) => m.sleutel === "probleemanalyse")!;
    expect(isoDatum(pa.termijn)).toBe("2026-12-13");
    expect(isoDatum(pa.op)).toBe("2026-12-06");
    expect(lijst.find((m) => m.sleutel === "wia-brief")!.aard).toBe("rond");
  });

  it("arbodienstoverstappen: een maand en een week voor de opzegdatum", () => {
    const lijst = momenten(OV);
    expect(lijst.map((m) => [m.sleutel, isoDatum(m.op), isoDatum(m.termijn)])).toEqual([
      ["maand", "2027-08-31", "2027-09-30"],
      ["week", "2027-09-23", "2027-09-30"],
    ]);
  });

  it("een ongeldige datum of termijn geeft niets", () => {
    expect(momenten({ ...PW, datum: "2026-13-40" })).toEqual([]);
    expect(momenten({ ...OV, maanden: null })).toEqual([]);
    expect(eindigtOp({ ...PW, datum: "x" })).toBeNull();
  });

  it("eindigt op de laatste termijn", () => {
    expect(isoDatum(eindigtOp(PW)!)).toBe("2028-10-29");
    expect(isoDatum(eindigtOp(OV)!)).toBe("2027-09-30");
  });
});

describe("teVersturen", () => {
  it("stuurt op de dag zelf, niet eerder", () => {
    expect(teVersturen(PW, ["ziekmelding"], dag("2026-12-05")).sturen).toEqual([]);
    expect(teVersturen(PW, ["ziekmelding"], dag("2026-12-06")).sturen.map((m) => m.sleutel)).toEqual(["probleemanalyse"]);
  });

  it("haalt een gemiste ochtend in tot en met de termijn, en stuurt niets twee keer", () => {
    expect(teVersturen(PW, ["ziekmelding"], dag("2026-12-13")).sturen.map((m) => m.sleutel)).toEqual(["probleemanalyse"]);
    expect(teVersturen(PW, ["ziekmelding"], dag("2026-12-14")).sturen).toEqual([]);
    expect(teVersturen(PW, ["ziekmelding", "probleemanalyse"], dag("2026-12-08")).sturen).toEqual([]);
  });

  it("wie zich aanmeldt op de eerste ziektedag krijgt de eerste meteen", () => {
    expect(teVersturen(PW, [], dag("2026-11-02")).sturen.map((m) => m.sleutel)).toEqual(["ziekmelding"]);
  });

  it("arbodienstoverstappen: binnen de laatste week alleen de laatste mail, allebei afgevinkt", () => {
    const u = teVersturen(OV, [], dag("2027-09-25"));
    expect(u.sturen.map((m) => m.sleutel)).toEqual(["week"]);
    expect(u.afvinken).toEqual(["maand", "week"]);
    expect(teVersturen(OV, [], dag("2027-08-31")).sturen.map((m) => m.sleutel)).toEqual(["maand"]);
    expect(teVersturen(OV, ["maand"], dag("2027-09-10")).sturen).toEqual([]);
    expect(teVersturen(OV, ["maand"], dag("2027-09-23")).sturen.map((m) => m.sleutel)).toEqual(["week"]);
    expect(teVersturen(OV, [], dag("2027-10-01")).sturen).toEqual([]);
  });
});

describe("komend", () => {
  it("laat weg wat voorbij is en wat al verstuurd is", () => {
    expect(komend(PW, ["probleemanalyse"], dag("2026-12-01")).map((m) => m.sleutel).slice(0, 2)).toEqual(["plan-van-aanpak", "42-weken"]);
    expect(komend(OV, [], dag("2027-10-01"))).toEqual([]);
  });
});

describe("komendeMails", () => {
  it("poortwachterwijzer: één mail per termijn; wat binnen de week valt, gaat meteen", () => {
    const lijst = komendeMails(PW, [], dag("2026-12-08"));
    expect(lijst).toHaveLength(komend(PW, [], dag("2026-12-08")).length);
    expect(lijst[0]).toMatchObject({ meteen: true, moment: { sleutel: "probleemanalyse" } });
    expect(lijst[1]).toMatchObject({ meteen: false, moment: { sleutel: "plan-van-aanpak" } });
  });

  it("arbodienstoverstappen: ruim vooraf twee mails, binnen de maand eerst één meteen, binnen de week nog één", () => {
    expect(komendeMails(OV, [], dag("2027-06-01")).map((x) => [x.moment.sleutel, x.meteen])).toEqual([["maand", false], ["week", false]]);
    expect(komendeMails(OV, [], dag("2027-09-10")).map((x) => [x.moment.sleutel, x.meteen])).toEqual([["maand", true], ["week", false]]);
    // Binnen de week horen beide mails bij dezelfde termijn: dan gaat alleen de laatste.
    expect(komendeMails(OV, [], dag("2027-09-25")).map((x) => [x.moment.sleutel, x.meteen])).toEqual([["week", true]]);
    expect(komendeMails(OV, ["maand", "week"], dag("2027-09-25"))).toEqual([]);
    expect(komendeMails(OV, [], dag("2027-10-01"))).toEqual([]);
  });

  it("belooft wat de dagelijkse ronde ook echt stuurt", () => {
    for (const [h, v] of [[PW, "2026-12-08"], [OV, "2027-09-10"], [OV, "2027-09-25"]] as const) {
      expect(komendeMails(h, [], dag(v)).filter((x) => x.meteen).map((x) => x.moment.sleutel)).toEqual(teVersturen(h, [], dag(v)).sturen.map((m) => m.sleutel));
    }
  });
});

it("zet UWV niet in kleine letters in de mail", () => {
  const m = momenten(PW).find((x) => x.sleutel === "einde-loondoorbetaling")!;
  expect(herinneringTekst(PW, m, m.op, "poortwachterwijzer.nl", "085 620 58 00").alineas[0]).toContain("Aan zet: UWV.");
});

describe("controleer", () => {
  const vandaag = dag("2026-12-14");
  it("neemt een geldige aanmelding aan", () => {
    const u = controleer("poortwachterwijzer", "2026-11-02", "", vandaag);
    expect(u.ok && u.h).toEqual(PW);
    expect(u.ok && isoDatum(u.eindigt)).toBe("2028-10-29");
    const o = controleer("arbodienstoverstappen", "2027-12-31", "3", vandaag);
    expect(o.ok && o.h).toEqual(OV);
  });
  it("weigert een andere site, een lege of onmogelijke datum en een vreemde termijn", () => {
    expect(controleer("loonsanctiecheck", "2026-11-02", "", vandaag).ok).toBe(false);
    expect(controleer("poortwachterwijzer", "", "", vandaag)).toEqual({ ok: false, fout: "Vul eerst de eerste ziektedag in." });
    expect(controleer("poortwachterwijzer", "2027-02-01", "", vandaag)).toEqual({ ok: false, fout: "De eerste ziektedag ligt in de toekomst." });
    expect(controleer("poortwachterwijzer", "2023-01-01", "", vandaag).ok).toBe(false);
    expect(controleer("arbodienstoverstappen", "2027-12-31", "0", vandaag).ok).toBe(false);
    expect(controleer("arbodienstoverstappen", "2027-12-31", "2.5", vandaag).ok).toBe(false);
    expect(controleer("arbodienstoverstappen", "2026-12-31", "3", vandaag).ok).toBe(false);
    expect(controleer("arbodienstoverstappen", "2040-12-31", "3", vandaag).ok).toBe(false);
  });
});

describe("de teksten", () => {
  it("zegt over hoe lang", () => {
    const t = dag("2026-12-13");
    expect(overHoeLang(dag("2026-12-06"), t)).toBe("Over een week");
    expect(overHoeLang(dag("2026-12-10"), t)).toBe("Over 3 dagen");
    expect(overHoeLang(dag("2026-12-12"), t)).toBe("Morgen");
    expect(overHoeLang(t, t)).toBe("Vandaag");
    expect(overHoeLang(dag("2027-08-31"), dag("2027-09-30"))).toBe("Over een maand");
  });

  it("zegt wat je aanzet", () => {
    expect(watJeKrijgt(PW)).toBe("Een mail een week voor elke poortwachtertermijn, gerekend vanaf de eerste ziektedag 2 november 2026.");
    expect(watJeKrijgt(OV)).toBe("Een mail een maand en een week voor de uiterste opzegdatum, 30 september 2027.");
  });

  it("de bevestiging noemt de site en belooft niets voor de klik", () => {
    const t = bevestigTekst(PW, "poortwachterwijzer.nl");
    expect(t.onderwerp).toBe("Bevestig je herinnering van poortwachterwijzer.nl");
    expect(t.alineas.join(" ")).toContain("Zonder die klik sturen we niets.");
  });

  it("poortwachterwijzer: de termijn, wie aan zet is en het nummer van React2u", () => {
    const m = momenten(PW).find((x) => x.sleutel === "probleemanalyse")!;
    const t = herinneringTekst(PW, m, dag("2026-12-06"), "poortwachterwijzer.nl", "085 620 58 00");
    expect(t.onderwerp).toBe("Over een week: Probleemanalyse");
    expect(t.boven).toBe("Wet verbetering poortwachter, week 6");
    expect(t.kop).toBe("Probleemanalyse, uiterlijk zondag 13 december 2026");
    expect(t.alineas).toHaveLength(1);
    expect(t.alineas[0]).toContain("Aan zet: bedrijfsarts.");
    expect(t.knop.pad).toBe("/?datum=2026-11-02#termijnen");
    expect(t.hulp.tekst).toContain("085 620 58 00");
    expect(t.waarom).toContain("eerste ziektedag 2 november 2026");
  });

  it("poortwachterwijzer: vanaf het plan van aanpak de zin over de evaluatie", () => {
    const m = momenten(PW).find((x) => x.sleutel === "42-weken")!;
    const t = herinneringTekst(PW, m, m.op, "poortwachterwijzer.nl", "085 620 58 00");
    expect(t.alineas[1]).toContain("elke zes weken");
  });

  it("arbodienstoverstappen: de opzegdatum, het contract en wat React2u doet", () => {
    const [maand] = momenten(OV);
    const t = herinneringTekst(OV, maand, maand.op, "arbodienstoverstappen.nl", "085 620 58 00");
    expect(t.onderwerp).toBe("Over een maand: zeg je arbodienst op");
    expect(t.kop).toBe("Zeg uiterlijk donderdag 30 september 2027 op");
    expect(t.alineas[0]).toContain("Je contract loopt tot 31 december 2027, met een opzegtermijn van 3 maanden.");
    expect(t.knop.pad).toBe("/#brief");
    expect(t.hulp.kop).toBe("Nog geen nieuwe arbodienst?");
  });
});
