"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin, requirePerm } from "@/lib/admin";
import { veiligTerugPad } from "@/lib/terug";
import { supabaseServer } from "@/lib/supabase/server";
import { leadFromApplication, leadFromMessage, type NewLead } from "@/lib/leads";
import { removeCvs } from "@/lib/cvs";
import { normalizeTracking } from "@/lib/tracking";
import { normalizeTarieven } from "@/lib/tarieven";
import { metNieuweMeting, normalizeBelofte } from "@/lib/collectief";
import { alineasUitTekst, groetVoor, isSjabloon, openPlek, sjabloonDef, stelOp, voornaamUitEmail, type KandidaatMailLog } from "@/lib/kandidaatMail";
import { einddatumBijOpslaan, publicatieDatum, teMailen } from "@/lib/talentpool";
import type { Verzonden } from "@/lib/mail";
import { VOORDEUREN, controleerVoordeur, type VoordeurStatus } from "@/lib/voordeuren";
import type { Application } from "@/lib/types";

type Sb = Awaited<ReturnType<typeof requirePerm>>["sb"];

function revalidateSite() {
  revalidatePath("/", "layout");
}

/**
 * Uitloggen op dit apparaat. Je telefoon of de computer thuis blijft ingelogd.
 *
 * Supabase logt standaard overal uit (`scope: "global"`): wie op kantoor op
 * Uitloggen klikte, was daarmee ook op zijn telefoon uitgelogd. Dat is nu een
 * aparte, bewuste keuze op Account (`signOutEverywhereAction`).
 */
export async function signOutAction() {
  await uitloggen("local");
  redirect("/admin/login?uitgelogd=1");
}

/** Overal uitloggen: elke sessie van dit account vervalt, op elk apparaat. */
export async function signOutEverywhereAction() {
  await requireAdmin();
  await uitloggen("global");
  redirect("/admin/login?uitgelogd=overal");
}

async function uitloggen(scope: "local" | "global") {
  const sb = await supabaseServer();
  // "local" wist de cookies meteen, zonder serverroundtrip. "global" moet eerst
  // bij Supabase de sessies herroepen en kan racen met de sessieverversing die
  // de middleware op elke /admin-aanvraag doet; daarom de terugval hieronder.
  const { error } = await sb.auth.signOut({ scope });
  if (!error) return;
  // Bereikt het afmelden Supabase niet (storing, time-out), dan laat
  // supabase-js de sessie staan en blijf je gewoon ingelogd. Uitloggen moet
  // altijd lukken: dan in elk geval de sessiecookies van dit apparaat weg.
  console.error("[uitloggen] %s: %s", scope, error.message);
  const store = await cookies();
  for (const c of store.getAll()) {
    if (c.name.startsWith("sb-") && c.name.includes("-auth-token")) store.delete(c.name);
  }
}

export async function updatePageMeta(slug: string, formData: FormData) {
  const { sb } = await requirePerm("paginas");
  const published = formData.get("published") === "on";
  const { error } = await sb
    .from("pages")
    .update({
      title: String(formData.get("title") || ""),
      seo_title: String(formData.get("seo_title") || "") || null,
      seo_description: String(formData.get("seo_description") || "") || null,
      og_image: String(formData.get("og_image") || "") || null,
      published,
    })
    .eq("slug", slug);
  if (error) redirect(`/admin/paginas/${slug}?fout=opslaan`);
  if (published) await clearRedirect(sb, slug === "home" ? "/" : `/${slug}`);
  revalidateSite();
  redirect(`/admin/paginas/${slug}?opgeslagen=1`);
}

export async function updateBlockData(blockId: string, pageSlug: string, formData: FormData) {
  const { sb } = await requirePerm("paginas");
  let data: unknown;
  try {
    data = JSON.parse(String(formData.get("json") || "{}"));
  } catch {
    redirect(`/admin/paginas/${pageSlug}/blok/${blockId}?fout=json`);
  }
  const { error } = await sb.from("blocks").update({ data }).eq("id", blockId);
  if (error) redirect(`/admin/paginas/${pageSlug}/blok/${blockId}?fout=opslaan`);
  revalidateSite();
  // In de editor blijven: met ⌘S sla je tussendoor op en werk je verder.
  redirect(`/admin/paginas/${pageSlug}/blok/${blockId}?opgeslagen=1`);
}

/**
 * Slaat de volgorde van de blokken op, zoals de gebruiker ze sleepte.
 *
 * Alleen ids die echt bij deze pagina horen tellen mee; wat de browser verder
 * meestuurt wordt genegeerd. De versiegeschiedenis slaat pure
 * volgordewijzigingen over (zie migratie 0008) — slepen is geen inhoud.
 */
export async function reorderBlocks(pageSlug: string, ids: string[]) {
  const { sb } = await requirePerm("paginas");
  const { data: page } = await sb.from("pages").select("id").eq("slug", pageSlug).single();
  if (!page) throw new Error("Pagina niet gevonden");
  const { data: blocks } = await sb.from("blocks").select("id").eq("page_id", page.id);
  const own = new Set(((blocks as { id: string }[]) || []).map((b) => b.id));
  const order = ids.filter((id) => own.has(id));
  const results = await Promise.all(order.map((id, i) => sb.from("blocks").update({ sort: i }).eq("id", id)));
  if (results.some((r) => r.error)) throw new Error("Volgorde opslaan mislukt");
  revalidateSite();
  revalidatePath(`/admin/paginas/${pageSlug}`);
}

export async function saveVacancy(formData: FormData) {
  const { sb } = await requirePerm("vacatures");
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "draft");
  const payload = {
    title: String(formData.get("title") || ""),
    slug: String(formData.get("slug") || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/(^-|-$)/g, ""),
    location: String(formData.get("location") || "Eindhoven"),
    employment_type: String(formData.get("employment_type") || "FULL_TIME"),
    hours: String(formData.get("hours") || "") || null,
    salary: String(formData.get("salary") || "") || null,
    intro: String(formData.get("intro") || "") || null,
    description_md: String(formData.get("description_md") || "") || null,
    status,
    valid_through: String(formData.get("valid_through") || "") || null,
    seo_title: String(formData.get("seo_title") || "") || null,
    seo_description: String(formData.get("seo_description") || "") || null,
    // Nieuwe opbouw (migratie 0017): kenmerken en secties per taal.
    ...(formData.has("opbouw_nl_doen")
      ? {
          vakgebied: String(formData.get("vakgebied") || "").trim() || null,
          ervaringsniveau: String(formData.get("ervaringsniveau") || "").trim() || null,
          opleidingsniveau: String(formData.get("opleidingsniveau") || "").trim() || null,
          contractvorm: String(formData.get("contractvorm") || "").trim() || null,
          opbouw: Object.fromEntries(
            (["nl", "en"] as const)
              .filter((t) => formData.has(`opbouw_${t}_doen`))
              .map((t) => [
                t,
                Object.fromEntries(
                  (["doen", "samen", "leuk", "vragen", "bieden", "eerlijk", "faq"] as const).map((k) => [
                    k,
                    String(formData.get(`opbouw_${t}_${k}`) || "").replace(/\r\n/g, "\n").trim(),
                  ])
                ),
              ])
          ),
        }
      : {}),
    // De Engelse velden (migratie 0015) alleen als het formulier ze meestuurt:
    // zonder die kolommen in de database staan ze uitgeschakeld (VacancyFields)
    // en ontbreken ze hier, zodat de opslag niet op een onbekende kolom breekt.
    ...(formData.has("title_en")
      ? {
          title_en: String(formData.get("title_en") || "").trim() || null,
          intro_en: String(formData.get("intro_en") || "").trim() || null,
          description_en_md: String(formData.get("description_en_md") || "") || null,
        }
      : {}),
  };
  if (!payload.title || !payload.slug) redirect(`/admin/vacatures?fout=titel-of-slug`);

  let heropend = false;
  if (id) {
    const { data: existing } = await sb.from("vacancies").select("status, slug, published_at").eq("id", id).single();
    // Heropenen (gesloten → gepubliceerd) is een nieuwe vacature voor Google for
    // Jobs: nieuwe datePosted, en een einddatum die al voorbij is vervalt (lib/talentpool.ts).
    const published_at = publicatieDatum(existing, status);
    const valid_through = einddatumBijOpslaan(payload.valid_through, status, existing);
    heropend = existing?.status === "closed" && status === "published";
    const { error } = await sb.from("vacancies").update({ ...payload, valid_through, published_at }).eq("id", id);
    // Mislukt de opslag (bijvoorbeeld omdat de slug al bestaat), dan géén
    // doorverwijzing: die zou de nog live vacature naar een andere sturen.
    if (error) redirect(`/admin/vacatures/${id}?fout=${error.code === "23505" ? "slug-bestaat-al" : "opslaan"}`);
    // Ook een bezette functiepagina staat in Google: een nieuw adres verwijst door.
    if ((existing?.status === "published" || existing?.status === "closed") && existing.slug !== payload.slug) {
      await autoRedirect(sb, `/vacatures/${existing.slug}`, `/vacatures/${payload.slug}`);
    }
  } else {
    const { error } = await sb.from("vacancies").insert({
      ...payload,
      published_at: status === "published" ? new Date().toISOString() : null,
    });
    if (error) redirect(`/admin/vacatures/nieuw?fout=${error.code === "23505" ? "slug-bestaat-al" : "opslaan"}`);
  }
  // Gepubliceerd of bezet: er staat een pagina op dit adres, dus geen doorverwijzing.
  if (status === "published" || status === "closed") await clearRedirect(sb, `/vacatures/${payload.slug}`);
  revalidateSite();
  // Weer open: terug naar de vacature, waar de talentpool klaarstaat om te mailen.
  if (heropend) redirect(`/admin/vacatures/${id}?heropend=1#talentpool`);
  redirect("/admin/vacatures?opgeslagen=1");
}

