import { describe, expect, it } from "vitest";
import {
  actiesPerPersoon, herinneringVoor, leesActiepunt, leesAgendapunt, leesMoment, leesRitme, nlDelen, nlNaarIso, overlegTitel,
  sorteerAgenda, teLaat, volgendeDatum, wanneerTekst, weekdagVan, type Actiepunt, type Agendapunt,
} from "./overleg";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("tijd in Nederland", () => {
  it("rekent winter- en zomertijd goed om", () => {
    expect(nlNaarIso("2026-12-01", "09:30")).toBe("2026-12-01T08:30:00.000Z");
    expect(nlNaarIso("2026-06-02", "09:30")).toBe("2026-06-02T07:30:00.000Z");
    expect(nlDelen("2026-12-01T08:30:00.000Z")).toEqual({ datum: "2026-12-01", tijd: "09:30" });
    expect(overlegTitel("2026-12-01T08:30:00.000Z")).toBe("Dinsdag 1 december, 09:30");
  });

  it("zegt hoe ver het weg is", () => {
    expect(wanneerTekst("2026-11-23T08:30:00Z", "2026-11-23")).toBe("vandaag");
    expect(wanneerTekst("2026-11-24T08:30:00Z", "2026-11-23")).toBe("morgen");
    expect(wanneerTekst("2026-12-01T08:30:00Z", "2026-11-23")).toBe("over 8 dagen");
    expect(wanneerTekst("2026-11-20T08:30:00Z", "2026-11-23")).toBe("3 dagen geleden");
  });
});

describe("het ritme", () => {
  const ritme = { elke_weken: 2, weekdag: 2, tijd: "09:30:00" };

  it("plant zonder eerder overleg op de eerstvolgende vaste weekdag na vandaag", () => {
    expect(weekdagVan("2026-11-23")).toBe(1);
    expect(volgendeDatum(ritme, "2026-11-23", null)).toEqual({ datum: "2026-11-24", tijd: "09:30" });
    expect(volgendeDatum(ritme, "2026-11-24", null)).toEqual({ datum: "2026-12-01", tijd: "09:30" });
    expect(volgendeDatum({ ...ritme, weekdag: 5 }, "2026-11-27", null).datum).toBe("2026-12-04");
  });

  it("plant na een overleg het aantal weken verder, en nooit in het verleden", () => {
    expect(volgendeDatum(ritme, "2026-11-23", "2026-11-17T08:30:00Z").datum).toBe("2026-12-01");
    expect(volgendeDatum(ritme, "2026-12-15", "2026-11-17T08:30:00Z").datum).toBe("2026-12-29");
    // Ander weekdag in het ritme: dezelfde week, op de nieuwe dag.
    expect(volgendeDatum({ ...ritme, weekdag: 4 }, "2026-11-23", "2026-11-17T08:30:00Z").datum).toBe("2026-12-03");
  });

  it("stuurt de herinnering op de werkdag ervoor", () => {
    expect(herinneringVoor("2026-11-23")).toBe("2026-11-24");
    expect(herinneringVoor("2026-11-27")).toBe("2026-11-30");
  });
});

