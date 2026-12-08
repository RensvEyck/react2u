import { describe, expect, it } from "vitest";
import { aantalWerkgevers, bijElkaar, concerns, inklappen, kiesHoofd, koppelKandidaten, koppelVoorstellen, lijktOp, paarSleutel, werkgeverId, werkgeversTekst, werkgeverTelling } from "./concern";
import { bedrijfSleutel, type Klant } from "./klanten";

const klant = (bedrijf: string, extra: Partial<Klant> = {}): Klant => ({
  id: `id-${bedrijf}`, bedrijf, sleutel: bedrijfSleutel(bedrijf), status: "klant", contactpersoon: null, email: null, telefoon: null, eigenaar: null, bron: null,
  startdatum: null, offerte_retour: false, contract_retour: false, formulieren_retour: false, koppeling: false, facturatie: false, stand: null,
  volgende_actie: null, volgende_actie_op: null, laatste_contact_op: null, laatste_contact: null, notitie: null, lead_id: null, created_by: null,
  created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", ...extra,
});

// Eén concern met drie bv's (één nog in de offertefase), en twee losse werkgevers.
const groep = klant("Vermeulen Groep");
const transport = klant("Vermeulen Transport B.V.", { hoofd_id: groep.id });
const logistiek = klant("Vermeulen Logistiek B.V.", { hoofd_id: groep.id });
const vastgoed = klant("Vermeulen Vastgoed B.V.", { hoofd_id: groep.id, status: "offerte" });
const bakker = klant("Bakkerij De Korenaar");
const lead = klant("Zorggroep Oost", { status: "lead" });
const BORD = [transport, bakker, groep, vastgoed, lead, logistiek];

describe("werkgevers en concerns", () => {
  it("de werkgever is het hoofdbedrijf, of de kaart zelf", () => {
    expect(werkgeverId(transport)).toBe(groep.id);
    expect(werkgeverId(groep)).toBe(groep.id);
    expect(werkgeverId(bakker)).toBe(bakker.id);
  });

  it("zet de bv's per hoofdbedrijf bij elkaar, op naam", () => {
    const c = concerns(BORD);
    expect([...c.keys()]).toEqual([groep.id]);
    expect(c.get(groep.id)?.hoofd).toBe(groep);
    expect(c.get(groep.id)?.leden.map((k) => k.bedrijf)).toEqual(["Vermeulen Logistiek B.V.", "Vermeulen Transport B.V.", "Vermeulen Vastgoed B.V."]);
  });

  it("kent het hoofdbedrijf niet als dat buiten de lijst valt", () => {
    const c = concerns([transport, bakker]);
    expect(c.get(groep.id)?.hoofd).toBeNull();
    expect(c.get(groep.id)?.leden).toEqual([transport]);
  });
});

describe("tellen", () => {
  it("telt een concern één keer per kolom, en één keer in het totaal", () => {
    const t = werkgeverTelling(BORD);
    // Zes kaarten, drie werkgevers. Klant: Vermeulen (drie kaarten) en de bakker.
    expect(t.kaarten).toBe(6);
    expect(t.werkgevers).toBe(3);
    expect(t.klant).toBe(2);
    // Vermeulen is klant én er ligt een offerte uit voor de vierde bv.
    expect(t.offerte).toBe(1);
    expect(t.lead).toBe(1);
    expect(t.inactief).toBe(0);
  });

  it("zonder koppelingen is elke kaart een werkgever", () => {
    const los = BORD.map((k) => ({ ...k, hoofd_id: null }));
    expect(werkgeverTelling(los).klant).toBe(4);
    expect(aantalWerkgevers(los)).toBe(6);
  });

  it("zegt het in woorden", () => {
    expect(werkgeversTekst(1, 1)).toBe("1 werkgever");
    expect(werkgeversTekst(3, 6)).toBe("3 werkgevers · 6 bv's");
    expect(werkgeversTekst(2, 2, ["klant", "klanten"])).toBe("2 klanten");
  });

  it("houdt de bv's van één werkgever bij elkaar, het hoofdbedrijf eerst, op de plek van de eerste kaart", () => {
    expect(bijElkaar([transport, bakker, groep, lead, logistiek]).map((k) => k.bedrijf)).toEqual([
      "Vermeulen Groep", "Vermeulen Transport B.V.", "Vermeulen Logistiek B.V.", "Bakkerij De Korenaar", "Zorggroep Oost",
    ]);
  });
});

describe("inklappen", () => {
  const kolom = [transport, bakker, groep, logistiek];

  it("toont per werkgever alleen de eerste kaart, het hoofdbedrijf, met de bv's erachter", () => {
    const r = inklappen(kolom);
    expect(r.map((x) => x.kaart.bedrijf)).toEqual(["Vermeulen Groep", "Bakkerij De Korenaar"]);
    expect(r[0].bvs.map((k) => k.bedrijf)).toEqual(["Vermeulen Transport B.V.", "Vermeulen Logistiek B.V."]);
    expect(r[1].bvs).toEqual([]);
  });

  it("klapt een concern uit op verzoek, of alles bij zoeken", () => {
    const open = inklappen(kolom, new Set([groep.id]));
    expect(open.map((x) => [x.kaart.bedrijf, x.kind])).toEqual([
      ["Vermeulen Groep", false], ["Vermeulen Transport B.V.", true], ["Vermeulen Logistiek B.V.", true], ["Bakkerij De Korenaar", false],
    ]);
    expect(inklappen(kolom, new Set(), true)).toHaveLength(4);
  });

  it("staat het hoofdbedrijf in een andere kolom, dan is de eerste bv de kaart die je ziet", () => {
    const r = inklappen([vastgoed, lead]);
    expect(r.map((x) => x.kaart.bedrijf)).toEqual(["Vermeulen Vastgoed B.V.", "Zorggroep Oost"]);
    expect(r[0].bvs).toEqual([]);
  });
});