export async function deleteVacancy(id: string) {
  const { sb } = await requirePerm("vacatures");
  await sb.from("vacancies").delete().eq("id", id);
  revalidateSite();
  revalidatePath("/admin/vacatures");
}

/* ---------- bellijst ---------- */

export async function createLead(formData: FormData) {
  const { sb } = await requirePerm("bellijst");
  const name = String(formData.get("name") || "").trim();
  if (!name) redirect("/admin/bellijst?fout=naam");
  await sb.from("leads").insert({
    name,
    company: String(formData.get("company") || "").trim() || null,
    phone: String(formData.get("phone") || "").trim() || null,
    email: String(formData.get("email") || "").trim() || null,
    source: String(formData.get("source") || "").trim() || null,
    status: "te_bellen",
  });
  revalidatePath("/admin/bellijst");
  redirect("/admin/bellijst?opgeslagen=1");
}

export async function setLeadStatus(id: string, formData: FormData) {
  const { sb } = await requirePerm("bellijst");
  const status = String(formData.get("status") || "te_bellen");
  // Een poging telt als contactmoment, ook als er niet werd opgenomen — zo zie
  // je later of een lead al benaderd is en wanneer voor het laatst.
  const attempted = status === "gebeld" || status === "niet_bereikt";
  await sb
    .from("leads")
    .update({ status, ...(attempted ? { last_called_at: new Date().toISOString() } : {}) })
    .eq("id", id);
  revalidatePath("/admin/bellijst");
}

export async function updateLead(id: string, formData: FormData) {
  const { sb } = await requirePerm("bellijst");
  await sb
    .from("leads")
    .update({
      name: String(formData.get("name") || "").trim(),
      company: String(formData.get("company") || "").trim() || null,
      phone: String(formData.get("phone") || "").trim() || null,
      email: String(formData.get("email") || "").trim() || null,
      notes: String(formData.get("notes") || "").trim() || null,
      follow_up_on: String(formData.get("follow_up_on") || "") || null,
    })
    .eq("id", id);
  revalidatePath("/admin/bellijst");
  // Terug naar dezelfde pagina, filter en zoekvraag, en naar deze lead: wie op
  // pagina 4 een notitie opslaat, wil niet op pagina 1 bovenaan uitkomen.
  const terug = veiligTerugPad(String(formData.get("terug") || ""));
  const basis = terug?.startsWith("/admin/bellijst") ? terug : "/admin/bellijst";
  redirect(`${basis}${basis.includes("?") ? "&" : "?"}opgeslagen=notitie#lead-${id}`);
}

export async function deleteLead(id: string) {
  const { sb } = await requirePerm("bellijst");
  await sb.from("leads").delete().eq("id", id);
  revalidatePath("/admin/bellijst");
}

/**
 * Zet een bericht of sollicitatie uit het Postvak IN op de bellijst.
 *
 * Idempotent dankzij de unieke index op `leads.source_id`: een tweede klik
 * levert een uniekheidsfout op die we hier inslikken, want wat gevraagd werd —
 * deze inzending staat op de bellijst — is dan al waar. Een controle vooraf zou
 * dat niet dichttimmeren; tussen lezen en schrijven past nog een tweede klik.
 *
 * De inzending zelf blijft onaangeraakt: gelezen/onbehandeld gaat over of je
 * hem hebt gezien, de bellijst over of je hem nog moet spreken. Dat zijn twee
 * dingen, en het Postvak IN moet ongelezen kunnen blijven tot je hem afhandelt.
 */
export async function addLeadFromInbox(kind: "bericht" | "sollicitatie", id: string) {
  const { sb } = await requirePerm("bellijst");

  let lead: NewLead;
  if (kind === "bericht") {
    const { data } = await sb
      .from("contact_messages")
      .select("name, email, phone, subject, message")
      .eq("id", id)
      .single();
    if (!data) return;
    lead = leadFromMessage(data);
  } else {
    const { data } = await sb
      .from("applications")
      .select("name, email, phone, vacancy_title, motivation")
      .eq("id", id)
      .single();
    if (!data) return;
    lead = leadFromApplication(data);
  }

  const { error } = await sb.from("leads").insert({ ...lead, source_id: id, status: "te_bellen" });
  // 23505 = staat er al; dat is geen fout. Al het andere wil je wél zien.
  if (error && error.code !== "23505") console.error("[bellijst] toevoegen mislukt:", error.message);

  revalidatePath("/admin/postvak-in");
  revalidatePath("/admin/bellijst");
}

function slugify(raw: string) {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
}

export async function savePost(formData: FormData) {
  const { sb } = await requirePerm("blog");
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "draft");
  const payload = {
    title: String(formData.get("title") || "").trim(),
    slug: slugify(String(formData.get("slug") || "")),
    excerpt: String(formData.get("excerpt") || "") || null,
    body_md: String(formData.get("body_md") || "") || null,
    cover_image: String(formData.get("cover_image") || "") || null,
    author: String(formData.get("author") || "") || null,
    status,
    seo_title: String(formData.get("seo_title") || "") || null,
    seo_description: String(formData.get("seo_description") || "") || null,
    og_image: String(formData.get("og_image") || "") || null,
  };
  if (!payload.title || !payload.slug) redirect("/admin/blog?fout=titel-of-slug");

  if (id) {
    // published_at markeert de eerste publicatie en blijft daarna staan, zodat
    // een latere correctie de datum in het overzicht en de sitemap niet verzet.
    const { data: existing } = await sb.from("posts").select("status, slug, published_at").eq("id", id).single();
    const published_at =
      status === "published" && !existing?.published_at ? new Date().toISOString() : existing?.published_at || null;
    const { error } = await sb.from("posts").update({ ...payload, published_at }).eq("id", id);
    if (error) redirect(`/admin/blog/${id}?fout=opslaan`);
    if (existing?.status === "published" && existing.slug !== payload.slug) {
      await autoRedirect(sb, `/blog/${existing.slug}`, `/blog/${payload.slug}`);
    }
  } else {
    const { error } = await sb.from("posts").insert({
      ...payload,
      published_at: status === "published" ? new Date().toISOString() : null,
    });
    if (error) redirect("/admin/blog?fout=slug-bestaat-al");
  }
  if (status === "published") await clearRedirect(sb, `/blog/${payload.slug}`);
  revalidateSite();
  redirect("/admin/blog?opgeslagen=1");
}

export async function deletePost(id: string) {
  const { sb, admin } = await requirePerm("blog");
  const { data: post } = await sb.from("posts").select("slug, status").eq("id", id).maybeSingle();
  await sb.from("posts").delete().eq("id", id);
  revalidateSite();
  revalidatePath("/admin/blog");
  if (post?.status === "published") offerRedirect(admin.permissions, `/blog/${post.slug}`, "artikel");
}

export async function setApplicationStatus(id: string, formData: FormData) {
  const { sb } = await requirePerm("postvak");
  const status = String(formData.get("status") || "nieuw");
  // status_at (migratie 0018) voor "wacht al X dagen"; zonder die kolom alleen de status.
  const { error } = await sb.from("applications").update({ status, status_at: new Date().toISOString() }).eq("id", id);
  if (error) await sb.from("applications").update({ status }).eq("id", id);
  revalidatePath("/admin/sollicitaties");
  revalidatePath("/admin/postvak-in");
}

/** Interne notitie bij een sollicitant (migratie 0018). */
export async function saveApplicationNote(id: string, formData: FormData) {
  const { sb } = await requirePerm("postvak");
  const notitie = String(formData.get("notitie") || "").trim().slice(0, 4000) || null;
  await sb.from("applications").update({ notitie }).eq("id", id);
  revalidatePath("/admin/sollicitaties");
}

export async function toggleMessageRead(id: string, read: boolean) {
  const { sb } = await requirePerm("postvak");
  await sb.from("contact_messages").update({ read }).eq("id", id);
  revalidatePath("/admin/berichten");
  revalidatePath("/admin/postvak-in");
}

