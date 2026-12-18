import { describe, expect, it } from "vitest";
import type { Antwoorden, DirectieRol, Evaluatie } from "./weekevaluatie";
import {
  directieFeiten, getekendPerWeek, inWeek, logboek, maandVergelijking, opTafel, pijplijnSpiegel, risicos, teamBeeld, terugblik, uitDeMarkt,
  type Lid,
} from "./weekevaluatieDirectie";

const ev = (user_id: string, week: string, antwoorden: Antwoorden): Evaluatie => ({
  id: `${user_id}-${week}`, user_id, week, antwoorden, door: `${user_id}@react2u.test`, created_at: `${week}T10:00:00Z`, updated_at: `${week}T10:00:00Z`,
});

const lid = (rol: DirectieRol, naam: string, per: Record<string, Antwoorden>, gemist: string[] = []): Lid => ({
  user_id: rol === "algemeen_directeur" ? "ad" : "cd",
  naam,
  rol,
  evaluaties: Object.entries(per).map(([w, a]) => ev(rol === "algemeen_directeur" ? "ad" : "cd", w, { vragenset: rol, ...a })),
  gemist,
});

// Q4 2026. Week 44 begint op 26 oktober (laatste week van oktober), week 48 op 23 november (laatste van november).
const W44 = "2026-10-26";
const W45 = "2026-11-02";
const W46 = "2026-11-09";
const W47 = "2026-11-16";
const W48 = "2026-11-23";
const WEKEN = [W44, W45, W46, W47, W48];

describe("uit het systeem", () => {
  it("rekent een tijdstip naar de week in Nederlandse tijd", () => {
    expect(inWeek("2026-11-15T23:30:00Z", W47)).toBe(true); // maandag 00:30 in Nederland
    expect(inWeek("2026-11-22T23:30:00Z", W47)).toBe(false); // maandag 23 november
    expect(inWeek(null, W47)).toBe(false);
  });

  it("geeft de commercieel directeur de verkoop van de week en wat nu openstaat", () => {
    const f = directieFeiten("commercieel_directeur", W47, {
      offertes: [
        { status: "verstuurd", verstuurd_at: "2026-11-17T09:00:00Z", getekend_at: null, bekeken_at: null, geldig_tot: "2026-12-17" },
        { status: "verstuurd", verstuurd_at: "2026-11-02T09:00:00Z", getekend_at: null, bekeken_at: "2026-11-03T09:00:00Z", geldig_tot: "2026-12-02" },
        { status: "verstuurd", verstuurd_at: "2026-09-01T09:00:00Z", getekend_at: null, bekeken_at: null, geldig_tot: "2026-10-01" }, // verlopen
        { status: "getekend", verstuurd_at: "2026-11-10T09:00:00Z", getekend_at: "2026-11-18T14:00:00Z", bekeken_at: null, geldig_tot: null },
      ],
      contracten: [
        { status: "getekend", soort: "basiscontract", getekend_at: "2026-11-19T10:00:00Z" },
        { status: "getekend", soort: "reseller", getekend_at: "2026-11-19T10:00:00Z" },
        { status: "getekend", soort: "basiscontract", getekend_at: "2026-11-05T10:00:00Z" }, // een andere week
      ],
      klanten: [],
      actiepunten: [],
    }, "2026-11-20")!;
    const w = Object.fromEntries(f.map((x) => [x.sleutel, x.waarde]));
    expect(w).toEqual({ verstuurd: 1, getekend: 1, contracten: 1, open: 2 });
    expect(f.find((x) => x.sleutel === "open")!.nu).toBe(true);
    expect(f.map((x) => x.label)).toEqual(["offerte verstuurd", "offerte getekend", "basiscontract getekend", "offertes staan open"]);
  });

  it("geeft de algemeen directeur de klanten en het werk, en het team niets", () => {
    const d = {
      offertes: [],
      contracten: [{ status: "getekend" as const, soort: "basiscontract" as const, getekend_at: "2026-11-16T08:00:00Z" }],
      klanten: [{ status: "inrichten" }, { status: "klant" }, { status: "klant" }],
      actiepunten: [{ gedaan_at: null }, { gedaan_at: "2026-11-01T10:00:00Z" }, { gedaan_at: null }],
    };
    const w = Object.fromEntries(directieFeiten("algemeen_directeur", W47, d)!.map((x) => [x.sleutel, x.waarde]));
    expect(w).toEqual({ nieuw: 1, inrichten: 1, klanten: 2, acties: 2 });
    expect(directieFeiten("team", W47, d)).toBeNull();
  });

  it("telt getekende offertes per week", () => {
    const m = getekendPerWeek(
      [
        { status: "getekend", getekend_at: "2026-11-18T14:00:00Z" },
        { status: "getekend", getekend_at: "2026-11-20T14:00:00Z" },
        { status: "getekend", getekend_at: "2026-11-03T14:00:00Z" },
        { status: "verstuurd", getekend_at: null },
      ],
      WEKEN,
    );
    expect([...m.values()]).toEqual([0, 1, 0, 2, 0]);
  });
});

