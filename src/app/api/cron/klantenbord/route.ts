import { timingSafeEqual } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serviceRoleAvailable, supabaseAdmin } from "@/lib/supabase/admin";
import { bedrijfSleutel, vandaagNL, type Gesprek, type Klant } from "@/lib/klanten";
import { ochtendmail } from "@/lib/ochtendmail";
import { belPortie, belrij, type LeadKern } from "@/lib/belrij";
import { haalVerkoop, verkoopOverzicht } from "@/lib/opvolgenDb";
import { salesAdressen, sendOchtendmail, sendSalesmail, siteBasis } from "@/lib/mail";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";
import { salesmail, salesVenster, type BerichtKern, type NieuweLead, type SiteBedrijf } from "@/lib/salesmail";
import { fetchPageViews } from "@/lib/analyticsDb";
import { interessePerBericht } from "@/lib/interesseDb";
import { summarize, type CompanyProfile } from "@/lib/companies";
import type { PageView } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * De ochtendmail van het klantenbord (vercel.json, elke werkdag om zeven uur
 * Nederlandse tijd): aan elke collega met het salesrecht wat vandaag moet en
 * te laat is (eerst wat van hem of haar is), wat klanten gisteren deden en wat
 * er volgens de modules opgevolgd moet worden. De inhoud komt uit
 * lib/ochtendmail.ts; zonder iets te melden gaat er geen mail.
 *
 * Daarna de salesmail (lib/salesmail.ts) aan het salespostvak
 * (NOTIFY_SALES_TO, anders sales@react2u.nl): de stand van het bord, de
 * nieuwe leads en de rest, sinds de vorige werkdag. Die gaat elke werkdag,
 * ook als er niets nieuws is.
 *
 * Vercel Cron stuurt `Authorization: Bearer <CRON_SECRET>` mee; met `?dry=1`
 * alleen de plannen, met `?weekend=1` ook in het weekend, met `?alleen=sales`
 * alleen de salesmail.
 *
 * Draait met de service-role-sleutel: er is geen ingelogde collega om namens
 * te werken (zie src/lib/supabase/admin.ts).
 */
