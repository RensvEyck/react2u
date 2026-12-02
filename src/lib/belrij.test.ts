import { describe, expect, it } from "vitest";
import { belGroep, belPortie, belrij, belVelden, herkomstVoorLead, korteNotitie, leesPortie, notitieRegel, plusDagen, uitstelNaNietBereikt, type LeadRij } from "./belrij";
import { bedrijfSleutel } from "./klanten";

const VANDAAG = "2026-12-01";
const NU = new Date("2026-12-01T10:00:00+01:00");

let n = 0;
const lead = (company: string, extra: Partial<LeadRij> = {}): LeadRij => ({
  id: `l-${++n}-${company}`, name: "Contactpersoon", company, phone: "040-1234567", email: null, status: "te_bellen", notes: null,
  follow_up_on: null, last_called_at: null, source: "belbureau (Oktober)", created_at: "2026-09-29T10:00:00Z", ...extra,
});
const kaart = (bedrijf: string, lead_id: string | null = null) => ({ bedrijf, sleutel: bedrijfSleutel(bedrijf), lead_id });

describe("belGroep", () => {
  it("afgehandeld of in de toekomst is niet aan de beurt", () => {
    expect(belGroep({ status: "gebeld", follow_up_on: null, last_called_at: null }, VANDAAG)).toBeNull();
    expect(belGroep({ status: "klant", follow_up_on: "2026-11-01", last_called_at: null }, VANDAAG)).toBeNull();
    expect(belGroep({ status: "geen_interesse", follow_up_on: null, last_called_at: null }, VANDAAG)).toBeNull();
    expect(belGroep({ status: "terugbellen", follow_up_on: "2026-12-02", last_called_at: null }, VANDAAG)).toBeNull();
    expect(belGroep({ status: "te_bellen", follow_up_on: "2027-01-01", last_called_at: null }, VANDAAG)).toBeNull();
  });

  it("een afspraak van vandaag tot een week geleden is een belofte, daarna te laat", () => {
    expect(belGroep({ status: "terugbellen", follow_up_on: VANDAAG, last_called_at: null }, VANDAAG)).toBe("beloofd");
    expect(belGroep({ status: "terugbellen", follow_up_on: "2026-11-24", last_called_at: null }, VANDAAG)).toBe("beloofd");
    expect(belGroep({ status: "terugbellen", follow_up_on: "2026-11-23", last_called_at: null }, VANDAAG)).toBe("te_laat");
    expect(belGroep({ status: "niet_bereikt", follow_up_on: "2026-11-30", last_called_at: "2026-11-29T09:00:00Z" }, VANDAAG)).toBe("beloofd");
    expect(belGroep({ status: "terugbellen", follow_up_on: null, last_called_at: null }, VANDAAG)).toBe("beloofd");
  });

  it("zonder datum: nieuw als er nooit gebeld is, anders opnieuw", () => {
    expect(belGroep({ status: "te_bellen", follow_up_on: null, last_called_at: null }, VANDAAG)).toBe("nieuw");
    expect(belGroep({ status: "te_bellen", follow_up_on: null, last_called_at: "2026-10-01T09:00:00Z" }, VANDAAG)).toBe("opnieuw");
    expect(belGroep({ status: "niet_bereikt", follow_up_on: null, last_called_at: "2026-02-09T09:00:00Z" }, VANDAAG)).toBe("opnieuw");
  });
});