describe("wie hoort bij wie", () => {
  const a = klant("Jansen Bouw B.V.", { email: "p.jansen@jansengroep.nl", telefoon: "040 123 45 67" });

  it("herkent hetzelfde domein, ook via de website of het factuuradres", () => {
    expect(lijktOp(a, klant("Infra Zuid", { email: "info@jansengroep.nl" }))).toBe("zelfde domein (jansengroep.nl)");
    expect(lijktOp(a, klant("Infra Zuid", { website: "https://www.jansengroep.nl/infra" }))).toBe("zelfde domein (jansengroep.nl)");
    expect(lijktOp(a, klant("Infra Zuid", { factuur_email: "facturen@jansengroep.nl" }))).toBe("zelfde domein (jansengroep.nl)");
  });

  it("ziet een gratis mailadres niet als aanwijzing", () => {
    expect(lijktOp(klant("Alfa", { email: "piet@gmail.com" }), klant("Beta", { email: "kees@gmail.com" }))).toBeNull();
  });

  it("herkent hetzelfde telefoonnummer, hoe het ook geschreven is", () => {
    expect(lijktOp(a, klant("Infra Zuid", { telefoon: "+31 40-1234567" }))).toBe("zelfde telefoonnummer");
  });

  it("herkent hetzelfde bezoekadres", () => {
    expect(lijktOp(klant("Alfa", { bezoekadres: "Kanaaldijk 12", bezoek_postcode: "5611 AB" }), klant("Beta", { bezoekadres: "kanaaldijk 12", bezoek_postcode: "5611ab" }))).toBe("zelfde bezoekadres");
  });

  it("herkent een naam die met hetzelfde woord begint, maar niet op een algemeen woord", () => {
    expect(lijktOp(klant("Jansen Bouw B.V."), klant("Jansen Infra B.V."))).toBe('naam begint ook met "jansen"');
    expect(lijktOp(klant("Van der Valk Hotels"), klant("Valk Vastgoed"))).toBe('naam begint ook met "valk"');
    expect(lijktOp(klant("Bakkerij De Korenaar"), klant("Bakkerij Het Stoepje"))).toBeNull();
    expect(lijktOp(klant("Zorggroep Oost"), klant("Zorggroep West"))).toBeNull();
  });

  it("biedt alles aan behalve de kaart zelf en het eigen concern, met wat erbij lijkt te horen bovenaan", () => {
    const k = koppelKandidaten(groep, [...BORD, klant("Vermeulen Reizen")]);
    expect(k.map((x) => x.klant.bedrijf)).toEqual(["Vermeulen Reizen", "Bakkerij De Korenaar", "Zorggroep Oost"]);
    expect(k[0].reden).toBe('naam begint ook met "vermeulen"');
    expect(k[1].reden).toBeNull();
  });

  it("stelt alleen paren voor met een sterke aanwijzing, één keer, en niet wat al gekoppeld of weggeklikt is", () => {
    const x = klant("Jansen Bouw B.V.", { email: "p@jansengroep.nl", telefoon: "040 123 45 67" });
    const y = klant("Jansen Infra B.V.", { email: "k@jansengroep.nl", telefoon: "040 123 45 67" });
    const z = klant("Jansen Reizen");
    const v = koppelVoorstellen([x, y, z, bakker]);
    expect(v).toHaveLength(1);
    expect([v[0].a.bedrijf, v[0].b.bedrijf, v[0].reden]).toEqual(["Jansen Bouw B.V.", "Jansen Infra B.V.", "zelfde domein (jansengroep.nl)"]);
    expect(koppelVoorstellen([x, { ...y, hoofd_id: x.id }, z])).toEqual([]);
    expect(koppelVoorstellen([x, y], new Set([paarSleutel(y.id, x.id)]))).toEqual([]);
  });

  it("kiest het hoofdbedrijf: de naam die het zegt, dan wie het verst is, dan de oudste kaart", () => {
    const holding = klant("Jansen Holding B.V.", { status: "lead" });
    const bouw = klant("Jansen Bouw B.V.", { status: "klant" });
    expect(kiesHoofd(bouw, holding)).toBe(holding);
    const infra = klant("Jansen Infra B.V.", { status: "offerte" });
    expect(kiesHoofd(infra, bouw)).toBe(bouw);
    expect(kiesHoofd(klant("Gestopt", { status: "inactief" }), klant("Nieuw", { status: "lead" })).bedrijf).toBe("Nieuw");
    const oud = klant("Alfa", { created_at: "2026-01-01T00:00:00Z" });
    expect(kiesHoofd(klant("Beta"), oud)).toBe(oud);
  });
});
