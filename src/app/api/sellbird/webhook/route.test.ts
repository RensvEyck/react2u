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

const nep = vi.hoisted(() => ({ huidig: null as ReturnType<typeof import("@/lib/sellbirdNepRepo").nepRepo> | null, mails: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ serviceRoleAvailable: () => true, supabaseAdmin: () => ({}) }));
vi.mock("@/lib/sellbirdRepo", () => ({ supabaseRepo: () => nep.huidig!.repo }));
vi.mock("@/lib/mail", () => ({
  notifyAcquisitieReactie: async (m: unknown) => {
    nep.mails.push(m);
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
    expect(db.leads[0]).toMatchObject({ fase: "benaderd", sellbird_person_id: "p_1", bron: "cold_email" });
    expect(db.activiteiten.map((a) => a.soort)).toEqual(["aangemaakt"]);
    expect(db.events.get("evt_lead_created_1")?.verwerkt_at).toBeTruthy();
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
});
