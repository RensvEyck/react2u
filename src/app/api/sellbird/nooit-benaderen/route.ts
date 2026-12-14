import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serviceRoleAvailable, supabaseAdmin } from "@/lib/supabase/admin";
import { nooitBenaderenLijst, type BeschermdRij } from "@/lib/beschermd";
import { sellbirdGeheim } from "@/lib/sellbird";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/sellbird/nooit-benaderen: de lijst die Sellbird nooit mag mailen
 * (0069): de domeinen en adressen van iedereen op het klantenbord, de
 * bellijst, in offertes, brochures, contracten, onboardings, evaluaties,
 * losse opdrachten en bij partners. Platte tekst, één per regel, voor
 * `sellbird suppressions add` (zie docs/sellbird.md voor het script dat dit
 * elk uur ophaalt op de machine waar Sellbird draait).
 *
 * Alleen met `Authorization: Bearer <SELLBIRD_SYNC_TOKEN>`. Zonder dat
 * geheim in Vercel: 503, en er gaat niets de deur uit. De lijst bevat
 * e-mailadressen van relaties, dus geen cache en geen andere toegang.
 * Leest met de service-role-sleutel, en pas ná de tokencontrole
 * (src/lib/supabase/admin.ts).
 */
function tokenKlopt(header: string | null, geheim: string): boolean {
  const m = /^Bearer\s+(.+)$/i.exec(header || "");
  if (!m) return false;
  const a = Buffer.from(m[1].trim());
  const b = Buffer.from(geheim);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  const geheim = sellbirdGeheim("SELLBIRD_SYNC_TOKEN");
  const geen = { "Cache-Control": "no-store" };
  if (!geheim || geheim.length < 24) return NextResponse.json({ ok: false, reden: "SELLBIRD_SYNC_TOKEN ontbreekt of is te kort" }, { status: 503, headers: geen });
  if (!tokenKlopt(req.headers.get("authorization"), geheim)) return NextResponse.json({ ok: false, reden: "Geen toegang" }, { status: 401, headers: geen });
  if (!serviceRoleAvailable()) return NextResponse.json({ ok: false, reden: "SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel" }, { status: 503, headers: geen });

  const { data, error } = await supabaseAdmin().rpc("acquisitie_beschermd");
  if (error) {
    // Een fout is nooit een lege lijst: het script aan de kant van Sellbird ziet een 500 en houdt de vorige lijst.
    console.error("[sellbird] nooit-benaderen-lijst mislukt:", error.message);
    return NextResponse.json({ ok: false, reden: "Lijst niet beschikbaar" }, { status: 500, headers: geen });
  }
  const lijst = nooitBenaderenLijst((data as BeschermdRij[] | null) || []);
  return new NextResponse(lijst.join("\n") + (lijst.length ? "\n" : ""), {
    status: 200,
    headers: { ...geen, "Content-Type": "text/plain; charset=utf-8", "X-Aantal": String(lijst.length) },
  });
}
