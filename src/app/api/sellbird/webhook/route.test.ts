import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { nepRepo } from "@/lib/sellbirdNepRepo";
import { emailHash, onderteken } from "@/lib/sellbird";

/*
 * Het webhook-endpoint van begin tot eind, met een nep-database in het
 * geheugen in plaats van Supabase en een spion in plaats van Resend. De vier
 * gevallen uit de opdracht: geldige handtekening, ongeldige handtekening,
 * dubbel event en opt-out; plus een positieve reactie en een gewist adres.
 */

const nep = vi.hoisted(() => ({ huidig: null as ReturnType<typeof import("@/lib/sellbirdNepRepo").nepRepo> | null, mails: [] as unknown[], waarschuwingen: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ serviceRoleAvailable: () => true, supabaseAdmin: () => ({}) }));
vi.mock("@/lib/sellbirdRepo", () => ({ supabaseRepo: () => nep.huidig!.repo }));
vi.mock("@/lib/mail", () => ({
  notifyAcquisitieReactie: async (m: unknown) => {
    nep.mails.push(m);
    return { ok: true };
  },
  notifyAcquisitieBeschermd: async (m: unknown) => {
    nep.waarschuwingen.push(m);
    return { ok: true };
  },
}));

const { POST } = await import("./route");

const GEHEIM = "test-geheim-dat-lang-genoeg-is-0123456789";

function event(type: string, data: Record<string, unknown>, id = `evt_${type.replace(".", "_")}_1`) {
  return {
    id, type, created_at: "2026-12-10T09:30:00", api_version: "2026-11-22",
    data: {
      person: { id: "p_1", email: "sam@voorbeeld.nl", name: "Sam de Vries", title: "HR-manager", company: "Voorbeeld Zorg B.V.", stage: "new", source: "cold_email" },
      ...data,
    },
  };
}

function verzoek(body: string, handtekening: string | null) {
  const headers = new Headers({ "content-type": "application/json", "sellbird-event": "x" });
  if (handtekening !== null) headers.set("sellbird-signature", handtekening);
  return new NextRequest("http://localhost/api/sellbird/webhook", { method: "POST", body, headers });
}