describe("spiegels", () => {
  it("zet het beeld van de algemeen directeur naast het gemiddelde van het team", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W46]: { teambeeld: 8 }, [W47]: { teambeeld: 7 } });
    const team = [ev("noor", W46, { cijfer: 6 }), ev("sam", W46, { cijfer: 5 }), ev("noor", W47, { cijfer: 7 })];
    expect(teamBeeld(ad, team, [W45, W46, W47])).toEqual([
      { week: W45, beeld: null, team: null, n: 0 },
      { week: W46, beeld: 8, team: 5.5, n: 2 },
      { week: W47, beeld: 7, team: 7, n: 1 },
    ]);
  });

  it("zet het vertrouwen in de pijplijn naast wat er tekende", () => {
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W46]: { pijplijn: 7 } });
    expect(pijplijnSpiegel(cd, new Map([[W46, 2]]), [W46, W47])).toEqual([
      { week: W46, vertrouwen: 7, getekend: 2 },
      { week: W47, vertrouwen: null, getekend: 0 },
    ]);
  });
});

describe("op tafel", () => {
  const leeg = { beeld: [], pijplijn: [], signalen: [] };

  it("zegt wanneer het beeld van het team afwijkt, met naam, week en cijfers", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W47]: { teambeeld: 8 } });
    const p = opTafel({ ...leeg, ad, cd: null, beeld: [{ week: W47, beeld: 8, team: 5.5, n: 3 }] });
    expect(p[0]).toMatchObject({ toon: "let-op", titel: "Beeld van het team wijkt af", wie: "algemeen_directeur" });
    expect(p[0].tekst).toContain("Susanne schatte het team in wk 47 op een 8");
    expect(p[0].tekst).toContain("5,5");
    expect(p[0].tekst).toContain("zwaarder dan het lijkt");
  });

  it("ziet een zakkend vertrouwen in de pijplijn, en veel vertrouwen zonder handtekening", () => {
    const cd = lid("commercieel_directeur", "Cindy Faro", {});
    const zakt = opTafel({ ...leeg, ad: null, cd, pijplijn: [
      { week: W45, vertrouwen: 8, getekend: 1 }, { week: W46, vertrouwen: 6, getekend: 0 }, { week: W47, vertrouwen: 5, getekend: 0 },
    ] });
    expect(zakt.map((x) => x.titel)).toContain("Vertrouwen in de pijplijn zakt");
    expect(zakt.find((x) => x.titel === "Vertrouwen in de pijplijn zakt")!.tekst).toBe("Cindy gaf 8 (wk 45), dan 6 (wk 46), dan 5 (wk 47).");

    const niets = opTafel({ ...leeg, ad: null, cd, pijplijn: [
      { week: W45, vertrouwen: 8, getekend: 0 }, { week: W46, vertrouwen: 8, getekend: 0 }, { week: W47, vertrouwen: 7, getekend: 0 }, { week: W48, vertrouwen: null, getekend: 0 },
    ] });
    expect(niets.map((x) => x.titel)).toContain("Veel vertrouwen, nog niets getekend");

    const goed = opTafel({ ...leeg, ad: null, cd, pijplijn: [{ week: W47, vertrouwen: 7, getekend: 2 }, { week: W48, vertrouwen: 7, getekend: 1 }] });
    expect(goed.find((x) => x.titel === "Er tekent wat")!.toon).toBe("goed");
  });

  it("ziet twee weken brandjes, zorgen over de uitvoering en verkoop die uit de pas loopt", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W46]: { focus: 3, grip: 7 }, [W47]: { focus: 4, grip: 3 }, [W48]: { bezetting: 4 } });
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W47]: { focus: 8, aansluiting: 4 } });
    const p = opTafel({ ...leeg, ad, cd });
    const titels = p.map((x) => x.titel);
    expect(titels).toContain("De brandjes winnen");
    expect(p.find((x) => x.titel === "De brandjes winnen")!.tekst).toBe("Susanne kwam in wk 46 en wk 47 nauwelijks toe aan het eigen werk (3 en 4).");
    // De laatste week met een grip-cijfer telt; W48 heeft er geen.
    expect(titels).toContain("Zorgen over de uitvoering");
    const pas = p.find((x) => x.titel === "Verkoop en uitvoering lopen uit de pas")!;
    expect(pas.tekst).toContain("Cindy gaf in wk 47 een 4");
    expect(pas.tekst).toContain("Susanne gaf in november een 4");
    expect(titels).not.toContain("Het team kan de klanten nauwelijks aan");
  });

  it("ziet wanneer de directie niet op één lijn zit, te weinig ruimte heeft of afspraken niet nakomt", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W48]: { eenlijn: 8, mandaat: 4, afspraken: 7 } });
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W48]: { eenlijn: 4, mandaat: 8, afspraken: 5 } });
    const p = opTafel({ ...leeg, ad, cd });
    expect(p.find((x) => x.titel === "Niet op één lijn")!.tekst).toBe('In november gaf Susanne een 8 en Cindy een 4 voor "we trekken dezelfde kant op".');
    expect(p.filter((x) => x.titel === "Te weinig ruimte om te beslissen").map((x) => x.wie)).toEqual(["algemeen_directeur"]);
    expect(p.filter((x) => x.titel === "Afspraken worden niet nagekomen").map((x) => x.wie)).toEqual(["commercieel_directeur"]);
  });

  it("noemt wat iemand nodig heeft en gemiste weken, en zet de aandachtspunten eerst", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W46]: { nodig: "Oud verzoek" }, [W47]: { focus: 7 }, [W48]: { nodig: "Een besluit over de vacature" } }, [W45]);
    const p = opTafel({ ...leeg, ad, cd: null, signalen: [{ user_id: "ad", week: W48, schalen: ["energie"] }] });
    expect(p[0].titel).toBe("Twee zware weken");
    expect(p.find((x) => x.titel === "Susanne heeft nodig")!.tekst).toBe("Een besluit over de vacature");
    expect(p.find((x) => x.titel === "Susanne miste een week")!.tekst).toBe("Niet ingevuld: wk 45.");
    const tonen = p.map((x) => x.toon);
    expect(tonen).toEqual([...tonen].sort((a, b) => ["let-op", "info", "goed"].indexOf(a) - ["let-op", "info", "goed"].indexOf(b)));
  });

  it("zegt rustig dat er niets opvalt, en niets zonder evaluaties", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W47]: { focus: 8, grip: 8, teambeeld: 7 } });
    const p = opTafel({ ...leeg, ad, cd: null, beeld: [{ week: W47, beeld: 7, team: 7.2, n: 4 }] });
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ toon: "goed", titel: "Niets wat opvalt" });
    expect(opTafel({ ...leeg, ad: lid("algemeen_directeur", "Susanne", {}), cd: null })).toEqual([]);
  });
});

