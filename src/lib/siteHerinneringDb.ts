import "server-only";
import { randomBytes } from "crypto";
import { MAX_PER_ADRES, isHerinneringSite, type Herinnering } from "./siteHerinnering";
import { serviceRoleAvailable, supabaseAdmin } from "./supabase/admin";
import { supabasePublic } from "./supabase/public";

/**
 * De tabel site_herinneringen (migratie 0074). Aanmelden schrijft met de
 * service-role-sleutel: niemand anders mag een rij maken, zodat het token in
 * de bevestigingsmail niet door een buitenstaander te kiezen is. De aanroeper
 * (herinneringActions.ts) doet eerst de honeypot, de limiet per IP en de
 * controle van de invoer. Bekijken, bevestigen en stoppen lopen met de
 * publieke sleutel via functies met het token als sleutel.
 */

type Rij = { token: string; bevestigd_at: string | null; site: string; datum: string; maanden: number | null };

export type Aangemeld =
  /** `token` is null als deze herinnering al aan stond: dan hoeft er geen mail uit. */
  | { ok: true; token: string | null }
  | { ok: false; reden: "uit" | "vol" | "fout" };

const ontbreekt = (code: string | undefined) => code === "PGRST205" || code === "42P01";

export async function meldAan(h: Herinnering, email: string, eindigt: string): Promise<Aangemeld> {
  if (!serviceRoleAvailable()) return { ok: false, reden: "uit" };
  const sb = supabaseAdmin();
  const adres = email.toLowerCase();
  const { data, error } = await sb.from("site_herinneringen").select("token, bevestigd_at, site, datum, maanden").eq("email", adres);
  if (error) {
    if (!ontbreekt(error.code)) console.error("[herinnering] ophalen mislukt:", error.message);
    return { ok: false, reden: ontbreekt(error.code) ? "uit" : "fout" };
  }
  const rijen = (data || []) as Rij[];
  const zelfde = rijen.find((r) => r.site === h.site && r.datum === h.datum && (r.maanden ?? null) === h.maanden);
  // Nog niet bevestigd: dezelfde link nog een keer. Al bevestigd: niets te doen.
  if (zelfde) return { ok: true, token: zelfde.bevestigd_at ? null : zelfde.token };
  if (rijen.length >= MAX_PER_ADRES) return { ok: false, reden: "vol" };

  const token = randomBytes(24).toString("hex");
  const { error: fout } = await sb.from("site_herinneringen").insert({ site: h.site, email: adres, datum: h.datum, maanden: h.maanden, token, eindigt_op: eindigt });
  if (fout) {
    // Twee keer tegelijk geklikt: de eerste won, en die stuurt de mail.
    if (fout.code === "23505") return { ok: true, token: null };
    console.error("[herinnering] aanmelden mislukt:", fout.message);
    return { ok: false, reden: "fout" };
  }
  return { ok: true, token };
}

export type Stand = Herinnering & { bevestigd: boolean; verstuurd: string[] };

function stand(data: unknown): Stand | null {
  const d = data as { site?: string; datum?: string; maanden?: number | null; bevestigd?: boolean; verstuurd?: string[] } | null;
  if (!d || typeof d.site !== "string" || !isHerinneringSite(d.site) || typeof d.datum !== "string") return null;
  return { site: d.site, datum: d.datum, maanden: d.maanden ?? null, bevestigd: Boolean(d.bevestigd), verstuurd: Array.isArray(d.verstuurd) ? d.verstuurd : [] };
}

const TOKEN = /^[a-f0-9]{48}$/;

/** De aanmelding achter een link uit de mail, of null als de link niet (meer) bestaat. */
export async function bekijk(token: string): Promise<Stand | null> {
  if (!TOKEN.test(token)) return null;
  const { data, error } = await supabasePublic().rpc("site_herinnering_bekijken", { p_token: token });
  return error ? null : stand(data);
}

export async function bevestig(token: string): Promise<Stand | null> {
  if (!TOKEN.test(token)) return null;
  const { data, error } = await supabasePublic().rpc("site_herinnering_bevestigen", { p_token: token });
  return error ? null : stand(data);
}

/** Stoppen haalt de aanmelding weg; true als er iets weg was te halen. */
export async function stop(token: string): Promise<boolean> {
  if (!TOKEN.test(token)) return false;
  const { data, error } = await supabasePublic().rpc("site_herinnering_stoppen", { p_token: token });
  return !error && data === true;
}