describe("belrij", () => {
  const leads = [
    lead("Oud Kwartaal BV", { status: "terugbellen", follow_up_on: "2026-06-01", source: "belbureau (nntb)" }),
    lead("Nooit Gebeld", { created_at: "2026-10-26T10:00:00Z", source: "belbureau (Adressenlijst 2.0)" }),
    lead("Eerder Nieuw", { created_at: "2026-09-29T10:00:00Z", source: "belbureau (Adressenlijst 2.0)" }),
    lead("Oktober BV", { status: "terugbellen", follow_up_on: "2026-10-01" }),
    lead("Oktober Laat BV", { status: "terugbellen", follow_up_on: "2026-10-15" }),
    lead("Niet Opgenomen", { status: "niet_bereikt", last_called_at: "2026-02-09T09:00:00Z", source: "belbureau (nntb)" }),
    lead("Gisteren Beloofd", { status: "terugbellen", follow_up_on: "2026-11-30", source: "belbureau (December)" }),
    lead("Vandaag Beloofd", { status: "terugbellen", follow_up_on: VANDAAG, source: "belbureau (December)" }),
    lead("Morgen Pas", { status: "terugbellen", follow_up_on: "2026-12-02" }),
    lead("Afgehandeld", { status: "gebeld", last_called_at: "2026-11-01T09:00:00Z" }),
    lead("Staat Op Het Bord B.V.", { status: "terugbellen", follow_up_on: VANDAAG }),
    lead("Gekoppeld", { status: "terugbellen", follow_up_on: VANDAAG }),
  ];
  const gekoppeld = leads.find((l) => l.company === "Gekoppeld")!;
  const klanten = [kaart("Staat op het bord"), kaart("Iets anders", gekoppeld.id)];
  const rijen = belrij(leads, klanten, VANDAAG);

  it("zet de beloften eerst, dan de afspraken van het kwartaal, nieuwe adressen, oude afspraken en wie niet opnam", () => {
    expect(rijen.map((r) => r.lead.company)).toEqual([
      "Gisteren Beloofd", "Vandaag Beloofd",
      "Oktober Laat BV", "Oktober BV",
      "Eerder Nieuw", "Nooit Gebeld",
      "Oud Kwartaal BV",
      "Niet Opgenomen",
    ]);
    expect(rijen.map((r) => r.groep)).toEqual(["beloofd", "beloofd", "te_laat", "te_laat", "nieuw", "nieuw", "te_laat", "opnieuw"]);
  });

  it("laat weg wat in de toekomst ligt, afgehandeld is of al op het bord staat", () => {
    const namen = rijen.map((r) => r.lead.company);
    expect(namen).not.toContain("Morgen Pas");
    expect(namen).not.toContain("Afgehandeld");
    expect(namen).not.toContain("Staat Op Het Bord B.V.");
    expect(namen).not.toContain("Gekoppeld");
  });

  it("zegt in woorden waarom de lead aan de beurt is", () => {
    const per = Object.fromEntries(rijen.map((r) => [r.lead.company, r]));
    expect(per["Vandaag Beloofd"]).toMatchObject({ tekst: "Terugbellen vandaag", details: "via belbureau (December)", toon: "warm" });
    expect(per["Gisteren Beloofd"].tekst).toBe("Terugbellen was afgesproken gisteren");
    expect(per["Oktober BV"]).toMatchObject({ tekst: "Terugbellen stond op 1 oktober 2026", details: "2 maanden te laat · via belbureau (Oktober)", toon: "let-op" });
    expect(per["Oud Kwartaal BV"].details).toBe("6 maanden te laat · via belbureau (nntb)");
    expect(per["Nooit Gebeld"]).toMatchObject({ tekst: "Nieuw op de bellijst", details: "nog niet gebeld · via belbureau (Adressenlijst 2.0)", toon: "info" });
    expect(per["Niet Opgenomen"]).toMatchObject({ tekst: "Niet bereikt, opnieuw proberen", details: "laatst geprobeerd 9 februari 2026 · via belbureau (nntb)", toon: "info" });
  });

  it("een lead die wij niet bereikten komt als belofte terug met wat er gebeurde", () => {
    const r = belrij([lead("Nogmaals", { status: "niet_bereikt", follow_up_on: VANDAAG, last_called_at: "2026-11-30T09:00:00Z" })], [], VANDAAG)[0];
    expect(r).toMatchObject({ groep: "beloofd", tekst: "Opnieuw proberen (vandaag)", details: "niet bereikt gisteren · via belbureau (Oktober)" });
  });

  it("geeft alle beloften en een portie uit de voorraad", () => {
    const veel = [
      ...Array.from({ length: 3 }, (_, i) => lead(`Belofte ${i}`, { status: "terugbellen", follow_up_on: VANDAAG })),
      ...Array.from({ length: 25 }, (_, i) => lead(`Adres ${String(i).padStart(2, "0")}`)),
      ...Array.from({ length: 4 }, (_, i) => lead(`Niet ${i}`, { status: "niet_bereikt" })),
    ];
    const o = belPortie(belrij(veel, [], VANDAAG));
    expect(o.tonen).toHaveLength(13);
    expect(o.tonen.slice(0, 3).every((r) => r.groep === "beloofd")).toBe(true);
    expect(o.tonen.slice(3).every((r) => r.groep === "nieuw")).toBe(true);
    expect(o).toMatchObject({ beloofd: 3, voorraad: 29, perGroep: { beloofd: 3, nieuw: 25, opnieuw: 4, te_laat: 0 } });
    expect(belPortie(belrij(veel, [], VANDAAG), 40).tonen).toHaveLength(32);
  });

  it("leest de portie uit de adresbalk binnen de grenzen", () => {
    expect(leesPortie(undefined)).toBe(10);
    expect(leesPortie("abc")).toBe(10);
    expect(leesPortie("0")).toBe(10);
    expect(leesPortie("25")).toBe(25);
    expect(leesPortie("5000")).toBe(200);
  });
});

