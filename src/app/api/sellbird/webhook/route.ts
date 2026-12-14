import { NextResponse, type NextRequest } from "next/server";
import { serviceRoleAvailable, supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseRepo } from "@/lib/sellbirdRepo";
import { sellbirdWebhook } from "@/lib/sellbirdVerwerken";
import { SIGNATURE_HEADER, sellbirdGeheim } from "@/lib/sellbird";
import { notifyAcquisitieBeschermd, notifyAcquisitieReactie } from "@/lib/mail";
import { bronLabel } from "@/lib/beschermd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Sellbird wacht tien seconden op een 2xx; daarna probeert hij het opnieuw.
export const maxDuration = 10;

/** Een event groter dan dit is geen Sellbird-event (een antwoordtekst is hooguit 4000 tekens). */
const MAX_BYTES = 256 * 1024;

/**
 * POST /api/sellbird/webhook: wat Sellbird meldt over koude leads (migratie
 * 0068). Zie lib/sellbird.ts voor het protocol en lib/sellbirdVerwerken.ts
 * voor de volgorde.
 *
 * De handtekening wordt gecontroleerd op de ruwe body, vóór er iets gelezen
 * of opgeslagen wordt. Pas daarna schrijft de route met de service-role-
 * sleutel: er is geen ingelogde collega. Dit is de vierde plek waar die
 * sleutel mag (src/lib/supabase/admin.ts), en alleen ná die controle.
 */
export async function POST(req: NextRequest) {
  const lengte = Number(req.headers.get("content-length") || 0);
  if (lengte > MAX_BYTES) return NextResponse.json({ ok: false, reden: "Te groot" }, { status: 413 });
  const body = await req.text();
  if (body.length > MAX_BYTES) return NextResponse.json({ ok: false, reden: "Te groot" }, { status: 413 });

  if (sellbirdGeheim("SELLBIRD_WEBHOOK_SECRET") && !serviceRoleAvailable()) {
    return NextResponse.json({ ok: false, reden: "SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel" }, { status: 503 });
  }

  const { status, body: antwoord } = await sellbirdWebhook(
    { body, handtekening: req.headers.get(SIGNATURE_HEADER) },
    {
      geheim: sellbirdGeheim("SELLBIRD_WEBHOOK_SECRET"),
      repo: () => supabaseRepo(supabaseAdmin()),
      melden: async (m) => {
        await notifyAcquisitieReactie(m);
      },
      beschermdMelden: async (m) => {
        await notifyAcquisitieBeschermd({ email: m.email, naam: m.naam, bedrijf: m.bedrijf, bron: bronLabel(m.treffer.bron), waarop: m.treffer.waarop, waarde: m.treffer.waarde, eventType: m.eventType });
      },
    }
  );
  return NextResponse.json(antwoord, { status, headers: { "Cache-Control": "no-store" } });
}