export async function addBlock(pageSlug: string, formData: FormData) {
  const { sb } = await requirePerm("paginas");
  const type = String(formData.get("type") || "richText");
  const { BLOCK_TEMPLATES } = await import("@/lib/blockTemplates");
  const template = BLOCK_TEMPLATES[type] || BLOCK_TEMPLATES.richText;
  const { data: page } = await sb.from("pages").select("id").eq("slug", pageSlug).single();
  if (!page) return;
  const { data: last } = await sb
    .from("blocks").select("sort").eq("page_id", page.id).order("sort", { ascending: false }).limit(1).maybeSingle();
  const { data: inserted } = await sb
    .from("blocks")
    .insert({ page_id: page.id, type, label: template.label, sort: (last?.sort ?? -1) + 1, data: template.data })
    .select("id").single();
  revalidateSite();
  if (inserted) redirect(`/admin/paginas/${pageSlug}/blok/${inserted.id}`);
  redirect(`/admin/paginas/${pageSlug}`);
}

/**
 * "Begin met een sjabloon" op een pagina zonder blokken: zet alle blokken van
 * het sjabloon (lib/blockTemplates.ts, PAGINA_SJABLONEN) in één keer neer.
 * Alleen op een lege pagina, zodat niets overschreven wordt.
 */
export async function vulMetSjabloon(pageSlug: string, formData: FormData) {
  const { sb } = await requirePerm("paginas");
  const sleutel = String(formData.get("sjabloon") || "");
  const { PAGINA_SJABLONEN } = await import("@/lib/blockTemplates");
  const sjabloon = PAGINA_SJABLONEN[sleutel];
  const { data: page } = await sb.from("pages").select("id").eq("slug", pageSlug).single();
  if (!sjabloon || !page) redirect(`/admin/paginas/${pageSlug}`);
  const { count } = await sb.from("blocks").select("id", { count: "exact", head: true }).eq("page_id", page.id);
  if (count) redirect(`/admin/paginas/${pageSlug}?fout=niet-leeg`);
  await sb.from("blocks").insert(sjabloon.blokken.map((b, i) => ({ page_id: page.id, type: b.type, label: b.label, sort: i, data: b.data })));
  revalidateSite();
  redirect(`/admin/paginas/${pageSlug}?opgeslagen=sjabloon`);
}

export async function deleteBlock(blockId: string, pageSlug: string) {
  const { sb } = await requirePerm("paginas");
  await sb.from("blocks").delete().eq("id", blockId);
  revalidateSite();
  revalidatePath(`/admin/paginas/${pageSlug}`);
}

/**
 * "Ongedaan maken" direct na het verwijderen van een blok: haalt de laatste
 * stand terug uit de versiegeschiedenis. Server actions van één browser lopen
 * na elkaar, dus de verwijdering (en de revisie die de trigger daarvan maakt)
 * is altijd klaar als deze begint.
 */
export async function undoDeleteBlock(blockId: string, pageSlug: string): Promise<boolean> {
  const { sb } = await requirePerm("paginas");
  const { data: rev } = await sb
    .from("revisions")
    .select("data")
    .eq("table_name", "blocks")
    .eq("row_id", blockId)
    .eq("action", "delete")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!rev) return false;
  const { restorableFields } = await import("@/lib/revisions");
  const { error } = await sb.from("blocks").upsert(restorableFields("blocks", rev.data, false), { onConflict: "id" });
  if (error) return false;
  revalidateSite();
  revalidatePath(`/admin/paginas/${pageSlug}`);
  return true;
}

export async function createPage(formData: FormData) {
  const { sb } = await requirePerm("paginas");
  const title = String(formData.get("title") || "").trim();
  const slug = String(formData.get("slug") || "")
    .toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "");
  if (!title || !slug) redirect("/admin/paginas?fout=titel-of-slug");
  const { data: last } = await sb.from("pages").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
  const { error } = await sb.from("pages").insert({ slug, title, published: false, sort: (last?.sort ?? 0) + 1 });
  if (error) redirect("/admin/paginas?fout=slug-bestaat-al");
  revalidateSite();
  redirect(`/admin/paginas/${slug}`);
}

export async function deletePage(slug: string) {
  const { sb, admin } = await requirePerm("paginas");
  const { data: page } = await sb.from("pages").select("published").eq("slug", slug).maybeSingle();
  await sb.from("pages").delete().eq("slug", slug);
  revalidateSite();
  if (page?.published) offerRedirect(admin.permissions, `/${slug}`, "pagina");
  const { hasVersions } = await import("@/lib/revisionsDb");
  redirect(`/admin/paginas?opgeslagen=${(await hasVersions(sb)) ? "verwijderd" : "definitief-weg"}`);
}

// De lijst-editor stuurt genummerde velden mee (label.0, href.0, label.1, …).
// De nummers hoeven niet aaneengesloten te zijn: verwijder je een regel in het
// midden, dan ontbreekt die index gewoon. Daarom lopen we over de aanwezige
// sleutels in plaats van over een teller.
function collectRows(formData: FormData, fields: string[]): Record<string, string>[] {
  const indices = new Set<number>();
  for (const key of formData.keys()) {
    const m = key.match(/^(?:.+)\.(\d+)$/);
    if (m) indices.add(Number(m[1]));
  }
  return [...indices]
    .sort((a, b) => a - b)
    .map((i) => Object.fromEntries(fields.map((f) => [f, String(formData.get(`${f}.${i}`) || "").trim()])));
}

export async function saveDocumentsSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  const value = collectRows(formData, ["label", "href"]).filter((r) => r.label && r.href);
  await sb.from("site_settings").upsert({ key: "documents", value });
  revalidateSite();
  redirect("/admin/instellingen?opgeslagen=1");
}

export async function saveSeoSettings(formData: FormData) {
  const { sb } = await requirePerm("seo");
  const value = {
    description: String(formData.get("description") || "").trim(),
    share_image: String(formData.get("share_image") || "").trim(),
  };
  await sb.from("site_settings").upsert({ key: "seo", value });
  revalidateSite();
  redirect("/admin/seo?opgeslagen=1");
}

export async function saveCertificatesSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  // Een regel telt zodra er iets te tonen valt: een logo, of een omschrijving
  // (een bekend keurmerk krijgt daarmee het logo van de site, zie
  // lib/keurmerken.ts). Tot november 2026 viel een regel zonder logo hier weg,
  // terwijl het beheer wél beloofde dat omschrijving plus link genoeg was.
  const value = collectRows(formData, ["image", "alt", "href"]).filter((r) => r.image || r.alt);
  await sb.from("site_settings").upsert({ key: "certificates", value });
  revalidateSite();
  redirect("/admin/instellingen?opgeslagen=1");
}

export async function saveContactSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  const value = {
    phone: String(formData.get("phone") || ""),
    phoneDisplay: String(formData.get("phoneDisplay") || ""),
    email: String(formData.get("email") || ""),
    addressLine1: String(formData.get("addressLine1") || ""),
    addressLine2: String(formData.get("addressLine2") || ""),
    kvk: String(formData.get("kvk") || ""),
    btw: String(formData.get("btw") || ""),
    iban: String(formData.get("iban") || ""),
  };
  await sb.from("site_settings").upsert({ key: "contact", value });
  revalidateSite();
  redirect("/admin/instellingen?opgeslagen=1");
}

/**
 * Op welke grond de bedrijfsherkenning draait (lib/tracking.ts). "altijd" is
 * alleen verantwoord als de privacyverklaring de afweging van het
 * gerechtvaardigd belang bevat — dat staat ook zo in het scherm.
 */
export async function saveTrackingSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  const value = normalizeTracking({ bedrijfsherkenning: String(formData.get("bedrijfsherkenning") || "") });
  await sb.from("site_settings").upsert({ key: "tracking", value });
  revalidateSite();
  redirect("/admin/instellingen?opgeslagen=1#privacy");
}

/** Het tarievenjaar en de geldigheid (lib/tarieven.ts); de tariefblokken lezen dit. */
/**
 * De gemeten wachttijd voor de belofte op /snel-een-bedrijfsarts (lib/collectief.ts):
 * het team vult elke maand het gemiddelde in; de pagina toont het naast de belofte.
 */
export async function saveBelofteSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  // De vorige maand schuift naar de geschiedenis als de periode verandert (lib/collectief.ts).
  const { data } = await sb.from("site_settings").select("value").eq("key", "belofte").maybeSingle();
  const value = metNieuweMeting(normalizeBelofte(data?.value), {
    wachttijd: String(formData.get("wachttijd") || ""),
    periode: String(formData.get("periode") || ""),
    aantal: String(formData.get("aantal") || ""),
  });
  await sb.from("site_settings").upsert({ key: "belofte", value });
  revalidateSite();
  redirect("/admin/instellingen?opgeslagen=1#belofte");
}

export async function saveTarievenSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  const value = normalizeTarieven({ jaar: String(formData.get("jaar") || ""), geldigTot: String(formData.get("geldigTot") || "") });
  await sb.from("site_settings").upsert({ key: "tarieven", value });
  revalidateSite();
  redirect("/admin/instellingen?opgeslagen=1#tarieven");
}

export type TestMailState =
  | { status: "idle" }
  | { status: "ok"; naar: string }
  | { status: "fout"; melding: string };