describe("agenda en actiepunten", () => {
  const punt = (o: Partial<Agendapunt>): Agendapunt => ({ id: "p", overleg_id: "o", titel: "t", toelichting: null, vast: false, door: null, door_email: null, besproken: false, sort: 0, created_at: "2026-11-20T10:00:00Z", ...o });
  const actie = (o: Partial<Actiepunt>): Actiepunt => ({ id: "a", overleg_id: "o", wat: "w", wie: "u1", wie_naam: "Ida", wanneer: null, gedaan_at: null, gedaan_door: null, created_at: "2026-11-20T10:00:00Z", ...o });

  it("zet vaste punten bovenaan, de rest op volgorde van binnenkomst", () => {
    const lijst = sorteerAgenda([
      punt({ id: "eigen2", created_at: "2026-11-21T10:00:00Z" }),
      punt({ id: "vast2", vast: true, sort: 2 }),
      punt({ id: "eigen1" }),
      punt({ id: "vast1", vast: true, sort: 1 }),
    ]);
    expect(lijst.map((p) => p.id)).toEqual(["vast1", "vast2", "eigen1", "eigen2"]);
  });

  it("groepeert actiepunten per persoon, oudste deadline eerst", () => {
    const groepen = actiesPerPersoon([
      actie({ id: "1", wie: "u2", wie_naam: "Nadja", wanneer: "2026-12-10" }),
      actie({ id: "2", wanneer: null }),
      actie({ id: "3", wanneer: "2026-11-30" }),
    ]);
    expect(groepen.map((g) => `${g.naam}:${g.acties.map((a) => a.id).join("")}`)).toEqual(["Ida:32", "Nadja:1"]);
    expect(teLaat(actie({ wanneer: "2026-11-20" }), "2026-11-23")).toBe(true);
    expect(teLaat(actie({ wanneer: "2026-11-20", gedaan_at: "2026-11-21T10:00:00Z" }), "2026-11-23")).toBe(false);
  });

  it("leest de formulieren en noemt wat ontbreekt", () => {
    expect(leesAgendapunt(form({ titel: " Werkverdeling na nieuwe klant ", toelichting: "" }))).toEqual({ titel: "Werkverdeling na nieuwe klant", toelichting: null });
    expect(leesAgendapunt(form({ titel: "" }))).toEqual({ fout: "overleg-titel" });
    expect(leesActiepunt(form({ wat: "Klant bellen over de evaluatie", wie: "11111111-2222-4333-8444-555555555555", wanneer: "2026-12-04" }))).toEqual({ wat: "Klant bellen over de evaluatie", wie: "11111111-2222-4333-8444-555555555555", wanneer: "2026-12-04" });
    expect(leesActiepunt(form({ wat: "x", wie: "niemand" }))).toEqual({ fout: "overleg-actie" });
    expect(leesMoment(form({ datum: "2026-12-01", tijd: "09:30", locatie: "Kantoor Eindhoven" }))).toEqual({ datum: "2026-12-01", tijd: "09:30", eind: null, locatie: "Kantoor Eindhoven" });
    expect(leesMoment(form({ datum: "1 december", tijd: "9.30" }))).toEqual({ fout: "overleg-moment" });
    expect(leesRitme(form({ elke_weken: "2", weekdag: "2", tijd: "09:30", locatie: "", vaste_punten: "Opening\n\n Rondvraag " }))).toEqual({ elke_weken: 2, weekdag: 2, tijd: "09:30", locatie: null, vaste_punten: ["Opening", "Rondvraag"], duur_minuten: 60 });
    expect(leesRitme(form({ elke_weken: "0", weekdag: "2", tijd: "09:30" }))).toEqual({ fout: "overleg-ritme" });
  });
});

describe("de herinnering", () => {
  it("zegt wanneer, waar, de agenda en de eigen actiepunten", async () => {
    const { overlegHerinnering } = await import("./overleg");
    const h = overlegHerinnering("Noor", { datum: "2026-11-24T08:30:00Z", locatie: "Kantoor Eindhoven" }, ["Opening", "Verdeling"], [{ wat: "Klant bellen", wanneer: "2026-11-30" }], "2026-11-23");
    expect(h.onderwerp).toBe("CM-overleg morgen om 09:30");
    expect(h.intro).toBe("Morgen om 09:30 is het CM-overleg, Kantoor Eindhoven. Wil je nog iets bespreken? Breng het vandaag nog in.");
    expect(h.agenda).toEqual(["Opening", "Verdeling"]);
    expect(h.acties).toEqual(["Klant bellen (af op 30-11-2026)"]);
    // Op vrijdag voor maandag.
    expect(overlegHerinnering(null, { datum: "2026-11-30T08:30:00Z", locatie: null }, [], [], "2026-11-27").onderwerp).toBe("CM-overleg maandag om 09:30");
  });
});

