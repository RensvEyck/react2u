import { describe, expect, it } from "vitest";
import { brancheLabel, segmentVoor, bedrijfsnaamVoor, cijfers, contactLabel, csvVeld, eersteNaam, faseRegel, sellbirdCsv, sellbirdMagNaar, sorteerContacten, splitsNaam, toeTeWijzen, weekVan } from "./acquisitie";
import { handtekeningGeldig, leesEvent, onderteken, planVoor } from "./sellbird";

describe("fases", () => {
  it("Sellbird zet alleen vooruit", () => {
    expect(sellbirdMagNaar("benaderd", "gereageerd")).toBe(true);
    expect(sellbirdMagNaar("afspraak", "gereageerd")).toBe(false);
    expect(sellbirdMagNaar("gereageerd", "gereageerd")).toBe(false);
  });
  it("afgewezen mag tot er een offerte is, en is daarna een eindpunt", () => {
    expect(sellbirdMagNaar("afspraak", "afgewezen")).toBe(true);
    expect(sellbirdMagNaar("offerte", "afgewezen")).toBe(false);
    expect(sellbirdMagNaar("afgewezen", "gereageerd")).toBe(false);
    expect(sellbirdMagNaar("klant", "afgewezen")).toBe(false);
  });
  it("klaar om toe te wijzen: positief en zonder eigenaar", () => {
    expect(toeTeWijzen({ positief_at: "2026-12-01", eigenaar: null, fase: "gereageerd" })).toBe(true);
    expect(toeTeWijzen({ positief_at: "2026-12-01", eigenaar: "u1", fase: "gereageerd" })).toBe(false);
    expect(toeTeWijzen({ positief_at: null, eigenaar: null, fase: "gereageerd" })).toBe(false);
  });
});

describe("contactpersonen op één kaart (0073)", () => {
  const c = (naam: string | null, extra: Partial<{ functie: string | null; email: string | null; gewist_at: string | null; created_at: string }> = {}) => ({
    naam, functie: null, email: null, gewist_at: null, created_at: "2026-12-01T10:00:00Z", ...extra,
  });
  it("sorteert: wie een naam heeft eerst, dan alleen een adres, gewist achteraan; daarbinnen de oudste eerst", () => {
    const gesorteerd = sorteerContacten([
      c(null, { email: "info@a.nl", created_at: "2026-12-01T09:00:00Z" }),
      c("Zoë", { created_at: "2026-12-02T09:00:00Z" }),
      c(null, { gewist_at: "2026-12-03T09:00:00Z", created_at: "2026-11-01T09:00:00Z" }),
      c("Anna", { created_at: "2026-12-01T09:00:00Z" }),
    ]);
    expect(gesorteerd.map((x) => x.naam ?? x.email ?? "gewist")).toEqual(["Anna", "Zoë", "info@a.nl", "gewist"]);
  });
  it("één regel per contact: naam met functie, anders het adres, anders de functie", () => {
    expect(contactLabel(c("Sam de Vries", { functie: "HR-manager", email: "sam@a.nl" }))).toBe("Sam de Vries, HR-manager");
    expect(contactLabel(c(null, { functie: "Algemene postbus", email: "info@a.nl" }))).toBe("info@a.nl");
    expect(contactLabel(c(null, { functie: "Directeur" }))).toBe("Directeur");
    expect(contactLabel(c("Sam", { gewist_at: "2026-12-03" }))).toBe("gegevens gewist");
  });
  it("de naam om te noemen: de eerste met een naam die niet gewist is", () => {
    expect(eersteNaam([c(null, { email: "info@a.nl" }), c("Kim", { gewist_at: "2026-12-03" }), c("Sam")])).toBe("Sam");
    expect(eersteNaam([c(null, { email: "info@a.nl" })])).toBeNull();
  });
});