/** Stuurt een testmail naar wie op de knop drukt; zegt precies wat er misging. */
export async function sendTestMailAction(): Promise<TestMailState> {
  const { admin } = await requirePerm("instellingen");
  const { sendTestMail } = await import("@/lib/mail");
  const r = await sendTestMail(admin.email);
  if (r.ok) return { status: "ok", naar: admin.email };
  return { status: "fout", melding: mailFout(r) };
}

/** Waarom een mail niet wegging, in gewone taal. */
function mailFout(r: Exclude<Verzonden, { ok: true }>): string {
  if (r.reden === "uit") return "Mailen staat uit: RESEND_API_KEY of NOTIFY_FROM ontbreekt in Vercel.";
  if (r.reden === "onbereikbaar") return "Resend was niet bereikbaar. Probeer het zo opnieuw.";
  return `Resend weigerde de mail: ${r.melding || "geen reden opgegeven"}`;
}

export type VoordeurenState =
  | { status: "idle" }
  | { status: "klaar"; uitslag: Record<string, { apex: VoordeurStatus; www: VoordeurStatus }>; op: string }
  | { status: "fout"; melding: string };

/**
 * Controleert de vijf voordeuren live, met en zonder www: tien HEAD-verzoeken
 * vanaf de server, tegelijk. Zo ziet wie SEO mag zien of Theiner klaar is.
 */
export async function controleerVoordeurenAction(): Promise<VoordeurenState> {
  await requirePerm("seo");
  try {
    const paren = await Promise.all(VOORDEUREN.map(async (v) => {
      const [apex, www] = await Promise.all([controleerVoordeur(v), controleerVoordeur({ ...v, host: `www.${v.host}` })]);
      return [v.host, { apex, www }] as const;
    }));
    return { status: "klaar", uitslag: Object.fromEntries(paren), op: new Date().toISOString() };
  } catch (e) {
    return { status: "fout", melding: e instanceof Error ? e.message : "De controle mislukte." };
  }
}

export type KandidaatMailState =
  | { status: "idle" }
  | { status: "ok"; naar: string; onderwerp: string; fase: string | null }
  | { status: "fout"; melding: string };

/**
 * Een persoonlijke mail aan een kandidaat: versturen, de fase zetten die bij
 * het gekozen sjabloon hoort en een regel in het logboek van de sollicitatie.
 * Antwoorden komt uit bij wie hem stuurde.
 *
 * Verstuurd wordt het onderwerp en de tekst zoals ze in het formulier staan: het
 * sjabloon (lib/kandidaatMail.ts) is de begintekst, de collega mag alles
 * aanpassen. Alleen de groet maakt de server zelf. Staat er nog een lege plek
 * als "[moment]" in, dan gaat er niets weg.
 *
 * Eerst versturen, dan pas de fase: een afwijzing die niet wegging mag de
 * kandidaat niet stilletjes op "afgewezen" zetten.
 */
export async function sendKandidaatMail(id: string, _prev: KandidaatMailState, formData: FormData): Promise<KandidaatMailState> {
  const { sb, admin } = await requirePerm("postvak");
  const { data } = await sb.from("applications").select("*").eq("id", id).maybeSingle();
  const a = data as Application | null;
  if (!a) return { status: "fout", melding: "Deze sollicitatie bestaat niet meer." };
  const sjabloon = formData.get("sjabloon");
  if (!isSjabloon(sjabloon)) return { status: "fout", melding: "Kies een sjabloon." };
  const veld = (k: string, max = 300) => String(formData.get(k) || "").trim().slice(0, max);
  const taal = a.lang === "en" ? "en" : "nl";
  const onderwerp = veld("onderwerp", 200).replace(/\s+/g, " ");
  const alineas = alineasUitTekst(String(formData.get("tekst") || "").slice(0, 8000));
  if (!onderwerp) return { status: "fout", melding: "Het onderwerp is leeg." };
  if (!alineas.length) return { status: "fout", melding: "De mail is leeg." };
  const plek = openPlek(`${onderwerp}\n${alineas.join("\n")}`);
  if (plek) return { status: "fout", melding: `Er staat nog ${plek} in de mail. Vul het in, of pas de tekst aan.` };
  const groet = groetVoor(taal, veld("afzender", 80) || voornaamUitEmail(admin.email));

  const [{ sendBrief }, { offerteHuisstijl }] = await Promise.all([import("@/lib/mail"), import("@/lib/offerteHuisstijl")]);
  const { contact, certificaten } = await offerteHuisstijl();
  const r = await sendBrief({ to: a.email, subject: onderwerp, alineas, groet, replyTo: admin.email, taal, contact, certificaten });
  if (!r.ok) return { status: "fout", melding: mailFout(r) };

  const regel: KandidaatMailLog = { sjabloon, onderwerp, at: new Date().toISOString(), door: admin.email };
  const fase = sjabloonDef(sjabloon).fase;
  const faseUpdate = fase && fase !== a.status ? { status: fase, status_at: regel.at } : {};
  const { error } = await sb.from("applications").update({ ...faseUpdate, mails: [...(a.mails || []), regel] }).eq("id", id);
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    // Migratie 0032 nog niet gedraaid: dan in de notitie, zodat de mail niet onzichtbaar blijft.
    const datum = new Date().toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" });
    const notitie = `${a.notitie ? `${a.notitie}\n` : ""}Gemaild: ${sjabloonDef(sjabloon).label} (${datum}, ${voornaamUitEmail(admin.email)})`.slice(0, 4000);
    const { error: nogmaals } = await sb.from("applications").update({ ...faseUpdate, notitie }).eq("id", id);
    if (nogmaals) await sb.from("applications").update({ ...(fase ? { status: fase } : {}), notitie }).eq("id", id);
  } else if (error) {
    console.error("[kandidaatmail] logboek bijwerken mislukt: %s", error.message);
  }
  revalidatePath("/admin/sollicitaties");
  revalidatePath("/admin/postvak-in");
  return { status: "ok", naar: a.email, onderwerp, fase: fase && fase !== a.status ? fase : null };
}

export type TalentpoolMailState =
  | { status: "idle" }
  | { status: "fout"; melding: string }
  | { status: "ok"; verstuurd: number; mislukt: number };

/**
 * De talentpool van een weer geopende functie in één keer mailen: iedereen
 * die zich via de functiepagina inschreef en sinds deze opening nog niets
 * kreeg (lib/talentpool.ts `teMailen`), elk in zijn eigen taal en met de
 * kandidaatmail "plek_open", in het logboek van de sollicitatie. Wie eerder
 * al gemaild is, wordt overgeslagen; nog een keer drukken mailt niemand dubbel.
 */
export async function mailTalentpool(vacancyId: string, _prev: TalentpoolMailState, formData: FormData): Promise<TalentpoolMailState> {
  const { sb, admin } = await requirePerm("vacatures");
  // Kandidaten mailen is Postvak-werk; zonder dat recht laat RLS de sollicitaties ook niet zien.
  if (!admin.permissions.includes("postvak")) return { status: "fout", melding: "Kandidaten mailen kan alleen met het recht Postvak." };
  const { data: v } = await sb.from("vacancies").select("id, title, title_en, status, published_at").eq("id", vacancyId).maybeSingle();
  if (!v) return { status: "fout", melding: "Deze vacature bestaat niet meer." };
  if (v.status !== "published") return { status: "fout", melding: "Zet de vacature eerst op Gepubliceerd: dan pas is er plek om over te mailen." };
  const { data, error } = await sb.from("applications").select("*").eq("vacancy_id", vacancyId).eq("talentpool", true);
  if (error) return { status: "fout", melding: error.code === "42703" ? "Migratie 0067 (talentpool) is nog niet gedraaid." : "De talentpool ophalen lukte niet." };
  const ontvangers = teMailen((data as Application[]) || [], v);
  if (!ontvangers.length) return { status: "fout", melding: "Er is niemand meer om te mailen: iedereen kreeg al bericht sinds de plek openging." };

  const afzender = String(formData.get("afzender") || "").trim().slice(0, 80) || voornaamUitEmail(admin.email);
  const [{ sendBrief }, { offerteHuisstijl }] = await Promise.all([import("@/lib/mail"), import("@/lib/offerteHuisstijl")]);
  const { contact, certificaten } = await offerteHuisstijl();
  let verstuurd = 0;
  let mislukt = 0;
  for (const a of ontvangers) {
    const taal = a.lang === "en" ? "en" : "nl";
    const vacature = taal === "en" ? v.title_en || v.title : v.title;
    const brief = stelOp("plek_open", { naam: a.name, vacature, taal, retainLonger: true, afzender });
    const r = await sendBrief({ to: a.email, subject: brief.onderwerp, alineas: [brief.aanhef, ...brief.alineas], groet: brief.groet, replyTo: admin.email, taal, contact, certificaten });
    if (!r.ok) {
      mislukt++;
      console.error("[talentpool] mail aan sollicitatie %s mislukt: %s", a.id, mailFout(r));
      continue;
    }
    verstuurd++;
    const regel: KandidaatMailLog = { sjabloon: "plek_open", onderwerp: brief.onderwerp, at: new Date().toISOString(), door: admin.email };
    const { error: logFout } = await sb.from("applications").update({ mails: [...(a.mails || []), regel] }).eq("id", a.id);
    if (logFout) console.error("[talentpool] logboek bijwerken mislukt: %s", logFout.message);
  }
  revalidatePath(`/admin/vacatures/${vacancyId}`);
  revalidatePath("/admin/vacatures");
  revalidatePath("/admin/sollicitaties");
  if (!verstuurd) return { status: "fout", melding: `Geen enkele mail ging weg (${mislukt} mislukt). Kijk bij Instellingen of mailen aan staat.` };
  return { status: "ok", verstuurd, mislukt };
}

