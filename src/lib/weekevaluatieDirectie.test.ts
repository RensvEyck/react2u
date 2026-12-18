import { describe, expect, it } from "vitest";
import type { Antwoorden, DirectieRol, Evaluatie } from "./weekevaluatie";
import {
  directieFeiten, inWeek, logboek, maandVergelijking, nieuwPerWeek, opTafel, prognoseSpiegel, prognoseWeken, risicos, teamBeeld, terugblik, uitDeMarkt,
  weekdoelen, weekdoelTelling, weekdoelZin, type Lid, type PrognosePunt,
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

  it("telt nieuwe klanten per week: getekende basiscontracten, geen resellers", () => {
    const m = nieuwPerWeek(
      [
        { status: "getekend", soort: "basiscontract", getekend_at: "2026-11-18T14:00:00Z" },
        { status: "getekend", soort: "basiscontract", getekend_at: "2026-11-20T14:00:00Z" },
        { status: "getekend", soort: "basiscontract", getekend_at: "2026-11-03T14:00:00Z" },
        { status: "getekend", soort: "reseller", getekend_at: "2026-11-19T14:00:00Z" },
        { status: "verstuurd", soort: "basiscontract", getekend_at: null },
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

  it("zet de verwachting en wat het team kan naast wat er in de vier weken erna tekende", () => {
    expect(prognoseWeken(W44)).toEqual([W45, W46, W47, W48]);
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W44]: { capaciteit: 3 }, [W46]: { capaciteit: 2 } });
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W44]: { prognose: 5 }, [W46]: { prognose: 0 } });
    // Een nieuwe klant in W45, twee in W47, een in W49 (na het kwartaalstuk van deze test).
    const nieuw = new Map([[W45, 1], [W46, 0], [W47, 2], [W48, 0], ["2026-11-30", 1], ["2026-12-07", 0]]);
    // Woensdag 2 december: week 49 loopt. De vier weken na W44 (W45-W48) zijn om; na W46 (W47-W50) nog niet.
    expect(prognoseSpiegel(ad, cd, nieuw, [W44, W45, W46], "2026-12-02")).toEqual([
      { week: W44, verwacht: 5, kan: 3, getekend: 3, compleet: true },
      { week: W45, verwacht: null, kan: null, getekend: 3, compleet: false },
      { week: W46, verwacht: 0, kan: 2, getekend: 3, compleet: false },
    ]);
    // Zonder directie alleen de werkelijkheid.
    expect(prognoseSpiegel(null, null, nieuw, [W44], "2026-12-02")[0]).toEqual({ week: W44, verwacht: null, kan: null, getekend: 3, compleet: true });
  });
});

describe("weekdoelen", () => {
  it("zet elk weekdoel naast wat de week erna zei, en telt ze", () => {
    const cd = lid("commercieel_directeur", "Cindy", {
      [W45]: { weekdoel: "Drie offertes nabellen" },
      [W46]: { weekdoel_stand: ["gehaald"], weekdoel_terug: "Alle drie gebeld", weekdoel: "Bouwbedrijf tekent" },
      [W47]: { weekdoel_stand: ["niet"], weekdoel: "Twee demo's" },
      [W48]: { weekdoel_stand: ["deels"] },
    });
    const l = weekdoelen(cd);
    expect(l).toEqual([
      { week: W45, doel: "Drie offertes nabellen", stand: "gehaald", terug: "Alle drie gebeld" },
      { week: W46, doel: "Bouwbedrijf tekent", stand: "niet", terug: null },
      { week: W47, doel: "Twee demo's", stand: "deels", terug: null },
    ]);
    expect(weekdoelZin(weekdoelTelling(l))).toBe("1 gehaald · 1 deels · 1 niet");
    expect(weekdoelZin(weekdoelTelling([{ week: W48, doel: "x", stand: null, terug: null }]))).toBeNull();
    expect(weekdoelen(null)).toEqual([]);
  });
});