describe("het format van het team", () => {
  it("geeft tijd van tot en rekent het einde uit het ritme", async () => {
    const { tijdVanTot, eindeVan, overlegDag } = await import("./overleg");
    expect(tijdVanTot({ datum: "2026-11-18T13:15:00Z", einde: "2026-11-18T14:15:00Z" })).toBe("14:15 tot 15:15");
    expect(tijdVanTot({ datum: "2026-11-18T13:15:00Z", einde: null })).toBe("14:15");
    expect(eindeVan("2026-11-18", "14:15", null, 60)).toBe("2026-11-18T14:15:00.000Z");
    expect(eindeVan("2026-11-18", "14:15", "15:30")).toBe("2026-11-18T14:30:00.000Z");
    expect(overlegDag("2026-11-18T13:15:00Z")).toBe("Woensdag 18 november 2026");
  });

  it("leest wie er is en wie notuleert, alleen collega's uit de lijst", async () => {
    const { leesBezetting } = await import("./overleg");
    const collegas = [{ user_id: "11111111-1111-4111-8111-111111111111", email: "a@x.nl", naam: "Fleur" }, { user_id: "22222222-2222-4222-8222-222222222222", email: "b@x.nl", naam: "Jasper" }];
    const f = new FormData();
    f.append("aanwezig", collegas[0].user_id);
    f.append("aanwezig", "33333333-3333-4333-8333-333333333333");
    f.set("extra", "Sanne, Bram");
    f.set("notulist", collegas[0].user_id);
    expect(leesBezetting(f, collegas)).toEqual({ aanwezig: [{ user_id: collegas[0].user_id, naam: "Fleur" }, { user_id: null, naam: "Sanne" }, { user_id: null, naam: "Bram" }], notulist: collegas[0].user_id });
    f.set("notulist", collegas[1].user_id);
    expect(leesBezetting(f, collegas)).toEqual({ fout: "overleg-notulist" });
  });

  it("bouwt de notulen zoals het voorbeeld: check-in per persoon, punten, acties en volgend overleg", async () => {
    const { notulenVan, isBesproken, isDossiers } = await import("./overleg");
    const p = (o: Partial<Agendapunt>): Agendapunt => ({ id: o.titel || "p", overleg_id: "o", titel: "t", toelichting: null, vast: false, door: null, door_email: null, besproken: false, sort: 0, created_at: "2026-11-17T10:00:00Z", notulen: null, doorgeschoven: false, voor_volgend: false, ...o });
    const n = notulenVan(
      { datum: "2026-11-18T13:15:00Z", einde: "2026-11-18T14:15:00Z", locatie: "Kantoor", notulist_naam: "Fleur", notulen: "  Volgende keer de prijslijst erbij.  " },
      [
        p({ titel: "Check in", vast: true, sort: 1 }),
        p({ titel: "Dossiers", vast: true, sort: 2, notulen: "Bij een vraag over een VSO verwijzen we naar een jurist." }),
        p({ titel: "Caseload", doorgeschoven: true, notulen: "Definitieve verdeling in januari." }),
        p({ titel: "Spoor 2 op tijd aanmelden", door_email: "jasper@x.nl", doorzetten: true }),
        p({ titel: "Wie doet de aanmeldingen?", voor_volgend: true, door_email: "fleur@x.nl" }),
      ],
      [
        { naam: "Jasper de Wit", user_id: "u-jasper", checkin: "Ervaart werkdruk.", dossiers: "Bij twijfel over spoor 2 eerst de werkgever bellen.", sort: 2 },
        { naam: "Fleur", user_id: "u-fleur", checkin: "Gaat goed.", dossiers: null, sort: 1 },
        { naam: "Sanne", checkin: null, sort: 3 },
        { naam: "Gast van een partner", user_id: null, checkin: "Even meegekeken.", sort: 4 },
      ],
      [{ wat: "Overleg plannen", wie_naam: "Fleur", wanneer: null, gedaan_at: null }, { wat: "Mailen", wie_naam: "Jasper", wanneer: "2026-11-25", gedaan_at: "2026-11-20T10:00:00Z" }],
      (x) => (x.door_email ? x.door_email.split("@")[0] : null),
    );
    expect(n.titel).toBe("CM-overleg 18 november 2026");
    expect(n.gegevens).toEqual({ datum: "Woensdag 18 november 2026", tijd: "14:15 tot 15:15", locatie: "Kantoor", aanwezig: ["Fleur", "Jasper de Wit", "Sanne", "Gast van een partner"], notulist: "Fleur" });
    expect(n.structureel).toEqual(["Check in", "Dossiers"]);
    expect(n.uitVorig.map((x) => x.titel)).toEqual(["Caseload"]);
    expect(n.nieuw).toEqual([{ titel: "Spoor 2 op tijd aanmelden", inbrenger: "jasper" }]);
    // De volgorde van de opzet: check-in, wat ter tafel komt (vorig, nieuw), dan de overige vaste punten.
    expect(n.delen.map((d) => `${d.soort}:${d.titel}`)).toEqual(["vast:Check in", "vorig:Caseload", "nieuw:Spoor 2 op tijd aanmelden", "vast:Dossiers"]);
    // Per persoon met de voornaam, zoals "Fleur: …" in de opzet.
    expect(n.delen[0]).toMatchObject({ checkin: true, regels: [{ wie: "Fleur", tekst: "Gaat goed." }, { wie: "Jasper", tekst: "Ervaart werkdruk." }, { wie: "Gast van een partner", tekst: "Even meegekeken." }] });
    // Dossiers is sinds 0076 algemeen; wat er eerder per persoon stond, komt erachter.
    expect(n.delen[3]).toMatchObject({
      dossiers: true,
      regels: [{ wie: null, tekst: "Bij een vraag over een VSO verwijzen we naar een jurist." }, { wie: "Jasper", tekst: "Bij twijfel over spoor 2 eerst de werkgever bellen." }],
    });
    expect(n.delen[2]).toMatchObject({ titel: "Spoor 2 op tijd aanmelden", doorgezet: true });
    expect(n.delen[1].doorgezet).toBeUndefined();
    expect(n.acties.map((a) => `${a.wat}:${a.door}:${a.status}`)).toEqual(["Overleg plannen:Fleur:Lopend", "Mailen:Jasper:Gedaan"]);
    // Eerst wat in dit overleg is doorgezet (0076), dan wat voor het volgende overleg was ingebracht.
    expect(n.volgend).toEqual([{ titel: "Spoor 2 op tijd aanmelden", inbrenger: "jasper", doorgezet: true }, { titel: "Wie doet de aanmeldingen?", inbrenger: "fleur" }]);
    // De overige aantekeningen (0065) gaan mee naar archief en mail, zonder witruimte eromheen.
    expect(n.overig).toBe("Volgende keer de prijslijst erbij.");
    expect(isBesproken({ besproken: false, notulen: " " })).toBe(false);
    expect(isBesproken({ besproken: false, notulen: "iets" })).toBe(true);
    expect(isDossiers("Dossier")).toBe(true);
  });
  it("bij afronden (0076): alleen doorgezette punten en punten voor het volgende overleg gaan mee", async () => {
    const { bijAfronden } = await import("./overleg");
    const q = (titel: string, o: { vast?: boolean; voor_volgend?: boolean; doorzetten?: boolean; besproken?: boolean; notulen?: string | null } = {}) =>
      ({ titel, vast: false, voor_volgend: false, doorzetten: false, besproken: false, notulen: null, ...o });
    expect(bijAfronden([
      q("Check in", { vast: true }),
      q("Al besproken", { besproken: true }),
      q("Genotuleerd", { notulen: "Afgesproken." }),
      q("Over twee weken weer", { doorzetten: true, besproken: true }),
      q("Voor de volgende keer", { voor_volgend: true }),
      q("Niet aan toegekomen"),
    ])).toEqual({ mee: 2, blijft: ["Niet aan toegekomen"] });
  });

  it("de casemanagers vooraan bij de check-in, op voornaam gekoppeld (0076)", async () => {
    const { teamEerst } = await import("./overleg");
    const c = (naam: string, i: number) => ({ user_id: `u${i}`, naam });
    const collegas = [c("Cindy", 1), c("Danique", 2), c("Ida", 3), c("Nadja", 4), c("Rens", 5), c("Robinroos", 6)];
    const team = [{ naam: "Ida" }, { naam: "Robin Roos" }, { naam: "Danique" }, { naam: "Nadja" }];
    const { vooraan, anderen } = teamEerst(collegas, team, new Set(["u5"]));
    // De naam uit het e-mailadres wordt de voornaam van de casemanager.
    expect(vooraan.map((x) => x.naam)).toEqual(["Danique", "Ida", "Nadja", "Rens", "Robin"]);
    expect(anderen.map((x) => x.naam)).toEqual(["Cindy"]);
    // Zonder team uit Medewerkers staat iedereen vooraan.
    expect(teamEerst(collegas, [], new Set()).anderen).toEqual([]);
    const { teamNaam } = await import("./overleg");
    expect(teamNaam("Robinroos", team)).toBe("Robin");
    expect(teamNaam("Ida", team)).toBe("Ida");
    expect(teamNaam("Lotte Visser", [{ naam: "Lotte Visser" }])).toBe("Lotte Visser");
  });

  it("korte namen: de voornaam, of de hele naam als twee dezelfde voornaam hebben", async () => {
    const { korteNamen } = await import("./overleg");
    expect(korteNamen(["Fleur Jansen", "Jasper", "Fleur de Vries", " Sanne  Bos "])).toEqual(["Fleur Jansen", "Jasper", "Fleur de Vries", "Sanne"]);
    expect(korteNamen(["Sanne Bos", "Gast van een partner"], [true, false])).toEqual(["Sanne", "Gast van een partner"]);
  });

  it("notulenvolgorde zonder check-in: eerst wat ter tafel komt, dan de vaste punten", async () => {
    const { notulenVolgorde } = await import("./overleg");
    const q = (titel: string, o: { vast?: boolean; doorgeschoven?: boolean; voor_volgend?: boolean; sort?: number } = {}) =>
      ({ titel, vast: false, doorgeschoven: false, voor_volgend: false, sort: 0, created_at: "2026-11-17T10:00:00Z", ...o });
    const lijst = notulenVolgorde([q("Klanten", { vast: true, sort: 1 }), q("Nieuw punt"), q("Oud punt", { doorgeschoven: true }), q("Later", { voor_volgend: true })]);
    expect(lijst.map((x) => x.titel)).toEqual(["Oud punt", "Nieuw punt", "Klanten"]);
  });
});