describe("notities", () => {
  it("kort de notitie af op een woordgrens", () => {
    expect(korteNotitie("  Adres:  Larenweg 90 \n Website: kanteel.nl ")).toBe("Adres: Larenweg 90 Website: kanteel.nl");
    expect(korteNotitie("1 december 2026 · Rens: Niet bereikt\n\nAdres: Larenweg 90")).toBe("1 december 2026 · Rens: Niet bereikt — Adres: Larenweg 90");
    const lang = korteNotitie("woord ".repeat(60), 50)!;
    expect(lang.length).toBeLessThanOrEqual(51);
    expect(lang.endsWith("…")).toBe(true);
    expect(lang).not.toMatch(/ …$/);
    expect(korteNotitie(null)).toBeNull();
  });

  it("zet de nieuwe regel met datum en naam bovenaan", () => {
    expect(notitieRegel(null, VANDAAG, "Rens", "Niet bereikt")).toBe("1 december 2026 · Rens: Niet bereikt");
    expect(notitieRegel("Belhistorie belbureau: 13.07 MB", VANDAAG, "Cindy", " Gesproken ")).toBe("1 december 2026 · Cindy: Gesproken\n\nBelhistorie belbureau: 13.07 MB");
  });

  it("stelt na niet bereikt steeds iets langer uit", () => {
    expect(uitstelNaNietBereikt(null)).toBe(1);
    expect(uitstelNaNietBereikt("1 december 2026 · Rens: Niet bereikt\n\ncp nb")).toBe(3);
    expect(uitstelNaNietBereikt("a · Rens: Niet bereikt\n\nb · Rens: Niet bereikt\n\nc · Rens: Niet bereikt")).toBe(7);
    expect(plusDagen("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("belVelden", () => {
  const l = { status: "terugbellen" as const, notes: "Belhistorie belbureau: wil in december horen wat het kost." };

  it("gesproken met een datum: terugbellen op die dag, met de regel erbij", () => {
    const v = belVelden(l, { uitkomst: "gesproken", tekst: "Wil een offerte voor 12 medewerkers", terugbellenOp: "2026-12-08" }, VANDAAG, NU, "Rens");
    expect(v).toMatchObject({ status: "terugbellen", follow_up_on: "2026-12-08", last_called_at: NU.toISOString() });
    expect(v.notes).toBe("1 december 2026 · Rens: Gesproken: Wil een offerte voor 12 medewerkers. Terugbellen op 8 december 2026.\n\nBelhistorie belbureau: wil in december horen wat het kost.");
  });

  it("gesproken zonder datum is afgehandeld", () => {
    const v = belVelden(l, { uitkomst: "gesproken", tekst: "Heeft al een arbodienst tot 2028." }, VANDAAG, NU, "Rens");
    expect(v).toMatchObject({ status: "gebeld", follow_up_on: null });
    expect(v.notes).toMatch(/^1 december 2026 · Rens: Gesproken: Heeft al een arbodienst tot 2028\.\n\n/);
  });

  it("niet bereikt komt morgen terug, en daarna steeds later", () => {
    const een = belVelden(l, { uitkomst: "niet_bereikt" }, VANDAAG, NU, "Rens");
    expect(een).toMatchObject({ status: "niet_bereikt", follow_up_on: "2026-12-02", last_called_at: NU.toISOString() });
    expect(een.notes).toMatch(/^1 december 2026 · Rens: Niet bereikt\n\n/);
    const twee = belVelden({ ...l, notes: een.notes! }, { uitkomst: "niet_bereikt" }, "2026-12-02", NU, "Rens");
    expect(twee.follow_up_on).toBe("2026-12-05");
  });

  it("morgen is uitstel zonder telefoontje", () => {
    expect(belVelden(l, { uitkomst: "morgen" }, VANDAAG, NU, "Rens")).toEqual({ follow_up_on: "2026-12-02" });
    expect(belVelden(l, { uitkomst: "morgen", terugbellenOp: "2026-12-15" }, VANDAAG, NU, "Rens")).toEqual({ follow_up_on: "2026-12-15" });
  });

  it("geen interesse en naar het bord halen de lead van de lijst", () => {
    expect(belVelden(l, { uitkomst: "geen_interesse", tekst: "zit bij een concurrent" }, VANDAAG, NU, "Rens")).toMatchObject({ status: "geen_interesse", follow_up_on: null });
    const bord = belVelden(l, { uitkomst: "bord", tekst: "Wil kennismaken" }, VANDAAG, NU, "Cindy");
    expect(bord).toMatchObject({ status: "gebeld", follow_up_on: null });
    expect(bord.notes).toMatch(/^1 december 2026 · Cindy: Op het klantenbord gezet: Wil kennismaken\n\n/);
  });
});

describe("herkomstVoorLead", () => {
  it("leidt de herkomst van de kaart af uit de bron van de lead", () => {
    expect(herkomstVoorLead("belbureau (Oktober)")).toEqual({ herkomst: "belbureau", toelichting: "belbureau (Oktober)" });
    expect(herkomstVoorLead("google")).toEqual({ herkomst: "google", toelichting: null });
    expect(herkomstVoorLead("contactformulier")).toEqual({ herkomst: "anders", toelichting: "contactformulier" });
    expect(herkomstVoorLead(null)).toEqual({ herkomst: "anders", toelichting: null });
  });
});