describe("op tafel", () => {
  const leeg = { beeld: [], prognose: [] as PrognosePunt[] };
  const punt = (week: string, verwacht: number | null, kan: number | null, getekend: number, compleet = true): PrognosePunt => ({ week, verwacht, kan, getekend, compleet });

  it("zet wat aandacht vraagt bovenaan, zonder aparte punten voor de bestuurder", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W46]: { levering: 7 }, [W47]: { levering: 7 } });
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W46]: { pijplijn: 7 }, [W47]: { pijplijn: 8 } });
    const p = opTafel({ ...leeg, ad, cd, beeld: [{ week: W47, beeld: 8, team: 5, n: 3 }] });
    expect(p[0]).toMatchObject({ toon: "let-op", titel: "Beeld van het team wijkt af", wie: "algemeen_directeur", week: W47 });
    expect(p.some((x) => x.titel.startsWith("Voor de bestuurder"))).toBe(false);
  });

  it("zegt wanneer het beeld van het team afwijkt, met naam, week en cijfers", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W47]: { teambeeld: 8 } });
    const p = opTafel({ ...leeg, ad, cd: null, beeld: [{ week: W47, beeld: 8, team: 5.5, n: 3 }] });
    expect(p[0]).toMatchObject({ toon: "let-op", titel: "Beeld van het team wijkt af", wie: "algemeen_directeur" });
    expect(p[0].tekst).toContain("Susanne schatte het team in wk 47 op een 8");
    expect(p[0].tekst).toContain("5,5");
    expect(p[0].tekst).toContain("zwaarder dan het lijkt");
  });

  it("zet de prognose naast de startcapaciteit van de uitvoering", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", {});
    const cd = lid("commercieel_directeur", "Cindy Faro", {});
    const meer = opTafel({ ...leeg, ad, cd, prognose: [punt(W46, 2, 4, 0, false), punt(W47, 6, 3, 0, false), punt(W48, null, 3, 0, false)] });
    expect(meer.find((x) => x.titel === "De prognose ligt boven de startcapaciteit")!.tekst).toBe(
      "Cindy verwacht in de vier weken na wk 47 6 nieuwe klanten; volgens Susanne kan de uitvoering er 3 verantwoord starten.",
    );
    const ruimte = opTafel({ ...leeg, ad, cd, prognose: [punt(W47, 1, 4, 0, false)] });
    expect(ruimte.find((x) => x.titel === "Ruimte voor meer klanten")!.toon).toBe("info");
    const past = opTafel({ ...leeg, ad, cd, prognose: [punt(W47, 3, 4, 0, false)] });
    expect(past.map((x) => x.titel)).toEqual([]);
  });

  it("toetst de prognose pas als de vier weken erna om zijn", () => {
    const cd = lid("commercieel_directeur", "Cindy Faro", {});
    const titels = (prognose: PrognosePunt[]) => opTafel({ ...leeg, ad: null, cd, prognose }).map((x) => x.titel);
    const hoog = opTafel({ ...leeg, ad: null, cd, prognose: [punt(W44, 5, null, 2), punt(W45, 4, null, 1), punt(W46, 9, null, 0, false)] });
    expect(hoog[0]).toMatchObject({ toon: "let-op", titel: "De prognose ligt steeds te hoog" });
    expect(hoog[0].tekst).toBe("Cindy verwachtte in wk 44 5 nieuwe klanten, er tekenden er 2; in wk 45 4 nieuwe klanten, er tekenden er 1.");
    expect(titels([punt(W44, 1, null, 4), punt(W45, 0, null, 2)])).toContain("Er tekent meer dan verwacht");
    expect(titels([punt(W44, 1, null, 4), punt(W45, 3, null, 2)])).toContain("De prognose klopte");
    expect(titels([punt(W45, 1, null, 1), punt(W46, 1, null, 4)])).toContain("Prognose en werkelijkheid");
    // Nog niet om: niets te toetsen.
    expect(titels([punt(W47, 9, null, 0, false)])).toEqual([]);
  });

  it("legt elke 5 of lager op tafel voor wat een directeur bestuurt, met de maatregel erbij", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", {
      [W46]: { levering: 7, omzet: 4, omzet_wat: "Oud", weekdoel: "a" },
      [W47]: { levering: 5, omzet: 7, levering_wat: "Twee rapportages  te laat; de casemanager rondt ze maandag af", weekdoel: "b" },
      [W48]: { teambeeld: 6, weekdoel: "c" },
    });
    const cd = lid("commercieel_directeur", "Cindy Faro", {
      [W47]: { pijplijn: 4, klantbehoud: 3, aansluiting: 4, pijplijn_wat: "Zeven offertes staan open", klantbehoud_wat: "Transportgroep twijfelt", aansluiting_wat: "Start binnen een week beloofd", weekdoel: "d" },
      [W48]: { pijplijn: 6, klantbehoud: 5, aansluiting: 8, weekdoel: "e" },
    });
    const p = opTafel({ ...leeg, ad, cd });
    const titels = p.map((x) => x.titel);
    // De laatste week met een cijfer telt (W48 heeft voor Susanne geen levering); een 5 is al onvoldoende.
    expect(p.find((x) => x.titel === "Afspraken met klanten in gevaar")!.tekst).toBe(
      'Susanne gaf in wk 47 een 5 voor "afspraken met klanten nagekomen". "Twee rapportages te laat; de casemanager rondt ze maandag af"',
    );
    // De omzet was in wk 46 een 4, maar in wk 47 een 7: dan ligt het niet meer op tafel.
    expect(titels).not.toContain("Omzet niet op koers");
    // Bij Cindy telt wk 48: de pijplijn een 6 en de aansluiting een 8 zijn hersteld, de klant nog niet (een 5, zonder toelichting).
    expect(titels).not.toContain("Te weinig in de pijplijn");
    expect(titels).not.toContain("Verkoop en uitvoering lopen uit de pas");
    expect(p.find((x) => x.titel === "Een klant staat op het spel")).toMatchObject({ toon: "let-op", wie: "commercieel_directeur", tekst: 'Cindy gaf in wk 48 een 5 voor "klanten blijven".' });
    expect(titels).not.toContain("Cindy zette geen weekdoel");
    const zonder = opTafel({ ...leeg, ad: null, cd: lid("commercieel_directeur", "Cindy Faro", { [W47]: { pijplijn: 4, pijplijn_wat: "Zeven offertes staan open", aansluiting: 4 } }) });
    expect(zonder.find((x) => x.titel === "Te weinig in de pijplijn")!.tekst).toBe('Cindy gaf in wk 47 een 4 voor "pijplijn volgend kwartaal". "Zeven offertes staan open"');
    expect(zonder.find((x) => x.titel === "Verkoop en uitvoering lopen uit de pas")!.tekst).toBe('Cindy gaf in wk 47 een 4 voor "verkoop past bij uitvoering".');
  });

  it("houdt de weekdoelen bij: twee keer op rij niet gehaald, geen weekdoel meer, of steeds gehaald", () => {
    const titels = (per: Record<string, Antwoorden>) => opTafel({ ...leeg, ad: null, cd: lid("commercieel_directeur", "Cindy Faro", per) });
    const niet = titels({
      [W45]: { weekdoel: "Drie offertes nabellen" }, [W46]: { weekdoel_stand: ["niet"], weekdoel: "Bouwbedrijf tekent" }, [W47]: { weekdoel_stand: ["niet"], weekdoel: "x" },
    });
    expect(niet.find((x) => x.titel === "Twee weekdoelen op rij niet gehaald")!.tekst).toBe('Cindy: wk 45 "Drie offertes nabellen", wk 46 "Bouwbedrijf tekent".');
    expect(titels({ [W46]: { pijplijn: 7 }, [W47]: { pijplijn: 7 } }).map((x) => x.titel)).toContain("Cindy zette geen weekdoel");
    const goed = titels({
      [W44]: { weekdoel: "a" }, [W45]: { weekdoel_stand: ["gehaald"], weekdoel: "b" }, [W46]: { weekdoel_stand: ["gehaald"], weekdoel: "c" },
      [W47]: { weekdoel_stand: ["deels"], weekdoel: "d" }, [W48]: { weekdoel_stand: ["gehaald"], weekdoel: "e" },
    });
    expect(goed.find((x) => x.titel === "Cindy haalt de weekdoelen")!.tekst).toBe("3 van de 4 weekdoelen dit kwartaal gehaald.");
  });

  it("toetst elke maand hoe de directie bestuurt: één lijn, meningsverschillen, uitvoering, mandaat, cijfers, tijd en de eigen rol", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W48]: { eenlijn: 8, mandaat: 4, afspraken: 7, openheid: 8, onderbouwd: 7, aanhetbedrijf: 5, borging: 3 } });
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W48]: { eenlijn: 4, mandaat: 8, afspraken: 5, openheid: 3, onderbouwd: 5, aanhetbedrijf: 8, onderscheid: 9 } });
    const p = opTafel({ ...leeg, ad, cd });
    const wie = (titel: string) => p.filter((x) => x.titel === titel).map((x) => x.wie);
    expect(p.find((x) => x.titel === "Niet op één lijn")!.tekst).toBe(
      'In november gaf Susanne een 8 en Cindy een 4 voor "als directie zitten we op één lijn over de koers en de prioriteiten".',
    );
    expect(wie("Meningsverschillen blijven buiten het overleg")).toEqual(["commercieel_directeur"]);
    expect(wie("Het mandaat is niet helder")).toEqual(["algemeen_directeur"]);
    expect(p.find((x) => x.titel === "Het mandaat is niet helder")!.tekst).toBe(
      'Susanne gaf in november een 4 voor "mijn mandaat is helder: ik weet wat ik zelf beslis en wat in het directieoverleg hoort".',
    );
    expect(wie("Besluiten worden niet uitgevoerd")).toEqual(["commercieel_directeur"]);
    expect(p.find((x) => x.titel === "Besluiten zonder cijfers")).toMatchObject({ toon: "info", wie: "commercieel_directeur" });
    expect(wie("Weinig tijd voor koers en verbetering")).toEqual(["algemeen_directeur"]);
    expect(p.find((x) => x.titel === "De uitvoering leunt op één persoon")).toMatchObject({ toon: "let-op", wie: "algemeen_directeur" });
    expect(p.map((x) => x.titel)).not.toContain("Werkgevers zien het onderscheid niet");
  });

  it("legt weinig vertrouwen in de koers op tafel, met het grootste risico erbij", () => {
    const W53 = "2026-12-28";
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W53]: { koers: 5, risico: "Drie grote klanten verlengen in maart" } });
    const cd = lid("commercieel_directeur", "Cindy Faro", { [W53]: { koers: 8 } });
    const p = opTafel({ ...leeg, ad, cd });
    expect(p.filter((x) => x.titel === "Weinig vertrouwen in de koers")).toEqual([
      { toon: "let-op", wie: "algemeen_directeur", titel: "Weinig vertrouwen in de koers", tekst: 'Susanne gaf een 5 voor "vertrouwen in de koers". Grootste risico: "Drie grote klanten verlengen in maart"' },
    ]);
  });

  it("noemt een gevraagd besluit en gemiste weken, en zet de aandachtspunten eerst", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", {
      [W46]: { besluit: "Oud" }, [W47]: { levering: 7, weekdoel: "a" }, [W48]: { besluit: "Een vierde casemanager. Voorstel: vacature in januari open", weekdoel: "b", levering: 3 },
    }, [W45]);
    const p = opTafel({ ...leeg, ad, cd: null });
    expect(p[0].titel).toBe("Afspraken met klanten in gevaar");
    // Geen regel meer over zware weken: de directie krijgt geen vragen over energie of werkdruk.
    expect(p.map((x) => x.titel)).not.toContain("Twee zware weken");
    expect(p.find((x) => x.titel === "Susanne vraagt een besluit")!.tekst).toBe("Een vierde casemanager. Voorstel: vacature in januari open");
    expect(p.find((x) => x.titel === "Susanne miste een week")!.tekst).toBe("Niet ingevuld: wk 45.");
    const orde = ["let-op", "info", "goed"];
    const tonen = p.map((x) => x.toon);
    expect(tonen).toEqual([...tonen].sort((a, b) => orde.indexOf(a) - orde.indexOf(b)));
  });

  it("zegt rustig dat er niets opvalt, en niets zonder evaluaties", () => {
    const ad = lid("algemeen_directeur", "Susanne Linders", { [W47]: { levering: 8, omzet: 8, teambeeld: 7, weekdoel: "Planning rond" } });
    const p = opTafel({ ...leeg, ad, cd: null, beeld: [{ week: W47, beeld: 7, team: 7.2, n: 4 }] });
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ toon: "goed", titel: "Niets wat opvalt" });
    expect(opTafel({ ...leeg, ad: lid("algemeen_directeur", "Susanne", {}), cd: null })).toEqual([]);
  });
});