describe("notuleren tijdens het overleg (0065)", () => {
  it("herkent de velden van het notulenformulier aan hun naam", async () => {
    const { leesNotulenVeld, MAX_NOTULEN } = await import("./overleg");
    const id = "bbbbbbbb-0000-4000-8000-000000000004";
    expect(leesNotulenVeld(`punt:${id}`, "  Besproken.  ")).toEqual({ soort: "punt", rij: id, tekst: "Besproken." });
    expect(leesNotulenVeld(`checkin:${id}`, "Gaat goed.")).toEqual({ soort: "checkin", rij: id, tekst: "Gaat goed." });
    expect(leesNotulenVeld(`dossiers:${id}`, "")).toEqual({ soort: "dossiers", rij: id, tekst: "" });
    expect(leesNotulenVeld("overig", "Prijslijst erbij.")).toEqual({ soort: "overig", rij: null, tekst: "Prijslijst erbij." });
    // Geen veld: de verborgen velden, een vreemde soort, een id dat geen uuid is, of iets wat geen tekst is.
    expect(leesNotulenVeld("id", id)).toBeNull();
    expect(leesNotulenVeld("naar", "archief")).toBeNull();
    expect(leesNotulenVeld("besproken:" + id, "ja")).toBeNull();
    expect(leesNotulenVeld("punt:niet-een-uuid", "x")).toBeNull();
    expect(leesNotulenVeld("overig:extra", "x")).toBeNull();
    expect(leesNotulenVeld(`punt:${id}:nog`, "x")).toBeNull();
    expect(leesNotulenVeld(`punt:${id}`, new Blob(["x"]))).toBeNull();
    // Te lang: per soort de grens uit de database.
    expect(leesNotulenVeld(`checkin:${id}`, "x".repeat(MAX_NOTULEN.checkin))).toMatchObject({ soort: "checkin" });
    expect(leesNotulenVeld(`checkin:${id}`, "x".repeat(MAX_NOTULEN.checkin + 1))).toEqual({ fout: "overleg-te-lang" });
    expect(leesNotulenVeld("overig", "x".repeat(8001))).toEqual({ fout: "overleg-te-lang" });
  });

  it("zegt wanneer een veld bewaard is, in Nederlandse tijd", async () => {
    const { bewaardOm } = await import("./overleg");
    expect(bewaardOm("2026-12-02T13:12:00Z")).toBe("Bewaard om 14:12");
    expect(bewaardOm("2026-06-02T13:12:00Z")).toBe("Bewaard om 15:12");
  });
});