describe("logboek, markt en terugblik", () => {
  it("zet per week de teksten van beide directeuren naast elkaar, nieuwste eerst, zonder lege weken", () => {
    const ad = lid("algemeen_directeur", "Susanne", { [W45]: { besluit: "Planning per regio" }, [W46]: { focus: 6 } });
    const cd = lid("commercieel_directeur", "Cindy", { [W47]: { deal: "Bouwbedrijf", markt: "Prijs" } });
    const log = logboek(ad, cd, WEKEN);
    expect(log.map((w) => w.week)).toEqual([W47, W45]);
    expect(log[0].ad).toBeNull();
    expect(log[0].cd?.deal).toBe("Bouwbedrijf");
  });

  it("telt wat er in de markt gehoord is", () => {
    const cd = lid("commercieel_directeur", "Cindy", {
      [W46]: { markt: "Te duur", markt_themas: ["prijs"] },
      [W47]: { markt: "Contract loopt tot juli", markt_themas: ["prijs", "contract"] },
    });
    const m = uitDeMarkt(cd);
    expect(m.themas.map((t) => [t.sleutel, t.aantal])).toEqual([["prijs", 2], ["contract", 1]]);
    expect(m.zinnen[0]).toEqual({ week: W47, tekst: "Contract loopt tot juli" });
    expect(uitDeMarkt(null)).toEqual({ themas: [], zinnen: [] });
  });

  it("zet de maandstellingen van beide directeuren naast elkaar", () => {
    const ad = lid("algemeen_directeur", "Susanne", { [W44]: { eenlijn: 7, bezetting: 6 }, [W48]: { eenlijn: 8 } });
    const cd = lid("commercieel_directeur", "Cindy", { [W48]: { eenlijn: 5, aanbod: 9 } });
    const m = maandVergelijking(ad, cd, { jaar: 2026, kwartaal: 4 });
    expect(m.maanden).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(m.rijen.map((r) => r.sleutel)).toEqual(["trots", "eenlijn", "mandaat", "aanhetbedrijf", "afspraken", "bezetting", "aanbod"]);
    const rij = (s: string) => m.rijen.find((r) => r.sleutel === s)!;
    expect(rij("eenlijn").ad).toEqual([7, 8, null]);
    expect(rij("eenlijn").cd).toEqual([null, 5, null]);
    expect(rij("bezetting").cd).toBeNull();
    expect(rij("aanbod").ad).toBeNull();
    expect(rij("aanbod").cd).toEqual([null, 9, null]);
  });

  it("vindt de terugblik van het kwartaal en telt de risico's van beiden", () => {
    const W53 = "2026-12-28";
    const ad = lid("algemeen_directeur", "Susanne", { [W53]: { koers: 6, risico: "Bezetting", risico_themas: ["bezetting", "klanten"] } });
    const cd = lid("commercieel_directeur", "Cindy", { [W53]: { koers: 8, risico_themas: ["klanten"] }, [W47]: { risico_themas: ["regels"] } });
    expect(terugblik(ad)?.koers).toBe(6);
    expect(terugblik(null)).toBeNull();
    expect(risicos(ad, cd).map((r) => [r.sleutel, r.aantal])).toEqual([["klanten", 2], ["bezetting", 1]]);
  });
});
