import { describe, expect, it } from "vitest";
import { alleRijen, BLOK } from "./alleRijen";

/** Een nep-tabel die net als Supabase nooit meer dan BLOK rijen per verzoek teruggeeft. */
function tabel(aantal: number) {
  const vragen: [number, number][] = [];
  const blok = async (van: number, tot: number) => {
    vragen.push([van, tot]);
    const eind = Math.min(tot + 1, van + BLOK, aantal);
    return { data: Array.from({ length: Math.max(0, eind - van) }, (_, i) => ({ id: van + i })), error: null };
  };
  return { blok, vragen };
}

describe("alle rijen ophalen voorbij de grens van 1000", () => {
  it("haalt 2137 rijen op in drie blokken, zonder dubbele", async () => {
    const t = tabel(2137);
    const { rijen, fout } = await alleRijen<{ id: number }>(t.blok);
    expect(fout).toBeNull();
    expect(rijen).toHaveLength(2137);
    expect(new Set(rijen.map((r) => r.id)).size).toBe(2137);
    expect(t.vragen).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("stopt na één verzoek als er minder dan een blok is", async () => {
    const t = tabel(364);
    const { rijen } = await alleRijen(t.blok);
    expect(rijen).toHaveLength(364);
    expect(t.vragen).toHaveLength(1);
  });

  it("vraagt bij precies een vol blok nog één keer, en krijgt dan niets", async () => {
    const t = tabel(1000);
    const { rijen } = await alleRijen(t.blok);
    expect(rijen).toHaveLength(1000);
    expect(t.vragen).toHaveLength(2);
  });

  it("houdt zich aan het maximum", async () => {
    const t = tabel(5000);
    const { rijen } = await alleRijen(t.blok, { max: 1500 });
    expect(rijen).toHaveLength(1500);
    expect(t.vragen).toEqual([[0, 999], [1000, 1499]]);
  });

  it("geeft een fout door met wat er al binnen was", async () => {
    let n = 0;
    const { rijen, fout } = await alleRijen(async () => (n++ === 0 ? { data: Array.from({ length: BLOK }, (_, i) => ({ id: i })), error: null } : { data: null, error: { message: "kapot" } }));
    expect(rijen).toHaveLength(BLOK);
    expect(fout?.message).toBe("kapot");
  });
});