// Geen revalidateSite(): de pagina's zelf veranderen niet, de middleware houdt
// bezoekers tegen. Wél de fout controleren — wie denkt dat de site dicht is
// terwijl hij openstaat (of andersom), hoort dat te weten.
export async function saveMaintenanceSettings(formData: FormData) {
  const { sb } = await requirePerm("instellingen");
  const value = {
    enabled: formData.get("enabled") === "on",
    message: String(formData.get("message") || "").trim(),
  };
  const { error } = await sb.from("site_settings").upsert({ key: "maintenance", value });
  if (error) redirect("/admin/instellingen?fout=opslaan");
  revalidatePath("/admin", "layout");
  redirect("/admin/instellingen?opgeslagen=1");
}

/* ---------- gebruikers en rollen ---------- */

export type InviteState =
  | { status: "idle" }
  | { status: "error"; message: string }
  // `existing`: het adres had al een account. Dan is de link een herstellink.
  | {
      status: "ok"; email: string; roleLabel: string; existing: boolean; link: string;
      mail: "verstuurd" | "uit" | "mislukt";
      /** Waarom het mailen mislukte, zoals Resend het zei (bijv. domein niet geverifieerd). */
      mailMelding?: string;
    };

/**
 * Nodigt een collega uit, of stuurt iemand een nieuwe link.
 *
 * Supabase maakt het account aan; de link maken we zelf en mailen we via
 * Resend als dat is ingesteld — zie `src/lib/invite.ts` waarom niet via de mail
 * van Supabase. De link komt altijd terug naar het scherm, zodat wie uitnodigt
 * hem ook zelf kan doorsturen als de mail niet aankomt.
 *
 * Toegang volgt uit de rij in `admins`, niet uit het account: een auth-account
 * op zichzelf geeft niets.
 */
export async function inviteUser(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { sb, admin } = await requirePerm("gebruikers");
  const { inviteErrorText, inviteLink, isEmail, isExistingAccount, siteUrl } = await import("@/lib/invite");
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const roleId = String(formData.get("role_id") || "");
  if (!isEmail(email)) return { status: "error", message: "Vul een geldig e-mailadres in." };

  const { data: role } = await sb.from("roles").select("label").eq("id", roleId).maybeSingle();
  if (!role) return { status: "error", message: "Kies een rol." };
  const roleLabel = (role as { label: string }).label;

  const { supabaseAdmin, canInvite } = await import("@/lib/supabase/admin");
  if (!canInvite()) {
    return { status: "error", message: "Uitnodigen staat uit: SUPABASE_SERVICE_ROLE_KEY ontbreekt in Vercel." };
  }
  const sa = supabaseAdmin();

  // Maakt het account aan als het er nog niet is. Voor wie al is uitgenodigd
  // maar de link nooit gebruikte, komt er een nieuwe; de oude vervalt.
  let existing = false;
  let result = await sa.auth.admin.generateLink({ type: "invite", email });

  // Bestond het account al (bevestigd), dan een herstellink. Kent de collega
  // zijn wachtwoord, dan logt hij gewoon in; anders kiest hij er hiermee een.
  // Zonder deze link zat wie nooit inlogde vast: "wachtwoord vergeten" is er niet.
  if (result.error && isExistingAccount(result.error)) {
    existing = true;
    result = await sa.auth.admin.generateLink({ type: "recovery", email });
  }
  if (result.error) {
    const e = result.error;
    console.error("[uitnodigen] generateLink voor %s: %s %s %s", email, e.status, e.code, e.message);
    return { status: "error", message: inviteErrorText(e) };
  }
  const { user, properties } = result.data;

  const rowError = await addAdminRow(sb, user.id, email, roleId, admin.userId);
  if (rowError) return { status: "error", message: rowError };

  const link = inviteLink(siteUrl(), properties.hashed_token, existing ? "recovery" : "invite");
  const { sendInvite } = await import("@/lib/mail");
  // Het systeem mailt de link zelf, net als de meldingen bij inzendingen. Lukt
  // dat niet (nog geen mailkoppeling, of Resend weigert), dan staat de link op
  // het scherm om zelf door te sturen.
  const sent = await sendInvite({
    to: email, link, invitedBy: admin.email, roleLabel,
    soort: existing ? "recovery" : "invite", replyTo: admin.email,
  });
  const mail = sent.ok ? "verstuurd" : sent.reden === "uit" ? "uit" : "mislukt";
  const mailMelding = !sent.ok && sent.reden === "geweigerd" ? sent.melding : undefined;
  return { status: "ok", email, roleLabel, existing, link, mail, mailMelding };
}

/**
 * Tweestapsverificatie van een collega opnieuw laten instellen, bijvoorbeeld
 * na een kwijtgeraakte of vervangen telefoon. Verwijdert alle authenticators
 * van dat account; bij de volgende inlog stelt die collega een nieuwe in.
 *
 * Twee voorwaarden bovenop het recht `gebruikers`:
 * - niet voor jezelf: dat kan op Account, en daar vraagt Supabase je code;
 * - wie dit doet is zelf met een code ingelogd (aal2). Anders kan een gestolen
 *   wachtwoord van een beheerder de beveiliging van iedereen uitzetten.
 */
export async function resetMfa(userId: string) {
  const { sb, admin } = await requirePerm("gebruikers");
  if (userId === admin.userId) redirect("/admin/gebruikers?fout=mfa-jezelf");
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/admin/gebruikers?fout=mfa-eerst-zelf");

  // Alleen voor mensen met toegang tot dit paneel, niet voor elk auth-account.
  const { data: row } = await sb.from("admins").select("email").eq("user_id", userId).maybeSingle();
  if (!row) redirect("/admin/gebruikers?fout=opslaan");

  const { supabaseAdmin, canInvite } = await import("@/lib/supabase/admin");
  if (!canInvite()) redirect("/admin/gebruikers?fout=geen-sleutel");
  const sa = supabaseAdmin();
  const { data, error } = await sa.auth.admin.mfa.listFactors({ userId });
  if (error) {
    console.error("[tweestaps herstellen] listFactors %s: %s", userId, error.message);
    redirect("/admin/gebruikers?fout=mfa-herstellen");
  }
  for (const f of data.factors) {
    const { error: e } = await sa.auth.admin.mfa.deleteFactor({ userId, id: f.id });
    if (e) {
      console.error("[tweestaps herstellen] deleteFactor %s: %s", f.id, e.message);
      redirect("/admin/gebruikers?fout=mfa-herstellen");
    }
  }
  const collega = (row as { email: string }).email;
  console.info("[tweestaps herstellen] %s door %s", collega, admin.email);
  // Een wijziging aan iemands beveiliging hoort hij te weten. Lukt de mail
  // niet, dan is het herstellen niet minder gelukt.
  const { sendMfaResetNotice } = await import("@/lib/mail");
  await sendMfaResetNotice({ to: collega, door: admin.email });
  revalidatePath("/admin/gebruikers");
  redirect("/admin/gebruikers?opgeslagen=mfa-hersteld");
}

async function addAdminRow(sb: Sb, userId: string, email: string, roleId: string, invitedBy: string) {
  const { error } = await sb.from("admins").upsert(
    { user_id: userId, email, role_id: roleId, invited_at: new Date().toISOString(), invited_by: invitedBy },
    { onConflict: "user_id" }
  );
  revalidatePath("/admin/gebruikers");
  if (!error) return null;
  console.error("[uitnodigen] admins-rij voor %s: %s", email, error.message);
  // Dezelfde databasetrigger als bij setUserRole: de laatste beheerder mag
  // zijn recht `gebruikers` niet kwijtraken, ook niet via een nieuwe uitnodiging.
  return /rollen mag beheren/i.test(error.message)
    ? "Geweigerd: er moet minstens één gebruiker overblijven die rollen mag beheren."
    : "Het account staat klaar, maar toegang geven mislukte. Probeer het opnieuw.";
}

export async function setUserRole(userId: string, formData: FormData) {
  const { sb } = await requirePerm("gebruikers");
  const roleId = String(formData.get("role_id") || "");
  if (!roleId) return;
  const { error } = await sb.from("admins").update({ role_id: roleId }).eq("user_id", userId);
  // De databasetrigger weigert het degraderen van de laatste beheerder. Die
  // fout is geen bug maar de bedoeling — toon hem in plaats van hem te slikken.
  if (error) redirect("/admin/gebruikers?fout=laatste-beheerder");
  revalidatePath("/admin/gebruikers");
}