describe("logboek, markt en terugblik", () => {
  it("zet per week de teksten van beide directeuren naast elkaar, nieuwste eerst, zonder lege weken", () => {
    const ad = lid("algemeen_directeur", "Susanne", { [W45]: { besluit: "Planning per regio" }, [W46]: { levering: 6 } });
    const cd = lid("commercieel_directeur", "Cindy", { [W47]: { besluit: "Korting Bouwbedrijf?", markt: "Prijs" }, [W48]: { weekdoel: "Alleen een weekdoel" } });
    const log = logboek(ad, cd, WEKEN);
    // Een weekdoel alleen staat bij de weekdoelen, niet in het logboek.
    expect(log.map((w) => w.week)).toEqual([W47, W45]);
    expect(log[0].ad).toBeNull();
    expect(log[0].cd?.besluit).toBe("Korting Bouwbedrijf?");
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
    const ad = lid("algemeen_directeur", "Susanne", { [W44]: { eenlijn: 7, borging: 6 }, [W48]: { eenlijn: 8 } });
    const cd = lid("commercieel_directeur", "Cindy", { [W48]: { eenlijn: 5, onderscheid: 9 } });
    const m = maandVergelijking(ad, cd, { jaar: 2026, kwartaal: 4 });
    expect(m.maanden).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(m.rijen.map((r) => r.sleutel)).toEqual(["eenlijn", "openheid", "afspraken", "mandaat", "onderbouwd", "aanhetbedrijf", "borging", "onderscheid"]);
    const rij = (s: string) => m.rijen.find((r) => r.sleutel === s)!;
    expect(rij("eenlijn").ad).toEqual([7, 8, null]);
    expect(rij("eenlijn").cd).toEqual([null, 5, null]);
    expect(rij("borging").ad).toEqual([6, null, null]);
    expect(rij("borging").cd).toBeNull();
    expect(rij("onderscheid").ad).toBeNull();
    expect(rij("onderscheid").cd).toEqual([null, 9, null]);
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