describe("de drie borden", () => {
  it("leidt het bord af uit de branche, en anders uit de naam", () => {
    expect(segmentVoor("Uitzendbureau")).toBe("flex");
    expect(segmentVoor("employment_agency")).toBe("flex");
    expect(segmentVoor(null, "Payroll Select B.V.")).toBe("flex");
    expect(segmentVoor("Accountantskantoor")).toBe("partner");
    expect(segmentVoor("Assurantiekantoor")).toBe("partner");
    expect(segmentVoor(null, "De Groene Boekhouder")).toBe("partner");
    expect(segmentVoor("Garagebedrijf", "Auto Goossens")).toBe("mkb");
    expect(segmentVoor(null, null)).toBe("mkb");
  });
  it("maakt van een OpenStreetMap-categorie of een profielzin een leesbare branche", () => {
    expect(brancheLabel("car_repair")).toBe("Garagebedrijf");
    expect(brancheLabel("Uitzendbureaus en flexbranche (staffing agencies, eigenrisicodragers Ziektewet)")).toBe("Uitzendbureaus en flexbranche");
    expect(brancheLabel("MKB-werkgevers met personeel in loondienst (logistiek, productie)")).toBe("MKB-werkgevers");
    expect(brancheLabel("thuiszorgorganisatie")).toBe("Thuiszorgorganisatie");
    expect(brancheLabel("  ")).toBeNull();
  });
});

describe("bedrijfsnaam", () => {
  it("valt terug op het maildomein, maar niet bij gmail", () => {
    expect(bedrijfsnaamVoor("  Bakker BV ", null)).toBe("Bakker BV");
    expect(bedrijfsnaamVoor(null, "a@bakker.nl")).toBe("bakker.nl");
    expect(bedrijfsnaamVoor("", "a@gmail.com")).toBe("Onbekend bedrijf");
  });
});

