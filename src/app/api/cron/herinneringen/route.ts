import { timingSafeEqual } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { siteUrl, siteVoorSlug } from "@/lib/losseSites";
import { sendSiteHerinnering } from "@/lib/mail";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";
import { parseDatum } from "@/lib/poortwachter";
import { herinneringTekst, isHerinneringSite, teVersturen, type Herinnering } from "@/lib/siteHerinnering";
import { serviceRoleAvailable, supabaseAdmin } from "@/lib/supabase/admin";
import { telefoonInTaal } from "@/lib/taal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Elke ochtend (vercel.json): de herinneringen van poortwachterwijzer.nl en
 * arbodienstoverstappen.nl die vandaag uit moeten (migratie 0074, de regels in
 * lib/siteHerinnering.ts). Alleen bevestigde aanmeldingen. Per mail die weg is
 * komt de sleutel in `verstuurd`, zodat een tweede ronde op dezelfde dag niets
 * dubbel stuurt en een gemiste ochtend zichzelf de volgende dag inhaalt. Een
 * mislukte mail blijft open staan en gaat bij de volgende ronde opnieuw; wat
 * niet binnen de tijd past (`uitgesteld`) ook.
 * Vercel Cron stuurt `Authorization: Bearer <CRON_SECRET>` mee; zonder dat
 * geheim doet de route niets. Met `?dry=1` alleen tellen.
 *
 * Draait met de service-role-sleutel: er is geen ingelogde collega, en de
 * tabel is voor niemand anders open (zie src/lib/supabase/admin.ts).
 */
function toegestaan(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const a = Buffer.from(req.headers.get("authorization") || "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Rij = { id: string; site: string; email: string; datum: string; maanden: number | null; token: string; verstuurd: string[] | null };

/** Resend laat twee verzoeken per seconde toe: tussen twee mails even wachten. */
const PAUZE_MS = 550;
/** Ruim binnen maxDuration stoppen; wat dan nog ligt, gaat bij de volgende ronde. */
const BUDGET_MS = 48_000;

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ ok: false, reden: "CRON_SECRET ontbreekt in Vercel" }, { status: 503 });
  if (!toegestaan(req)) return new NextResponse(null, { status: 401 });
  if (!serviceRoleAvailable()) return NextResponse.json({ ok: false, reden: "SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel" }, { status: 503 });
  const dry = req.nextUrl.searchParams.get("dry") === "1";

  const vandaagIso = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
  const vandaag = parseDatum(vandaagIso)!;
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("site_herinneringen")
    .select("id, site, email, datum, maanden, token, verstuurd")
    .not("bevestigd_at", "is", null)
    .gte("eindigt_op", vandaagIso);
  if (error) {
    // Vóór migratie 0074 bestaat de tabel niet: dan is er niets te doen.
    if (error.code === "PGRST205" || error.code === "42P01") return NextResponse.json({ ok: true, gecontroleerd: 0, verstuurd: 0 });
    console.error("[cron/herinneringen] ophalen mislukt:", error.message);
    return NextResponse.json({ ok: false, reden: error.message }, { status: 500 });
  }
  const rijen = (data || []) as Rij[];
  const { contact, certificaten } = await offerteHuisstijl();
  const telefoon = telefoonInTaal(contact.phoneDisplay, "nl");
  const begin = Date.now();
  let verstuurd = 0;
  let mislukt = 0;
  let uitgesteld = 0;
  // Zonder adressen: alleen welke site en welke termijn, voor het logboek van de cron.
  const kandidaten: { site: string; termijn: string }[] = [];

  for (const r of rijen) {
    const site = siteVoorSlug(r.site);
    if (!site || !isHerinneringSite(r.site)) continue;
    const h: Herinnering = { site: r.site, datum: r.datum, maanden: r.maanden };
    const al = r.verstuurd || [];
    const { sturen, afvinken } = teVersturen(h, al, vandaag);
    if (!sturen.length) continue;
    for (const m of sturen) kandidaten.push({ site: r.site, termijn: m.sleutel });
    if (dry) continue;
    if (Date.now() - begin > BUDGET_MS) {
      uitgesteld++;
      continue;
    }
    let gelukt = true;
    for (const m of sturen) {
      if (verstuurd + mislukt > 0) await new Promise((ok) => setTimeout(ok, PAUZE_MS));
      const tekst = herinneringTekst(h, m, vandaag, site.host, telefoon);
      const res = await sendSiteHerinnering({
        to: r.email, tekst, link: siteUrl(site, tekst.knop.pad),
        stopLink: siteUrl(site, `/herinnering/${r.token}?stop=1`),
        kleur: site.kleur, contact, certificaten,
      });
      if (res.ok) verstuurd++;
      else { gelukt = false; mislukt++; }
    }
    // Alleen afvinken wat echt weg is: mislukt er één, dan probeert morgen het opnieuw.
    if (gelukt) {
      const { error: fout } = await sb.from("site_herinneringen").update({ verstuurd: [...new Set([...al, ...afvinken])] }).eq("id", r.id);
      if (fout) console.error("[cron/herinneringen] afvinken mislukt:", fout.message);
    }
  }
  return NextResponse.json({ ok: mislukt === 0, gecontroleerd: rijen.length, verstuurd, mislukt, uitgesteld, ...(dry ? { kandidaten } : {}) });
}