function toegestaan(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const a = Buffer.from(req.headers.get("authorization") || "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Ontvanger = { email: string; roles: { permissions: string[] } | { permissions: string[] }[] | null };

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ ok: false, reden: "CRON_SECRET ontbreekt in Vercel" }, { status: 503 });
  if (!toegestaan(req)) return new NextResponse(null, { status: 401 });
  if (!serviceRoleAvailable()) return NextResponse.json({ ok: false, reden: "SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel" }, { status: 503 });
  const dry = req.nextUrl.searchParams.get("dry") === "1";
  const nu = new Date();
  const vandaag = vandaagNL(nu);
  const weekdag = new Date(`${vandaag}T12:00:00Z`).getUTCDay();
  if ((weekdag === 0 || weekdag === 6) && req.nextUrl.searchParams.get("weekend") !== "1") return NextResponse.json({ ok: true, reden: "weekend", verstuurd: 0 });

  const alleenSales = req.nextUrl.searchParams.get("alleen") === "sales";

  const sb = supabaseAdmin();
  const gisteren = new Date(nu.getTime() - 30 * 3_600_000).toISOString();
  // De salesmail kijkt terug tot de vorige werkdag: op maandag tot vrijdag.
  const venster = salesVenster(nu);
  const vanaf = venster.sinds < gisteren ? venster.sinds : gisteren;
  // Het sitebezoek van twee weken, zoals op het bord: zo telt een bedrijf dat terugkomt als warm.
  const bezoekSinds = new Date(nu.getTime() - 14 * 86_400_000).toISOString();
  const [kRes, gRes, aRes, lRes, sRes, mRes, pvRes, prRes] = await Promise.all([
    sb.from("klanten").select("*").limit(2000),
    sb.from("klant_gesprekken").select("*").eq("soort", "systeem").eq("contact", true).gte("created_at", vanaf).order("created_at", { ascending: false }).limit(1000),
    sb.from("admins").select("email, roles(permissions)"),
    // De bellijst (lib/belrij.ts): wie beloofde deze week terug te bellen.
    sb.from("leads").select("id, name, company, status, follow_up_on, last_called_at, source, created_at").limit(3000),
    // Voor de salesmail: wat er op het bord schoof, wat er via de site binnenkwam en wie er rondkeek.
    sb.from("klant_gesprekken").select("*").eq("soort", "status").gte("created_at", venster.sinds).order("created_at", { ascending: false }).limit(500),
    sb.from("contact_messages").select("*").gte("created_at", venster.sinds).order("created_at", { ascending: false }).limit(200),
    fetchPageViews(sb as unknown as Parameters<typeof fetchPageViews>[0], bezoekSinds, "path, referrer_host, visitor_hash, created_at, company, company_domain, company_source, is_company", { onlyCompanies: true }).catch(() => [] as PageView[]),
    sb.from("company_profiles").select("key, name, domain, ignored, lead_id"),
  ]);
  if (kRes.error) {
    if (kRes.error.code === "PGRST205" || kRes.error.code === "42P01") return NextResponse.json({ ok: true, reden: "geen klantenbord", verstuurd: 0 });
    console.error("[cron/klantenbord] klanten ophalen mislukt:", kRes.error.message);
    return NextResponse.json({ ok: false, reden: kRes.error.message }, { status: 500 });
  }
  const klanten = (kRes.data as Klant[] | null) || [];
  // Wat de klant zelf deed: bekeken, gekozen, getekend, ingevuld. Niet wat wij stuurden.
  const klantDeed = ((gRes.data as Gesprek[] | null) || []).filter((g) => g.door === "klant" || /getekend|tekende/.test(g.tekst));
  const gisterenRijen = klantDeed.filter((g) => g.created_at >= gisteren);
  const bedrijvenOpSite = summarize((pvRes as PageView[]).filter((v) => v.is_company), ((prRes.data as CompanyProfile[] | null) || []), [], nu);
  const verkoop = await haalVerkoop(sb as unknown as Parameters<typeof haalVerkoop>[0], nu).catch(() => null);
  const overzicht = verkoop
    ? verkoopOverzicht(verkoop, bedrijvenOpSite.filter((c) => !c.ignored).map((c) => ({ naam: c.name, domein: c.domain, laatst: c.lastSeen, paginas: c.views })), nu)
    : null;
  const signalen = overzicht?.signalen || [];
  const basis = siteBasis();
  const bellijst = lRes.error ? null : (() => {
    const o = belPortie(belrij(((lRes.data as unknown as LeadKern[] | null) || []), klanten, vandaag));
    return { beloofd: o.beloofd, voorraad: o.voorraad };
  })();
  const ontvangers = ((aRes.data as unknown as Ontvanger[] | null) || []).filter((a) => {
    const rol = Array.isArray(a.roles) ? a.roles[0] : a.roles;
    return a.email && (rol?.permissions || []).includes("bellijst");
  });

  const { contact, certificaten } = await offerteHuisstijl();
  const plannen: { aan: string; onderwerp: string; delen: number }[] = [];
  let verstuurd = 0;
  const mislukt: string[] = [];
  for (const o of alleenSales ? [] : ontvangers) {
    const m = ochtendmail({ klanten, gisteren: gisterenRijen, signalen, vandaag, basis, bellijst }, o.email);
    if (!m) continue;
    plannen.push({ aan: o.email, onderwerp: m.onderwerp, delen: m.delen.length });
    if (dry) continue;
    const res = await sendOchtendmail({ to: o.email, onderwerp: m.onderwerp, aanhef: m.aanhef, delen: m.delen, link: `${basis}/admin/klantenbord/vandaag`, contact, certificaten });
    if (res.ok) verstuurd++;
    else mislukt.push(`${o.email}: ${res.reden}${res.melding ? ` (${res.melding})` : ""}`);
  }

  // De salesmail: één mail aan het salespostvak, elke werkdag.
  const leadsRijen = lRes.error ? [] : ((lRes.data as unknown as (LeadKern & NieuweLead)[] | null) || []);
  const opSite: SiteBedrijf[] = bedrijvenOpSite.map((c) => ({
    key: c.key, name: c.name, lastSeen: c.lastSeen, views: c.views, level: c.score.level, value: c.score.value,
    signals: c.score.signals, hint: c.score.hint, ignored: c.ignored, sleutel: bedrijfSleutel(c.name),
  }));
  // Interesse (lib/interesse.ts): wat een aanvrager die dag nog meer bekeek, via de hash op het bericht (0071).
  const berichten = (mRes.data as (BerichtKern & { visitor_hash?: string | null })[] | null) || [];
  const interesse = await interessePerBericht(sb as unknown as Parameters<typeof interessePerBericht>[0], berichten).catch(() => ({}));
  const sm = salesmail({
    klanten,
    verschoven: (sRes.data as Gesprek[] | null) || [],
    klantdeed: klantDeed,
    signalen,
    cijfers: overzicht?.cijfers || null,
    berichten,
    interesse,
    nieuweLeads: leadsRijen.map((l) => ({ id: l.id, source: l.source ?? null, created_at: l.created_at })),
    bellijst,
    opSite,
    vandaag,
    sinds: venster.sinds,
    periode: venster.periode,
    basis,
    nu,
  });
  let sales: { aan: string[]; onderwerp: string; delen: string[]; verstuurd: boolean; reden?: string } = { aan: salesAdressen(), onderwerp: sm.onderwerp, delen: sm.delen.map((d) => d.kop), verstuurd: false };
  if (!dry) {
    const res = await sendSalesmail({ ...sm, contact, certificaten });
    sales = res.ok ? { ...sales, verstuurd: true } : { ...sales, reden: `${res.reden}${res.melding ? ` (${res.melding})` : ""}` };
  }
  return NextResponse.json({ ok: true, ontvangers: ontvangers.length, plannen, verstuurd, mislukt, sales });
}