describe("export voor sellbird import", () => {
  it("heeft de kolommen die sellbird import leest", () => {
    const { csv } = sellbirdCsv([]);
    expect(csv).toBe("email,first_name,last_name,title,company,phone,linkedin_url\n");
  });
  it("laat afgemelde, gewiste, ongeldige en dubbele adressen weg", () => {
    const basis = { naam: "Sam de Vries", functie: "HR", bedrijf: "Zorg, BV", telefoon: null, linkedin_url: null, opt_out: false, gewist: false };
    const { csv, aantal, overgeslagen } = sellbirdCsv([
      { ...basis, email: "Sam@Zorg.nl" },
      { ...basis, email: "sam@zorg.nl" },
      { ...basis, email: "weg@zorg.nl", opt_out: true },
      { ...basis, email: "gewist@zorg.nl", gewist: true },
      { ...basis, email: "geen-adres" },
    ]);
    expect(aantal).toBe(1);
    expect(overgeslagen).toBe(4);
    expect(csv.split("\n")[1]).toBe('sam@zorg.nl,Sam,de Vries,HR,"Zorg, BV",,');
  });
  it("maakt van een veld nooit een formule", () => {
    expect(csvVeld("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvVeld('zeg "hoi"')).toBe('"zeg ""hoi"""');
    expect(splitsNaam("  Kim  ")).toEqual(["Kim", ""]);
  });
});

describe("cijfers", () => {
  const leads = [
    { id: "a", campagne: "zorg", created_at: "2026-12-08T09:00:00Z" },
    { id: "b", campagne: "zorg", created_at: "2026-12-09T09:00:00Z" },
    { id: "c", campagne: null, created_at: "2026-12-01T09:00:00Z" },
  ];
  const acts = [
    { lead_id: "a", soort: "antwoord" as const, inhoud: "x", op: "2026-12-09T10:00:00Z" },
    { lead_id: "a", soort: "antwoord" as const, inhoud: "y", op: "2026-12-10T10:00:00Z" },
    { lead_id: "a", soort: "fasewijziging" as const, inhoud: faseRegel("gereageerd", "afspraak"), op: "2026-12-10T11:00:00Z" },
    { lead_id: "a", soort: "afspraak" as const, inhoud: "Afspraak", op: "2026-12-10T11:00:00Z" },
    { lead_id: "b", soort: "fasewijziging" as const, inhoud: faseRegel("afspraak", "klant", "Sellbird"), op: "2026-12-11T11:00:00Z" },
  ];
  it("telt per week, elke lead één keer per cijfer", () => {
    const r = cijfers(leads, acts, "week");
    expect(r[0]).toMatchObject({ key: "2026-12-07", benaderd: 2, gereageerd: 1, afspraken: 1, klanten: 1, reactiepercentage: 50 });
    expect(r[1]).toMatchObject({ key: "2026-11-30", benaderd: 1, gereageerd: 0 });
  });
  it("telt per campagne", () => {
    const r = cijfers(leads, acts, "campagne");
    expect(r.map((x) => x.key)).toEqual(["zorg", "Zonder campagne"]);
  });
  it("de week begint op maandag in Nederlandse tijd", () => {
    expect(weekVan("2026-12-13T23:30:00Z")).toBe("2026-12-14"); // maandag 00:30 in Amsterdam (UTC+1)
    expect(weekVan("2026-12-13T12:00:00Z")).toBe("2026-12-07");
  });
});

describe("handtekening", () => {
  const body = '{"id":"evt_1","type":"test.ping","data":{}}';
  it("klopt met een handtekening zoals Sellbird hem maakt", () => {
    const nu = Date.UTC(2026, 11, 13, 12) ;
    const h = onderteken("geheim", body, Math.floor(nu / 1000));
    expect(handtekeningGeldig("geheim", body, h, nu)).toBe(true);
    expect(handtekeningGeldig("ander", body, h, nu)).toBe(false);
    expect(handtekeningGeldig("geheim", body + " ", h, nu)).toBe(false);
    expect(handtekeningGeldig("geheim", body, h, nu + 301_000)).toBe(false);
    expect(handtekeningGeldig("geheim", body, h, nu - 301_000)).toBe(false);
    expect(handtekeningGeldig("geheim", body, "t=abc,v1=00", nu)).toBe(false);
    expect(handtekeningGeldig("", body, h, nu)).toBe(false);
  });
  it("leest de tijd van Sellbird als UTC", () => {
    expect(leesEvent('{"id":"e","type":"lead.created","created_at":"2026-03-10T15:02:11","data":{}}')?.created_at).toBe("2026-03-10T15:02:11.000Z");
    expect(leesEvent("geen json")).toBeNull();
    expect(leesEvent('{"type":"x"}')).toBeNull();
  });
  it("niet-positieve antwoorden verzetten de fase niet zelf", () => {
    const e = leesEvent(JSON.stringify({ id: "e", type: "reply.received", data: { person: { id: "p" }, intent: "objection", text: "Te duur" } }))!;
    expect(planVoor(e)).toMatchObject({ naarFase: null, positief: false, optOut: false });
  });
});

describe("lijst importeren", () => {
  it("leest Excel-CSV met puntkomma's en aanhalingstekens", async () => {
    const { leesLijst } = await import("./acquisitie");
    const { rijen, problemen } = leesLijst('﻿Bedrijfsnaam;Plaats;Branche;Contactpersoon;E-mail;KvK\n"Zorg; Thuis BV";Eindhoven;Zorg;Kim Jansen;KIM@zorgthuis.nl;1234 5678\n;Tilburg;;;;\nBakker;Best;Bouw;;geen-mail;\n');
    expect(rijen).toHaveLength(2);
    expect(rijen[0]).toMatchObject({ bedrijf: "Zorg; Thuis BV", plaats: "Eindhoven", branche: "Zorg", naam: "Kim Jansen", email: "kim@zorgthuis.nl", kvk: "12345678" });
    expect(rijen[1]).toMatchObject({ bedrijf: "Bakker", email: null });
    expect(problemen).toHaveLength(2);
  });
  it("weigert een lijst zonder bedrijfskolom", async () => {
    const { leesLijst } = await import("./acquisitie");
    expect(leesLijst("naam,email\nKim,kim@x.nl").rijen).toHaveLength(0);
  });
});