/**
 * Haalt iemands toegang weg.
 *
 * Alleen de rij in `admins`; het auth-account blijft bestaan. Zo raakt niemand
 * per ongeluk een account kwijt dat elders nog gebruikt wordt, en is toegang
 * teruggeven een kwestie van opnieuw uitnodigen.
 */
export async function removeUser(userId: string) {
  const { sb, admin } = await requirePerm("gebruikers");
  if (userId === admin.userId) redirect("/admin/gebruikers?fout=jezelf");
  const { error } = await sb.from("admins").delete().eq("user_id", userId);
  if (error) redirect("/admin/gebruikers?fout=laatste-beheerder");
  revalidatePath("/admin/gebruikers");
}

export async function saveRole(formData: FormData) {
  const { sb } = await requirePerm("gebruikers");
  const { normalizePermissions, ALL_PERMISSIONS, OWNER_ROLE_KEY } = await import("@/lib/permissions");

  const id = String(formData.get("id") || "");
  const label = String(formData.get("label") || "").trim();
  if (!label) redirect("/admin/gebruikers?fout=naam");

  const chosen = normalizePermissions(ALL_PERMISSIONS.filter((p) => formData.get(`perm.${p}`) === "on"));

  if (id) {
    const { data: existing } = await sb.from("roles").select("key, is_system").eq("id", id).maybeSingle();
    // De systeemrol houdt altijd alles. Zonder die regel kun je met twee
    // klikken de rol uitkleden waar je eigen toegang aan hangt.
    const permissions =
      (existing as { key?: string })?.key === OWNER_ROLE_KEY ? ALL_PERMISSIONS : chosen;
    const { error } = await sb.from("roles").update({ label, permissions }).eq("id", id);
    if (error) redirect("/admin/gebruikers?fout=laatste-beheerder");
  } else {
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    if (!key) redirect("/admin/gebruikers?fout=naam");
    const { error } = await sb.from("roles").insert({ key, label, permissions: chosen });
    if (error) redirect("/admin/gebruikers?fout=rol-bestaat-al");
  }
  revalidatePath("/admin/gebruikers");
  redirect("/admin/gebruikers?opgeslagen=1");
}

export async function deleteRole(id: string) {
  const { sb } = await requirePerm("gebruikers");
  const { data: role } = await sb.from("roles").select("is_system").eq("id", id).maybeSingle();
  if ((role as { is_system?: boolean })?.is_system) redirect("/admin/gebruikers?fout=systeemrol");
  // Rollen met gebruikers eraan laten we staan: die gebruikers zouden anders
  // in het niets belanden. Verplaats ze eerst.
  const { count } = await sb.from("admins").select("user_id", { count: "exact", head: true }).eq("role_id", id);
  if ((count ?? 0) > 0) redirect("/admin/gebruikers?fout=rol-in-gebruik");
  const { error } = await sb.from("roles").delete().eq("id", id);
  if (error) redirect("/admin/gebruikers?fout=laatste-beheerder");
  revalidatePath("/admin/gebruikers");
}

/* ---------- verwijderen van inzendingen ---------- */

// Cv's verwijderen loopt via removeCvs() in src/lib/cvs.ts, gedeeld met de
// dagelijkse opschoning (api/cron/opruimen): die controleert of het bestand
// écht weg is, want Storage meldt geen fout als een policy het tegenhoudt.

/**
 * Verwijdert een sollicitatie inclusief het cv.
 *
 * Volgorde is niet vrijblijvend: eerst het pad ophalen, dan het bestand, dan
 * de rij. Andersom houd je een wees over in de opslag waar niets meer naar
 * verwijst — en die is via de applicatie niet meer te vinden.
 *
 * Zonder deze actie bestond er geen enkele manier om een cv te verwijderen,
 * ook niet voor de superadmin. Voor een organisatie die zich aan een
 * bewaartermijn moet houden is dat geen detail.
 */
export async function deleteApplication(id: string) {
  const { sb } = await requirePerm("postvak");
  const { data } = await sb.from("applications").select("cv_path").eq("id", id).maybeSingle();
  const cvPath = (data as { cv_path?: string | null })?.cv_path;
  if (cvPath && !(await removeCvs(sb, [cvPath]))) redirect("/admin/postvak-in?fout=cv-verwijderen");
  await sb.from("applications").delete().eq("id", id);
  revalidatePath("/admin/postvak-in");
  revalidatePath("/admin/sollicitaties");
  redirect("/admin/postvak-in?opgeslagen=1");
}

export async function deleteMessage(id: string) {
  const { sb } = await requirePerm("postvak");
  await sb.from("contact_messages").delete().eq("id", id);
  revalidatePath("/admin/postvak-in");
  revalidatePath("/admin/berichten");
  redirect("/admin/postvak-in?opgeslagen=1");
}

/* ---------- doorverwijzingen ---------- */

/**
 * Stuurt een oud adres door na een slugwijziging, zoals WordPress dat ook deed.
 *
 * Twee dingen voorkomen dat het na een paar keer hernoemen misgaat:
 * - regels die naar het oude adres wezen, wijzen voortaan direct naar het
 *   nieuwe — geen ketens van doorverwijzingen, die kosten Google waarde;
 * - een regel mét het nieuwe adres als bron (terug-hernoemd) verdwijnt, anders
 *   zou de pagina naar zichzelf doorsturen.
 *
 * Fouten worden genegeerd: zonder recht op SEO, of vóór migratie 0007, blijft
 * alleen de doorverwijzing uit. Het opslaan zelf is dan al gelukt.
 */
async function autoRedirect(sb: Sb, from: string, to: string) {
  await sb.from("redirects").update({ destination: to }).eq("destination", from);
  await sb.from("redirects").delete().eq("source", to);
  await sb.from("redirects").upsert(
    { source: from, destination: to, permanent: true, note: "Automatisch: adres gewijzigd" },
    { onConflict: "source" }
  );
}

/**
 * Staat er (weer) echte inhoud op een adres, dan hoort daar geen
 * doorverwijzing meer op: de middleware komt vóór de pagina, dus die zou
 * onbereikbaar blijven. Gebeurt na publiceren, terugzetten en een slug die
 * terugkeert. Fouten negeren — zonder recht op SEO of vóór migratie 0007 is er
 * niets op te ruimen, of kan het niet.
 */
async function clearRedirect(sb: Sb, path: string) {
  const { coveringSources } = await import("@/lib/redirects");
  await sb.from("redirects").delete().in("source", coveringSources(path));
}

/**
 * Na het verwijderen van iets dat live stond: door naar Doorverwijzingen met
 * het oude adres al ingevuld. Die URL staat misschien in Google of in een
 * mailtje; beslissen waar hij heen moet kost nu tien seconden, later een 404.
 */
function offerRedirect(permissions: string[], path: string, wat: string) {
  if (!permissions.includes("seo")) return;
  redirect(`/admin/seo/doorverwijzingen?bron=${encodeURIComponent(path)}&verwijderd=${wat}#nieuw`);
}

/** Paden die de site zelf serveert; daar hoort geen doorverwijzing op. */
async function livePaths(sb: Sb): Promise<Set<string>> {
  const [pages, posts, vacancies] = await Promise.all([
    sb.from("pages").select("slug"),
    sb.from("posts").select("slug"),
    sb.from("vacancies").select("slug"),
  ]);
  return new Set([
    "/", "/blog", "/vacatures", "/vacatures/open-sollicitatie",
    ...((pages.data as { slug: string }[]) || []).map((p) => (p.slug === "home" ? "/" : `/${p.slug}`)),
    ...((posts.data as { slug: string }[]) || []).map((p) => `/blog/${p.slug}`),
    ...((vacancies.data as { slug: string }[]) || []).map((v) => `/vacatures/${v.slug}`),
  ]);
}