async function stuur(e: unknown, opties: { geheim?: string; t?: number } = {}) {
  const body = JSON.stringify(e);
  const res = await POST(verzoek(body, onderteken(opties.geheim ?? GEHEIM, body, opties.t)));
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

beforeEach(() => {
  nep.huidig = nepRepo();
  nep.mails = [];
  nep.waarschuwingen = [];
  vi.stubEnv("SELLBIRD_WEBHOOK_SECRET", GEHEIM);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/sellbird/webhook", () => {
  it("geldige handtekening: maakt bedrijf, contact, lead en een regel in de tijdlijn", async () => {
    const { status, json } = await stuur(event("lead.created", { found_via: "discovery" }));
    expect(status).toBe(200);
    expect(json.uitkomst).toBe("verwerkt");
    const { db } = nep.huidig!;
    expect(db.bedrijven).toHaveLength(1);
    expect(db.bedrijven[0]).toMatchObject({ naam: "Voorbeeld Zorg B.V.", bron: "sellbird" });
    expect(db.contacten[0]).toMatchObject({ naam: "Sam de Vries", email: "sam@voorbeeld.nl", functie: "HR-manager", sellbird_id: "p_1" });
    expect(db.leads[0]).toMatchObject({ fase: "benaderd", sellbird_person_id: "p_1", bron: "cold_email", bedrijf_id: db.bedrijven[0].id, contact_id: db.contacten[0].id });
    expect(db.activiteiten.map((a) => [a.soort, a.contact_id])).toEqual([["aangemaakt", db.contacten[0].id]]);
    expect(db.events.get("evt_lead_created_1")?.verwerkt_at).toBeTruthy();
  });

  describe("één kaart per bedrijf (0073)", () => {
    const tweede = { id: "p_2", email: "kim@voorbeeld.nl", name: "Kim Jansen", title: "Directeur", company: "Voorbeeld Zorg B.V.", stage: "new", source: "cold_email" };

    it("een tweede persoon bij hetzelfde bedrijf: één lead, twee contacten, en de tijdlijn zegt wie erbij kwam", async () => {
      await stuur(event("lead.created", {}));
      await stuur(event("lead.created", { person: tweede }, "evt_2"));
      const { db } = nep.huidig!;
      expect(db.bedrijven).toHaveLength(1);
      expect(db.contacten.map((c) => c.naam)).toEqual(["Sam de Vries", "Kim Jansen"]);
      expect(db.leads).toHaveLength(1);
      expect(db.leads[0].bedrijf_id).toBe(db.bedrijven[0].id);
      expect(db.activiteiten.map((a) => [a.soort, a.contact_id])).toEqual([["aangemaakt", db.contacten[0].id], ["aangemaakt", db.contacten[1].id]]);
      // Dezelfde persoon nog eens: geen derde regel.
      await stuur(event("lead.created", { person: tweede }, "evt_3"));
      expect(db.activiteiten).toHaveLength(2);
    });

    it("een antwoord van de tweede persoon komt op dezelfde kaart, met zijn naam in de melding", async () => {
      await stuur(event("lead.created", {}));
      await stuur(event("reply.received", { person: tweede, intent: "interested", text: "Bel mij maar." }, "evt_reply_2"));
      const { db } = nep.huidig!;
      expect(db.leads).toHaveLength(1);
      expect(db.leads[0].fase).toBe("gereageerd");
      const antwoord = db.activiteiten.find((a) => a.soort === "antwoord");
      expect(antwoord?.contact_id).toBe(db.contacten[1].id);
      expect(nep.mails[0]).toMatchObject({ bedrijf: "Voorbeeld Zorg B.V.", contact: "Kim Jansen" });
    });

    it("een afmelding van één persoon wijst het bedrijf niet af zolang een ander nog meedoet; van de laatste wel", async () => {
      await stuur(event("lead.created", {}));
      await stuur(event("lead.created", { person: tweede }, "evt_2"));
      await stuur(event("reply.received", { person: tweede, intent: "unsubscribe", text: "Geen interesse." }, "evt_af_2"));
      const { db } = nep.huidig!;
      expect(db.contacten[1].opt_out).toBe(true);
      expect(db.leads[0].fase).toBe("benaderd");
      expect(db.activiteiten.filter((a) => a.soort === "fasewijziging")).toHaveLength(0);
      // Sam, de laatste die nog meedeed, meldt zich ook af: nu is het bedrijf afgewezen.
      await stuur(event("reply.received", { intent: "unsubscribe", text: "Stop maar." }, "evt_af_1"));
      expect(db.contacten[0].opt_out).toBe(true);
      expect(db.leads[0].fase).toBe("afgewezen");
    });

    it("personen zonder bedrijf en zonder bedrijfsdomein komen niet samen op één kaart", async () => {
      await stuur(event("lead.created", { person: { id: "p_g1", email: "anna@gmail.com", name: "Anna", title: "", company: "", stage: "new", source: "import" } }, "evt_g1"));
      await stuur(event("lead.created", { person: { id: "p_g2", email: "bram@hotmail.com", name: "Bram", title: "", company: "", stage: "new", source: "import" } }, "evt_g2"));
      const { db } = nep.huidig!;
      expect(db.bedrijven.map((b) => b.naam)).toEqual(["Onbekend bedrijf", "Onbekend bedrijf"]);
      expect(db.leads).toHaveLength(2);
    });
  });

  it("ongeldige handtekening: 401 en er wordt niets opgeslagen", async () => {
    const { status } = await stuur(event("lead.created", {}), { geheim: "een-ander-geheim" });
    expect(status).toBe(401);
    expect(nep.huidig!.db.events.size).toBe(0);
    expect(nep.huidig!.db.leads).toHaveLength(0);
  });

  it("zonder handtekening, met een gewijzigde body of te oud: 401", async () => {
    const body = JSON.stringify(event("lead.created", {}));
    expect((await POST(verzoek(body, null))).status).toBe(401);
    const goed = onderteken(GEHEIM, body);
    expect((await POST(verzoek(body.replace("Sam", "Kim"), goed))).status).toBe(401);
    const oud = Math.floor(Date.now() / 1000) - 301;
    expect((await stuur(event("lead.created", {}), { t: oud })).status).toBe(401);
    expect(nep.huidig!.db.events.size).toBe(0);
  });

  it("zonder SELLBIRD_WEBHOOK_SECRET: 503, niets aannemen", async () => {
    vi.stubEnv("SELLBIRD_WEBHOOK_SECRET", "");
    const { status } = await stuur(event("lead.created", {}));
    expect(status).toBe(503);
    expect(nep.huidig!.db.events.size).toBe(0);
  });

  it("lead.created met bedrijfsgegevens: website, plaats, branche, telefoon en het bord", async () => {
    const { status } = await stuur(event("lead.created", {
      found_via: "known_company_backfill",
      person: { id: "p_9", email: "info@primatch.nl", name: "", title: "General inbox", company: "Primatch", stage: "new", source: "cold_email", phone: "", linkedin_url: "", email_status: "verified" },
      company: { id: "c_9", name: "Primatch", domain: "primatch.nl", website: "https://primatch.nl/", location: "Tilburg, Netherlands", industry: "employment_agency", company_size: "", phone: "+31 13 123 4567", source: "discover:osm", source_url: "https://www.openstreetmap.org/node/1" },
    }));
    expect(status).toBe(200);
    const { db } = nep.huidig!;
    expect(db.bedrijven[0]).toMatchObject({ naam: "Primatch", website: "https://primatch.nl/", plaats: "Tilburg", branche: "Uitzendbureau", segment: "flex" });
    // Een algemene postbus is de receptie: het nummer van het bedrijf komt op het contact, in het Nederlands benoemd.
    expect(db.contacten[0]).toMatchObject({ email: "info@primatch.nl", functie: "Algemene postbus", telefoon: "+31 13 123 4567", email_geverifieerd: true });
  });

  it("een tweede aankondiging vult aan wat leeg is, zonder tweede tijdlijnregel en zonder het bord te overschrijven", async () => {
    await stuur(event("lead.created", {}));
    const { db } = nep.huidig!;
    expect(db.bedrijven[0]).toMatchObject({ website: null, plaats: null, branche: null, segment: "mkb" });
    // Het team zet het bedrijf intussen met de hand op het partnerbord.
    db.bedrijven[0].segment = "partner";
    db.bedrijven[0].plaats = "Best";
    await stuur(event("lead.created", {
      company: { name: "Voorbeeld Zorg B.V.", website: "https://voorbeeldzorg.nl", location: "Boxtel", industry: "nursing_home", phone: "+31 411 000 000" },
    }, "evt_lead_created_2"));
    expect(db.leads).toHaveLength(1);
    expect(db.activiteiten.filter((a) => a.soort === "aangemaakt")).toHaveLength(1);
    // Wat leeg was is gevuld, wat het team invulde staat nog: en het bord blijft partner, ook al zegt de branche zorg.
    expect(db.bedrijven[0]).toMatchObject({ website: "https://voorbeeldzorg.nl", plaats: "Best", branche: "Zorginstelling", segment: "partner" });
    expect(db.contacten[0].telefoon).toBe("+31 411 000 000");
  });

  it("dubbel event: tweede levering doet niets en geeft toch 200", async () => {
    const e = event("reply.received", { intent: "question", text: "Wat kost het?", conversation_id: "c1", needs_you: false });
    expect((await stuur(e)).json.uitkomst).toBe("verwerkt");
    const tweede = await stuur(e);
    expect(tweede.status).toBe(200);
    expect(tweede.json.uitkomst).toBe("dubbel");
    const { db } = nep.huidig!;
    expect(db.leads).toHaveLength(1);
    expect(db.activiteiten.filter((a) => a.soort === "antwoord")).toHaveLength(1);
  });

  it("opt-out: contact afgemeld, lead naar afgewezen, geen melding", async () => {
    await stuur(event("lead.created", {}));
    const { status } = await stuur(event("reply.received", { intent: "unsubscribe", text: "Haal me van de lijst." }));
    expect(status).toBe(200);
    const { db } = nep.huidig!;
    expect(db.contacten[0].opt_out).toBe(true);
    expect(db.contacten[0].opt_out_at).toBeTruthy();
    expect(db.leads[0].fase).toBe("afgewezen");
    expect(db.activiteiten.map((a) => a.soort)).toEqual(["aangemaakt", "antwoord", "afmelding", "fasewijziging"]);
    // De regels over de persoon dragen zijn contact; de fasewijziging gaat over het bedrijf.
    expect(db.activiteiten.map((a) => a.contact_id)).toEqual([db.contacten[0].id, db.contacten[0].id, db.contacten[0].id, null]);
    expect(nep.mails).toHaveLength(0);
  });

  it("positieve reactie: naar gereageerd, klaar om toe te wijzen, één melding", async () => {
    await stuur(event("lead.created", {}));
    await stuur(event("reply.received", { intent: "interested", text: "Klinkt goed, bel me maar.", campaign_id: "zorg-q1" }));
    const { db } = nep.huidig!;
    expect(db.leads[0]).toMatchObject({ fase: "gereageerd", campagne: "zorg-q1", eigenaar: null });
    expect(db.leads[0].positief_at).toBeTruthy();
    expect(nep.mails).toEqual([{ leadId: db.leads[0].id, bedrijf: "Voorbeeld Zorg B.V.", contact: "Sam de Vries", antwoord: "Klinkt goed, bel me maar." }]);
    // Een tweede positief antwoord meldt niet opnieuw.
    await stuur(event("reply.received", { intent: "accepted_offer", text: "Akkoord" }, "evt_2"));
    expect(nep.mails).toHaveLength(1);
  });

  it("afspraak: fase afspraak met de datum als volgende opvolging", async () => {
    await stuur(event("meeting.booked", { meeting: { id: "m1", starts_at: "2026-12-15T10:00", note: "" }, emails_cancelled: 2 }));
    expect(nep.huidig!.db.leads[0]).toMatchObject({ fase: "afspraak", volgende_opvolging: "2026-12-15" });
  });

  it("stage.changed gaat nooit terug en overschrijft geen klant", async () => {
    await stuur(event("stage.changed", { from: "new", to: "won", by: "you", reason: "getekend" }, "evt_a"));
    await stuur(event("stage.changed", { from: "won", to: "talking", by: "you", reason: "" }, "evt_b"));
    await stuur(event("stage.changed", { from: "talking", to: "lost", by: "sellbird", reason: "" }, "evt_c"));
    expect(nep.huidig!.db.leads[0].fase).toBe("klant");
  });

  it("gewist adres: event wel vastgelegd (zonder inhoud), maar niemand opnieuw aangemaakt", async () => {
    nep.huidig!.db.blokkades.add(emailHash("Sam@Voorbeeld.nl"));
    const { status, json } = await stuur(event("lead.created", {}));
    expect(status).toBe(200);
    expect(json.uitkomst).toBe("geblokkeerd");
    expect(nep.huidig!.db.leads).toHaveLength(0);
    expect(nep.huidig!.db.events.get("evt_lead_created_1")?.payload).toBeNull();
  });

  it("een regeleinde achter het geheim in Vercel telt niet mee", async () => {
    vi.stubEnv("SELLBIRD_WEBHOOK_SECRET", `${GEHEIM}\n`);
    const { status } = await stuur({ id: "evt_ping_nl", type: "test.ping", created_at: "2026-12-10T09:30:00", data: {} });
    expect(status).toBe(200);
  });

  it("alleen witruimte als geheim: 503", async () => {
    vi.stubEnv("SELLBIRD_WEBHOOK_SECRET", " \n");
    expect((await stuur(event("lead.created", {}))).status).toBe(503);
  });

  it("test.ping van de knop in Sellbird: 200, niets opgeslagen", async () => {
    const { status, json } = await stuur({ id: "evt_ping", type: "test.ping", created_at: "2026-12-10T09:30:00", data: {} });
    expect(status).toBe(200);
    expect(json.uitkomst).toBe("test");
    expect(nep.huidig!.db.events.size).toBe(0);
  });

  it("mislukte verwerking: 500, en een nieuwe levering wordt opnieuw verwerkt", async () => {
    const { repo } = nep.huidig!;
    const echt = repo.maakLead;
    repo.maakLead = async () => {
      throw new Error("database even weg");
    };
    expect((await stuur(event("lead.created", {}))).status).toBe(500);
    expect(nep.huidig!.db.events.get("evt_lead_created_1")?.fout).toContain("database even weg");
    repo.maakLead = echt;
    const opnieuw = await stuur(event("lead.created", {}));
    expect(opnieuw.json.uitkomst).toBe("verwerkt");
    expect(nep.huidig!.db.leads).toHaveLength(1);
  });

  describe("bestaande relaties (0069): nooit als koude lead", () => {
    const klant = { bron: "klantenbord", sleutel: "voorbeeld zorg", email: "info@voorbeeld.nl", domein: "voorbeeld.nl" };

    it("een contact op het domein van een klant: geen lead, geen inhoud bewaard, één waarschuwing", async () => {
      nep.huidig!.db.beschermd.push(klant);
      const r = await stuur(event("lead.created", {}));
      expect(r.status).toBe(200);
      expect(r.json.uitkomst).toBe("beschermd");
      const { db } = nep.huidig!;
      expect(db.leads).toHaveLength(0);
      expect(db.contacten).toHaveLength(0);
      expect(db.bedrijven).toHaveLength(0);
      expect(db.events.get("evt_lead_created_1")).toMatchObject({ payload: null });
      expect(db.events.get("evt_lead_created_1")?.verwerkt_at).toBeTruthy();
      expect(nep.waarschuwingen).toHaveLength(1);
      expect(nep.waarschuwingen[0]).toMatchObject({ email: "sam@voorbeeld.nl", bron: "klantenbord", waarop: "domein", waarde: "voorbeeld.nl" });

      // Een volgend event over dezelfde persoon: nog steeds niets, en geen tweede waarschuwing.
      const r2 = await stuur(event("reply.received", { intent: "interested", text: "Ja graag" }));
      expect(r2.json.uitkomst).toBe("beschermd");
      expect(db.leads).toHaveLength(0);
      expect(nep.waarschuwingen).toHaveLength(1);
      expect(nep.mails).toHaveLength(0);
      expect(db.gezien.get("sam@voorbeeld.nl")?.aantal).toBe(2);
    });

    it("herkent ook een brochure-aanvrager op bedrijfsnaam, zonder domein (gratis mail)", async () => {
      nep.huidig!.db.beschermd.push({ bron: "brochure", sleutel: "voorbeeld zorg", email: "sam@gmail.com", domein: null });
      const r = await stuur(event("lead.created", {}));
      expect(r.json.uitkomst).toBe("beschermd");
      expect(nep.waarschuwingen[0]).toMatchObject({ bron: "brochure", waarop: "bedrijfsnaam" });
    });

    it("een onbekend bedrijf gaat gewoon door", async () => {
      nep.huidig!.db.beschermd.push({ bron: "klantenbord", sleutel: "iets anders", email: "a@anders.nl", domein: "anders.nl" });
      const r = await stuur(event("lead.created", {}));
      expect(r.json.uitkomst).toBe("verwerkt");
      expect(nep.waarschuwingen).toHaveLength(0);
    });

    it("een koude lead die zelf een offerte kreeg, loopt door (zijn adres staat nu in de offertes)", async () => {
      await stuur(event("lead.created", {}));
      const { db } = nep.huidig!;
      db.leads[0].offerte_id = "11111111-1111-4111-8111-111111111111";
      db.beschermd.push({ bron: "offerte", sleutel: "voorbeeld zorg", email: "sam@voorbeeld.nl", domein: "voorbeeld.nl" });
      const r = await stuur(event("stage.changed", { from: "proposal", to: "won", by: "user" }, "evt_won"));
      expect(r.json.uitkomst).toBe("verwerkt");
      expect(nep.waarschuwingen).toHaveLength(0);
    });
  });
});
