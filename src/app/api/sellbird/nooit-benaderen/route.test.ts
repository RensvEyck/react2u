import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const nep = vi.hoisted(() => ({ rijen: [] as unknown[], fout: null as null | { message: string } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  serviceRoleAvailable: () => true,
  supabaseAdmin: () => ({ rpc: async () => ({ data: nep.fout ? null : nep.rijen, error: nep.fout }) }),
}));

const { GET } = await import("./route");
const TOKEN = "sync-token-dat-lang-genoeg-is-1234567890";
const vraag = (auth?: string) => GET(new NextRequest("http://localhost/api/sellbird/nooit-benaderen", { headers: auth ? { authorization: auth } : {} }));

beforeEach(() => {
  nep.rijen = [
    { bron: "klantenbord", sleutel: "korenaar", email: "fatima@korenaar.nl", domein: "korenaar.nl" },
    { bron: "bellijst", sleutel: null, email: "piet@gmail.com", domein: null },
  ];
  nep.fout = null;
  vi.stubEnv("SELLBIRD_SYNC_TOKEN", TOKEN);
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/sellbird/nooit-benaderen", () => {
  it("met het juiste token: domeinen en adressen, één per regel, niet gecachet", async () => {
    const r = await vraag(`Bearer ${TOKEN}`);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("korenaar.nl\npiet@gmail.com\n");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("een regeleinde of spatie rond het token in Vercel telt niet mee", async () => {
    vi.stubEnv("SELLBIRD_SYNC_TOKEN", `${TOKEN}\n`);
    expect((await vraag(`Bearer ${TOKEN}`)).status).toBe(200);
    vi.stubEnv("SELLBIRD_SYNC_TOKEN", `  ${TOKEN} `);
    expect((await vraag(`Bearer ${TOKEN}`)).status).toBe(200);
  });

  it("zonder of met een verkeerd token: 401 en geen lijst", async () => {
    expect((await vraag()).status).toBe(401);
    const r = await vraag("Bearer verkeerd-token-verkeerd-token-1234");
    expect(r.status).toBe(401);
    expect(await r.text()).not.toContain("korenaar");
  });

  it("zonder token in de omgeving: 503", async () => {
    vi.stubEnv("SELLBIRD_SYNC_TOKEN", "");
    expect((await vraag(`Bearer ${TOKEN}`)).status).toBe(503);
  });

  it("databasefout: 500, nooit een lege lijst met 200", async () => {
    nep.fout = { message: "weg" };
    const r = await vraag(`Bearer ${TOKEN}`);
    expect(r.status).toBe(500);
  });
});
