import { supabasePublic } from "./supabase/public";
import { coveredByWordpress } from "./redirects";
import type { Block, Page, Post, Vacancy } from "./types";

/**
 * De publieke inhoud uit de database. Eén regel voor alle helpers hier:
 * "bestaat niet" en "de database doet het niet" zijn twee verschillende
 * dingen. Het eerste geeft null of een lege lijst (en dus een 404 of een lege
 * sitemap); het tweede gooit een DatabaseFout. Een storing mag nooit op een
 * 404 of een lege sitemap lijken: Next houdt bij een fout tijdens de
 * revalidatie de laatst gelukte versie van de pagina in de cache, en een
 * verse aanvraag krijgt een 500, wat Google als tijdelijk ziet.
 */
export class DatabaseFout extends Error {
  constructor(wat: string, oorzaak: { message?: string; code?: string } | null) {
    super(`${wat}: ${oorzaak?.message ?? "onbekende fout"}${oorzaak?.code ? ` (${oorzaak.code})` : ""}`);
    this.name = "DatabaseFout";
  }
}

function gelukt<T>(res: { data: T; error: { message?: string; code?: string } | null }, wat: string): T {
  if (res.error) throw new DatabaseFout(wat, res.error);
  return res.data;
}

export async function getPage(slug: string): Promise<{ page: Page; blocks: Block[] } | null> {
  const sb = supabasePublic();
  const page = gelukt(
    await sb.from("pages").select("*").eq("slug", slug).eq("published", true).maybeSingle(),
    `pagina ${slug}`,
  ) as Page | null;
  if (!page) return null;
  const blocks = gelukt(await sb.from("blocks").select("*").eq("page_id", page.id).order("sort"), `blokken van ${slug}`);
  return { page, blocks: (blocks as Block[]) || [] };
}

/** Staat deze pagina gepubliceerd in de database? Lichter dan getPage(): geen blokken. */
export async function isGepubliceerd(slug: string): Promise<boolean> {
  const sb = supabasePublic();
  const rij = gelukt(
    await sb.from("pages").select("id").eq("slug", slug).eq("published", true).maybeSingle(),
    `pagina ${slug}`,
  );
  return rij !== null;
}

export async function getPublishedPages(): Promise<Page[]> {
  const sb = supabasePublic();
  const data = gelukt(await sb.from("pages").select("*").eq("published", true).order("sort"), "gepubliceerde pagina's");
  return (data as Page[]) || [];
}

export async function getSetting<T = Record<string, unknown>>(key: string): Promise<T | null> {
  const sb = supabasePublic();
  const data = gelukt(await sb.from("site_settings").select("value").eq("key", key).maybeSingle(), `instelling ${key}`);
  return (data?.value as T) ?? null;
}

export async function getPublishedVacancies(): Promise<Vacancy[]> {
  const sb = supabasePublic();
  const data = gelukt(
    await sb.from("vacancies").select("*").eq("status", "published").order("published_at", { ascending: false }),
    "gepubliceerde vacatures",
  );
  return (data as Vacancy[]) || [];
}

/**
 * De bezette functies: gesloten vacatures, die als functiepagina met een
 * talentpool blijven staan (lib/talentpool.ts, HALO-herstelplan v2). Voor de
 * sitemap, Werken bij en de vakgebiedpagina's; niet voor de feeds en niet voor
 * Google for Jobs. Op titel, zodat de volgorde vast is.
 */
export async function getBezetteFuncties(): Promise<Vacancy[]> {
  const sb = supabasePublic();
  const data = gelukt(
    await sb.from("vacancies").select("*").eq("status", "closed").order("title"),
    "bezette functies",
  );
  return (data as Vacancy[]) || [];
}

/**
 * Eén vacature voor haar eigen pagina: gepubliceerd óf gesloten. Een gesloten
 * vacature blijft bereikbaar (zonder JobPosting) in plaats van een 404: toen in november 2026 achttien
 * vacatures dichtgingen, haalde Google ze binnen een dag weg en zakte het
 * verkeer van ±25 naar 4 klikken per dag (HALO-herstelplan). Sinds december
 * 2026 is zo'n pagina een functiepagina met een talentpool, die ook in de
 * sitemap en op Werken bij staat (getBezetteFuncties); feeds en Google for
 * Jobs blijven alleen voor open vacatures. Een concept blijft een 404
 * (voorbeeldmodus: lib/voorbeeld.ts).
 */
export async function getVacancy(slug: string): Promise<Vacancy | null> {
  const sb = supabasePublic();
  const data = gelukt(
    await sb.from("vacancies").select("*").eq("slug", slug).in("status", ["published", "closed"]).maybeSingle(),
    `vacature ${slug}`,
  );
  return (data as Vacancy) || null;
}

export async function getPublishedPosts(): Promise<Post[]> {
  const sb = supabasePublic();
  const data = gelukt(
    await sb.from("posts").select("*").eq("status", "published").order("published_at", { ascending: false }),
    "gepubliceerde artikelen",
  );
  // Een artikel met een vaste doorverwijzing (uitgewerkt tot een gids,
  // GIDS_REDIRECTS in lib/redirects.ts) is onbereikbaar en hoort in geen
  // lijst, sitemap of llms.txt, ook niet zolang de rij nog gepubliceerd staat.
  return ((data as Post[]) || []).filter((p) => !coveredByWordpress(`/blog/${p.slug}`));
}

export async function getPost(slug: string): Promise<Post | null> {
  const sb = supabasePublic();
  const data = gelukt(
    await sb.from("posts").select("*").eq("slug", slug).eq("status", "published").maybeSingle(),
    `artikel ${slug}`,
  );
  return (data as Post) || null;
}

// De terugvalwaarden staan in lib/contact.ts (zonder supabase-js, voor de
// middleware); hier opnieuw aangeboden zodat bestaande imports blijven werken.
export { CONTACT_FALLBACK, type ContactInfo } from "./contact";