export async function saveRedirect(formData: FormData) {
  const { sb } = await requirePerm("seo");
  const {
    checkSource, checkDestination, coveredByWordpress, createsLoop, normalizePath,
  } = await import("@/lib/redirects");
  const back = (fout: string) =>
    redirect(`/admin/seo/doorverwijzingen?fout=${fout}&bron=${encodeURIComponent(String(formData.get("source") || ""))}` +
      `&doel=${encodeURIComponent(String(formData.get("destination") || ""))}#nieuw`);

  const src = checkSource(String(formData.get("source") || ""));
  if (!src.ok) back(`bron-${src.reason}`);
  const dst = checkDestination(String(formData.get("destination") || ""));
  if (!dst.ok) back(`doel-${dst.reason}`);
  const source = (src as { source: string }).source;
  const destination = (dst as { destination: string }).destination;

  if (!/^https?:\/\//i.test(destination) && normalizePath(destination) === source) back("zelfde");
  if (coveredByWordpress(source)) back("bron-vast");
  // Staat hier een echte pagina, dan zou de doorverwijzing hem onbereikbaar
  // maken — de middleware komt vóór de pagina aan de beurt.
  const live = await livePaths(sb);
  if (live.has(source)) back("bron-bestaat");
  if (source.endsWith("/*")) {
    // Een wildcard vangt ook het pad zelf en alles eronder: daar mag geen
    // bestaande pagina tussen zitten.
    const prefix = source.slice(0, -2);
    if ([...live].some((p) => p === prefix || p.startsWith(`${prefix}/`))) back("bron-bestaat");
  }

  const { data: rules, error: readError } = await sb.from("redirects").select("source, destination, permanent");
  if (readError) back("migratie");
  if (createsLoop(source, destination, rules || [])) back("lus");

  const { error } = await sb.from("redirects").insert({
    source,
    destination,
    permanent: formData.get("permanent") !== "tijdelijk",
    note: String(formData.get("note") || "").trim() || null,
  });
  if (error) back(error.code === "23505" ? "bron-dubbel" : "opslaan");

  // Opgelost: de 404 hoeft niet meer in de lijst. Bij een regel met /* alles
  // eronder, want dat vangt de regel nu ook af.
  if (source.endsWith("/*")) await sb.from("missing_paths").delete().like("path", `${source.slice(0, -1)}%`);
  else await sb.from("missing_paths").delete().eq("path", source);

  revalidatePath("/admin/seo/doorverwijzingen");
  redirect("/admin/seo/doorverwijzingen?opgeslagen=doorverwijzing");
}

export async function deleteRedirect(id: string) {
  const { sb } = await requirePerm("seo");
  await sb.from("redirects").delete().eq("id", id);
  revalidatePath("/admin/seo/doorverwijzingen");
}

export async function setMissingIgnored(path: string, ignored: boolean) {
  const { sb } = await requirePerm("seo");
  await sb.from("missing_paths").update({ ignored }).eq("path", path);
  revalidatePath("/admin/seo/doorverwijzingen");
}

/* ---------- versies en prullenbak ---------- */

/**
 * Zet een versie terug, of haalt iets uit de prullenbak.
 *
 * Het terugschrijven is een gewone upsert met de rechten van de gebruiker, dus
 * RLS geldt gewoon en de trigger maakt er weer een versie van: terugzetten is
 * zelf ook ongedaan te maken.
 *
 * Een pagina komt terug met de blokken die met haar verdwenen. Die herkennen we
 * aan hetzelfde moment: de database verwijdert ze in dezelfde transactie, en
 * now() is binnen een transactie overal gelijk.
 */
export async function restoreRevision(id: number, back: string) {
  const { sb, admin } = await requireAdmin();
  const { mayRestore, primaryKey, restorableFields } = await import("@/lib/revisions");
  // Alleen terug naar een adminscherm; een open doorverwijzing is een phishingkans.
  const target = back.startsWith("/admin") ? back.split("#")[0] : "/admin";
  const withParam = (k: string, v: string) => `${target}${target.includes("?") ? "&" : "?"}${k}=${v}`;

  const { data: rev } = await sb.from("revisions").select("*").eq("id", id).maybeSingle();
  if (!rev) redirect(withParam("fout", "versie-weg"));
  const table = rev.table_name as import("@/lib/revisions").RevisionTable;
  if (!mayRestore(table, admin.permissions)) redirect(withParam("fout", "geen-rechten"));

  // Bestaat de rij nog, dan blijft een blok op zijn huidige plek staan.
  const pk = primaryKey(table);
  const { data: existing } = await sb.from(table).select(pk).eq(pk, rev.row_id).maybeSingle();
  const fields = restorableFields(table, rev.data, Boolean(existing));

  const { error } = await sb.from(table).upsert(fields, { onConflict: pk });
  if (error) {
    // 23505: het adres (slug) is intussen door iets anders in gebruik.
    // 23503: een blok waarvan de pagina ook weg is.
    const fout = error.code === "23505" ? "slug-bestaat-al" : error.code === "23503" ? "pagina-eerst" : "terugzetten";
    redirect(withParam("fout", fout));
  }

  if (table === "pages" && rev.action === "delete") {
    const { data: blocks } = await sb
      .from("revisions")
      .select("data")
      .eq("table_name", "blocks")
      .eq("action", "delete")
      .eq("created_at", rev.created_at)
      .filter("data->>page_id", "eq", rev.row_id);
    const rows = ((blocks as { data: Record<string, unknown> }[]) || []).map((b) => restorableFields("blocks", b.data, false));
    if (rows.length) await sb.from("blocks").upsert(rows, { onConflict: "id" });
  }

  // Staat het teruggezette weer live, dan mag een oude doorverwijzing op zijn
  // adres (bijvoorbeeld aangemaakt na het verwijderen) het niet wegsturen.
  const d = rev.data as { slug?: string; published?: boolean; status?: string };
  const live = table === "pages" ? d.published : d.status === "published";
  if (live && d.slug) {
    const path = table === "pages" ? (d.slug === "home" ? "/" : `/${d.slug}`)
      : table === "posts" ? `/blog/${d.slug}`
      : table === "vacancies" ? `/vacatures/${d.slug}`
      : null;
    if (path) await clearRedirect(sb, path);
  }

  revalidateSite();
  revalidatePath("/admin", "layout");
  redirect(withParam("opgeslagen", "teruggezet"));
}

/* ---------- postvak: meerdere tegelijk ---------- */

/**
 * Bulkactie vanuit het Postvak IN. De selectie komt binnen als `sel`-velden
 * met "bericht:<id>" of "sollicitatie:<id>".
 *
 * "Gelezen" betekent per soort iets anders, net als "onbehandeld": een bericht
 * krijgt read = true, een nieuwe sollicitatie gaat naar "In behandeling".
 *
 * Verwijderen volgt dezelfde volgorde als deleteApplication: eerst de cv's uit
 * de opslag, dan pas de rijen. Mislukt het eerste, dan blijft alles staan —
 * een rij zonder cv is erger dan niets doen, want dan lijkt het gewist.
 */
export async function bulkInbox(formData: FormData) {
  const { sb } = await requirePerm("postvak");
  const intent = String(formData.get("intent") || "");
  const terug = String(formData.get("terug") || "/admin/postvak-in");
  const back = terug.startsWith("/admin/postvak-in") ? terug : "/admin/postvak-in";
  const withParam = (k: string, v: string) => `${back}${back.includes("?") ? "&" : "?"}${k}=${v}`;

  const sel = formData.getAll("sel").map(String);
  const msgIds = sel.filter((s) => s.startsWith("bericht:")).map((s) => s.slice("bericht:".length));
  const appIds = sel.filter((s) => s.startsWith("sollicitatie:")).map((s) => s.slice("sollicitatie:".length));
  if (!msgIds.length && !appIds.length) redirect(back);

  if (intent === "gelezen") {
    if (msgIds.length) await sb.from("contact_messages").update({ read: true }).in("id", msgIds);
    if (appIds.length) await sb.from("applications").update({ status: "in_behandeling" }).in("id", appIds).eq("status", "nieuw");
  } else if (intent === "verwijderen") {
    if (appIds.length) {
      const { data: apps } = await sb.from("applications").select("id, cv_path").in("id", appIds);
      const paths = ((apps as { cv_path: string | null }[]) || []).map((a) => a.cv_path).filter(Boolean) as string[];
      if (!(await removeCvs(sb, paths))) redirect(withParam("fout", "cv-verwijderen"));
      await sb.from("applications").delete().in("id", appIds);
    }
    if (msgIds.length) await sb.from("contact_messages").delete().in("id", msgIds);
  } else {
    redirect(back);
  }

  revalidatePath("/admin", "layout");
  redirect(withParam("opgeslagen", intent === "verwijderen" ? "definitief" : "gelezen"));
}

/* ---------- bedrijfsbezoek ---------- */

/** Terug naar een scherm onder /admin/bezoek, met een melding erbij. */
function bezoekBack(back: string) {
  const target = back.startsWith("/admin/bezoek") ? back.split("#")[0] : "/admin/bezoek/bedrijven";
  return (k: string, v: string) => `${target}${target.includes("?") ? "&" : "?"}${k}=${v}`;
}

/**
 * Zet een herkend bedrijf op de bellijst, met in de notitie wat het bekeek —
 * zodat wie belt weet waar het gesprek over kan gaan.
 *
 * Staat het bedrijf er al (gekoppeld, zelfde e-maildomein of zelfde naam),
 * dan geen tweede lead maar alleen de koppeling. Vraagt twee rechten: `bezoek`
 * om het bedrijf te zien, `bellijst` om de lead te maken.
 */
export async function addLeadFromCompany(key: string, back: string) {
  const { sb, admin } = await requireAdmin();
  const withParam = bezoekBack(back);
  if (!admin.permissions.includes("bezoek") || !admin.permissions.includes("bellijst")) redirect(withParam("fout", "geen-rechten"));

  const { loadCompanies } = await import("@/lib/companiesDb");
  const { leadNotes } = await import("@/lib/companies");
  const { when } = await import("@/lib/dashboard");
  const { companies } = await loadCompanies(sb, 90, admin.permissions);
  const c = companies.find((x) => x.key === key);
  if (!c) redirect(withParam("fout", "bedrijf-weg"));

  let leadId = c.lead?.id ?? null;
  if (!leadId) {
    const { data, error } = await sb
      .from("leads")
      .insert({
        name: c.name,
        company: c.domain && c.domain !== c.name ? c.domain : null,
        source: "websitebezoek",
        notes: leadNotes(c, when),
        status: "te_bellen",
      })
      .select("id")
      .single();
    if (error || !data) redirect(withParam("fout", "opslaan"));
    leadId = (data as { id: string }).id;
  }
  // Zonder migratie 0010 lukt de koppeling niet; de lead staat er dan wel.
  await sb.from("company_profiles").upsert({ key, name: c.name, domain: c.domain, lead_id: leadId }, { onConflict: "key" });

  revalidatePath("/admin", "layout");
  redirect(withParam("opgeslagen", "op-bellijst"));
}

/**
 * Niet meer volgen, of weer wel. Niet volgen verbergt het bedrijf én zorgt
 * dat de tracker bij volgende bezoeken geen bedrijfsnaam meer opslaat — voor
 * het eigen kantoor, een leverancier, of een eenmanszaak die dat liever niet
 * heeft.
 */
export async function setCompanyIgnored(key: string, name: string, domain: string | null, ignored: boolean, back: string) {
  const { sb } = await requirePerm("bezoek");
  const withParam = bezoekBack(back);
  const { error } = await sb.from("company_profiles").upsert({ key, name, domain, ignored }, { onConflict: "key" });
  if (error) redirect(withParam("fout", "migratie-0010"));
  revalidatePath("/admin", "layout");
  redirect(withParam("opgeslagen", ignored ? "niet-volgen" : "weer-volgen"));
}

/**
 * Vergeten: haalt de bedrijfsnaam uit alle eerdere bezoeken en zet het
 * bedrijf op niet volgen. De bezoeken zelf blijven meetellen, alleen zonder
 * bedrijf. Bedoeld voor een verzoek om verwijdering — bij een eenmanszaak is
 * de bedrijfsnaam een persoonsgegeven.
 */
export async function forgetCompany(key: string, name: string, domain: string | null) {
  const { sb } = await requirePerm("bezoek");
  const withParam = bezoekBack("/admin/bezoek/bedrijven");
  const cleared = { company: null, company_domain: null, company_source: null, is_company: false };

  const { error: profileError } = await sb
    .from("company_profiles")
    .upsert({ key, name, domain, ignored: true }, { onConflict: "key" });
  if (profileError) redirect(withParam("fout", "migratie-0010"));

  if (domain) {
    const { error } = await sb.from("page_views").update(cleared).eq("company_domain", domain);
    if (error) redirect(withParam("fout", "opslaan"));
  }
  // Oudere bezoeken hebben geen domein, alleen een naam. Alle namen die bij
  // deze sleutel horen, over de hele bewaartermijn.
  const { fetchPageViews } = await import("@/lib/analyticsDb");
  const { companyKey } = await import("@/lib/companies");
  const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const rows = await fetchPageViews(sb, since, "id, company, company_domain", { onlyCompanies: true });
  const names = [...new Set(rows.filter((r) => r.company && companyKey(r.company, r.company_domain ?? null) === key).map((r) => r.company!))];
  if (names.length) {
    const { error } = await sb.from("page_views").update(cleared).in("company", names);
    if (error) redirect(withParam("fout", "opslaan"));
  }

  revalidatePath("/admin", "layout");
  redirect(withParam("opgeslagen", "vergeten"));
}

/* ---------- partners (migratie 0022) ---------- */

// Partners horen bij sales: alles onder het recht `bellijst`, net als de
// policies in 0022.

/** Getal uit een formulierveld; komma of punt als decimaalteken. */
function getal(formData: FormData, naam: string): number | null {
  const ruw = String(formData.get(naam) ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!ruw) return null;
  const n = Number(ruw);
  return Number.isFinite(n) ? n : null;
}

const datumOf = (formData: FormData, naam: string) => {
  const v = String(formData.get(naam) || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};

/** Nieuwe partner of wijzigen; zonder code maakt het systeem er een uit de naam van het kantoor. */
export async function savePartner(formData: FormData) {
  const { sb } = await requirePerm("bellijst");
  const { normaliseerPartnercode, codeVoorstel } = await import("@/lib/partners");
  const id = String(formData.get("id") || "");
  const terug = id ? `/admin/partners/${id}` : "/admin/partners";
  const kantoor = String(formData.get("kantoor") || "").trim();
  if (!kantoor) redirect(`${terug}?fout=partner-kantoor`);
  const pct = (naam: string, standaard: number) => {
    const n = getal(formData, naam);
    return n === null ? standaard : Math.min(100, Math.max(0, n));
  };
  const tekst = (naam: string) => String(formData.get(naam) || "").trim() || null;
  const rij = {
    kantoor,
    code: normaliseerPartnercode(formData.get("code")) ?? codeVoorstel(kantoor),
    naam: tekst("naam"),
    email: tekst("email"),
    telefoon: tekst("telefoon"),
    model: formData.get("model") === "reseller" ? "reseller" : "aanbreng",
    pct_jaar_een: pct("pct_jaar_een", 50),
    pct_vervolg: pct("pct_vervolg", 25),
    notitie: tekst("notitie"),
  };
  const fout = (code?: string) => (code === "23505" ? "partner-code" : code === "PGRST205" || code === "42P01" ? "migratie-0022" : "opslaan");
  if (id) {
    const { error } = await sb.from("partners").update(rij).eq("id", id);
    if (error) redirect(`${terug}?fout=${fout(error.code)}`);
    revalidatePath("/admin/partners");
    redirect(`${terug}?opgeslagen=1`);
  }
  const { data, error } = await sb.from("partners").insert(rij).select("id").single();
  if (error || !data) redirect(`/admin/partners?fout=${fout(error?.code)}#nieuw`);
  revalidatePath("/admin/partners");
  redirect(`/admin/partners/${(data as { id: string }).id}?opgeslagen=partner`);
}

/** Aan of uit: een inactieve partner koppelt geen nieuwe aanvragen meer, zijn overzicht blijft staan. */
export async function setPartnerActief(id: string, actief: boolean) {
  const { sb } = await requirePerm("bellijst");
  await sb.from("partners").update({ actief }).eq("id", id);
  revalidatePath("/admin/partners");
  revalidatePath(`/admin/partners/${id}`);
}

/** Alleen zonder klanten; anders weigert de database (on delete restrict) en blijft hij staan. */
export async function deletePartner(id: string) {
  const { sb } = await requirePerm("bellijst");
  // De bestanden (0034) gaan mee: de rijen via on delete cascade, de bestanden zelf hierna uit de bucket.
  const { data: bestanden } = await sb.from("partner_bestanden").select("pad").eq("partner_id", id);
  const { error } = await sb.from("partners").delete().eq("id", id);
  if (error) redirect(`/admin/partners/${id}?fout=${error.code === "23503" ? "partner-klanten" : "opslaan"}`);
  const paden = ((bestanden as { pad: string }[] | null) || []).map((b) => b.pad);
  if (paden.length) await sb.storage.from("partnerbestanden").remove(paden);
  revalidatePath("/admin/partners");
  redirect("/admin/partners?opgeslagen=definitief-weg");
}

/** Klant van een partner toevoegen of wijzigen; met `klant` (id) is het een wijziging. */
export async function savePartnerKlant(partnerId: string, formData: FormData) {
  const { sb } = await requirePerm("bellijst");
  const terug = `/admin/partners/${partnerId}`;
  const klantId = String(formData.get("klant") || "");
  const bedrijf = String(formData.get("bedrijf") || "").trim();
  const medewerkers = getal(formData, "medewerkers");
  const tarief = getal(formData, "tarief");
  const start = datumOf(formData, "start");
  const eind = datumOf(formData, "eind");
  if (!bedrijf || !medewerkers || medewerkers < 1 || tarief === null || tarief < 0 || !start) {
    redirect(`${terug}?fout=partner-klant#klanten`);
  }
  if (eind && start && eind < start) redirect(`${terug}?fout=partner-eind#klanten`);
  const rij = {
    partner_id: partnerId, bedrijf, medewerkers: Math.round(medewerkers as number), tarief, start, eind,
    notitie: String(formData.get("notitie") || "").trim() || null,
  };
  const { error } = klantId
    ? await sb.from("partner_klanten").update(rij).eq("id", klantId).eq("partner_id", partnerId)
    : await sb.from("partner_klanten").insert(rij);
  if (error) redirect(`${terug}?fout=opslaan#klanten`);
  revalidatePath("/admin/partners");
  revalidatePath(terug);
  redirect(`${terug}?opgeslagen=partner-klant#klanten`);
}

export async function deletePartnerKlant(partnerId: string, klantId: string) {
  const { sb } = await requirePerm("bellijst");
  await sb.from("partner_klanten").delete().eq("id", klantId).eq("partner_id", partnerId);
  revalidatePath("/admin/partners");
  revalidatePath(`/admin/partners/${partnerId}`);
}
