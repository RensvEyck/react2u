import type { supabaseServer } from "./supabase/server";
import { isMissingTable } from "./dbErrors";
import { bedrijfSleutel } from "./klanten";
import type { Bericht, Bezoeker, BezoekView, Klik, OfferteGebeurtenisKort, OfferteKort } from "./klantBezoek";
import { sectiePad } from "./secties";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** De kolommen die sessies, heatmap en route nodig hebben; geen land, dat zegt bij een bekende klant niets. */
const KOLOMMEN = "id, path, referrer_host, visitor_hash, created_at, company, company_domain, company_source";
const BLOK = 100;
const JAAR_MS = 365 * 86_400_000;

/** Ontbreekt een functie (nog niet gemigreerd)? Postgres 42883, of de schema-cache van PostgREST (PGRST202). */
const functieOntbreekt = (e: { code?: string } | null) => e?.code === "42883" || e?.code === "PGRST202";

/** De paginaweergaven van een lijst daghashes, in blokken (de `in`-filter mag niet eindeloos lang). */
export async function viewsVanHashes(sb: Sb, hashes: Iterable<string>): Promise<BezoekView[]> {
  const lijst = [...new Set(hashes)].filter(Boolean);
  const uit: BezoekView[] = [];
  for (let i = 0; i < lijst.length; i += BLOK) {
    const { data } = await sb.from("page_views").select(KOLOMMEN).in("visitor_hash", lijst.slice(i, i + BLOK)).order("created_at", { ascending: true }).limit(5000);
    if (data) uit.push(...(data as unknown as BezoekView[]));
  }
  return uit;
}

/** Een gemeten sectie die in beeld was (0075), als weergave met pad plus anker: "/werkgevers#starten". */
export type SectieView = { path: string; visitor_hash: string; created_at: string };

const sectieRij = (r: { path: string; sectie: string; visitor_hash: string; created_at: string }): SectieView =>
  ({ path: sectiePad(r.path, r.sectie), visitor_hash: r.visitor_hash, created_at: r.created_at });

/** De gemeten secties (lib/secties.ts) van een lijst daghashes; zonder de tabel of het recht: niets. */
export async function sectiesVanHashes(sb: Sb, hashes: Iterable<string>): Promise<SectieView[]> {
  const lijst = [...new Set(hashes)].filter(Boolean);
  const uit: SectieView[] = [];
  for (let i = 0; i < lijst.length; i += BLOK) {
    const { data, error } = await sb.from("sectie_weergaven").select("path, sectie, visitor_hash, created_at").in("visitor_hash", lijst.slice(i, i + BLOK)).order("created_at", { ascending: true }).limit(5000);
    if (error) return uit;
    uit.push(...((data as Parameters<typeof sectieRij>[0][] | null) || []).map(sectieRij));
  }
  return uit;
}

/** Alle gemeten secties sinds een moment, voor de trechter over alle bezoekers; zonder de tabel of het recht: niets. */
export async function sectiesSinds(sb: Sb, sinds: string): Promise<SectieView[]> {
  const { data, error } = await sb.from("sectie_weergaven").select("path, sectie, visitor_hash, created_at").gte("created_at", sinds).order("created_at", { ascending: true }).limit(20000);
  if (error) return [];
  return ((data as Parameters<typeof sectieRij>[0][] | null) || []).map(sectieRij);
}

/** De aanvragen uit het Postvak IN op e-mailadres, via klant_berichten (0071); zonder de functie of het recht: niets. */
export async function berichtenVanEmails(sb: Sb, emails: Iterable<string>): Promise<Bericht[]> {
  const lijst = [...new Set([...emails].map((e) => (e || "").trim().toLowerCase()).filter((e) => e.includes("@")))];
  const uit: Bericht[] = [];
  for (let i = 0; i < lijst.length; i += 400) {
    const { data, error } = await sb.rpc("klant_berichten", { p_emails: lijst.slice(i, i + 400) });
    if (error) {
      if (functieOntbreekt(error)) return [];
      continue;
    }
    if (data) uit.push(...(data as Bericht[]));
  }
  return uit;
}

/** De bel- en mailklikken van dezelfde bezoekers (conversions, 0047). Vraagt het recht `bezoek`; zonder dat gewoon leeg. */
export async function klikkenVanHashes(sb: Sb, hashes: Iterable<string>): Promise<Klik[]> {
  const lijst = [...new Set(hashes)].filter(Boolean);
  const uit: Klik[] = [];
  for (let i = 0; i < lijst.length; i += BLOK) {
    const { data } = await sb.from("conversions").select("kind, path, created_at, visitor_hash").in("visitor_hash", lijst.slice(i, i + BLOK)).in("kind", ["bel", "mail"]).limit(2000);
    if (data) uit.push(...(data as Klik[]));
  }
  return uit;
}

/** Het domein van een website-veld: "https://www.jansen.nl/over" wordt "jansen.nl". */
export function domeinVan(website: string | null | undefined): string | null {
  if (!website) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
    return u.hostname.replace(/^www\./, "").toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * De weergaven vanaf het eigen bedrijfsnetwerk van deze klant (bedrijfsherkenning,
 * lib/companies.ts): op het domein van de website, of op een bedrijfsnaam met
 * dezelfde bedrijfssleutel als de kaart. Een jaar terug. Vraagt het recht `bezoek`.
 */
export async function netwerkViews(sb: Sb, klant: { bedrijf: string; sleutel: string | null; website?: string | null }): Promise<BezoekView[]> {
  const sinds = new Date(Date.now() - JAAR_MS).toISOString();
  const sleutel = klant.sleutel || bedrijfSleutel(klant.bedrijf);
  const domein = domeinVan(klant.website);
  // Het eerste woord van vier letters of meer uit de sleutel: "Jansen Bouw B.V." zoekt op "jansen".
  const kern = (sleutel || "").split(" ").find((w) => w.length >= 4) || null;
  const uit: BezoekView[] = [];
  if (domein) {
    const { data } = await sb.from("page_views").select(KOLOMMEN).eq("is_company", true).eq("company_domain", domein).gte("created_at", sinds).order("created_at", { ascending: true }).limit(5000);
    if (data) uit.push(...(data as unknown as BezoekView[]));
  }
  if (kern) {
    const { data } = await sb.from("page_views").select(KOLOMMEN).eq("is_company", true).ilike("company", `%${kern}%`).gte("created_at", sinds).order("created_at", { ascending: true }).limit(5000);
    if (data) uit.push(...((data as unknown as BezoekView[]).filter((v) => bedrijfSleutel(v.company || "") === sleutel || (domein && v.company_domain === domein))));
  }
  return uit;
}

export type KlantBezoekData = {
  /** Staat migratie 0071? Zonder de tabel toont de stamkaart hoe het werkt, zonder cijfers. */
  aan: boolean;
  bezoekers: Bezoeker[];
  berichten: Bericht[];
  /** Weergaven via de hashes (links en aanvragen). */
  views: BezoekView[];
  /** Weergaven via het bedrijfsnetwerk (alleen met het recht `bezoek`). */
  netwerk: BezoekView[];
  /** De gemeten secties (0075) van al die bezoeken: "Zo start je" op /werkgevers. Alleen voor de interesse. */
  secties: SectieView[];
  klikken: Klik[];
  gebeurtenissen: OfferteGebeurtenisKort[];
};

/** Alles wat het tabblad Bezoek van één stamkaart nodig heeft. */
export async function laadKlantBezoek(
  sb: Sb,
  klant: { id: string; bedrijf: string; sleutel: string | null; email?: string | null; website?: string | null },
  extra: { emails: (string | null | undefined)[]; offerteIds: string[]; metBezoek: boolean }
): Promise<KlantBezoekData> {
  const leeg: KlantBezoekData = { aan: true, bezoekers: [], berichten: [], views: [], netwerk: [], secties: [], klikken: [], gebeurtenissen: [] };
  const bRes = await sb.from("klant_bezoekers").select("*").eq("klant_id", klant.id).order("laatste_at", { ascending: false }).limit(1000);
  if (bRes.error && isMissingTable(bRes.error)) return { ...leeg, aan: false };
  const bezoekers = (bRes.data as Bezoeker[] | null) || [];
  const emails = [klant.email, ...extra.emails].filter((e): e is string => Boolean(e));
  const [berichten, netwerk, gebeurtenissen] = await Promise.all([
    berichtenVanEmails(sb, emails),
    extra.metBezoek ? netwerkViews(sb, klant).catch(() => [] as BezoekView[]) : Promise.resolve([] as BezoekView[]),
    extra.offerteIds.length
      ? sb.from("offerte_gebeurtenissen").select("offerte_id, soort, door, at").in("offerte_id", extra.offerteIds).order("at", { ascending: true }).limit(2000).then((r) => (r.data as OfferteGebeurtenisKort[] | null) || [])
      : Promise.resolve([] as OfferteGebeurtenisKort[]),
  ]);
  const hashes = new Set<string>([...bezoekers.map((b) => b.visitor_hash), ...berichten.map((b) => b.visitor_hash).filter((h): h is string => Boolean(h))]);
  const [views, klikken, secties] = await Promise.all([
    viewsVanHashes(sb, hashes),
    extra.metBezoek ? klikkenVanHashes(sb, hashes).catch(() => [] as Klik[]) : Promise.resolve([] as Klik[]),
    sectiesVanHashes(sb, [...hashes, ...netwerk.map((v) => v.visitor_hash)]).catch(() => [] as SectieView[]),
  ]);
  return { aan: true, bezoekers, berichten, views, netwerk, secties, klikken, gebeurtenissen };
}

/* ---------- over alle klanten (Bezoek → Klanten) ---------- */

export type KlantKort = { id: string; bedrijf: string; sleutel: string | null; status: string; email: string | null; eigenaar?: string | null; hoofd_id?: string | null };

export type KlantenBezoekData = {
  aan: boolean;
  perKlant: Map<string, { bezoekers: Bezoeker[]; berichten: Bericht[]; views: BezoekView[]; secties: SectieView[]; offertes: OfferteKort[] }>;
  gebeurtenissen: OfferteGebeurtenisKort[];
  klikken: Klik[];
};

/**
 * Hetzelfde voor alle klanten tegelijk: de koppelingen, de aanvragen op alle
 * e-mailadressen (van de kaart en van de offertes), de weergaven van al die
 * hashes en de offertes met hun tijdlijn. Het bedrijfsnetwerk blijft hier
 * buiten: dat is per klant een zoekvraag, en het overzicht gaat om wat klanten
 * zelf deden.
 */
export async function laadKlantenBezoek(sb: Sb, klanten: KlantKort[]): Promise<KlantenBezoekData> {
  const perKlant: KlantenBezoekData["perKlant"] = new Map(klanten.map((k) => [k.id, { bezoekers: [], berichten: [], views: [], secties: [], offertes: [] }]));
  const leeg = { perKlant, gebeurtenissen: [], klikken: [] };
  const bRes = await sb.from("klant_bezoekers").select("*").order("laatste_at", { ascending: false }).limit(5000);
  if (bRes.error && isMissingTable(bRes.error)) return { ...leeg, aan: false };
  for (const b of (bRes.data as Bezoeker[] | null) || []) perKlant.get(b.klant_id)?.bezoekers.push(b);

  const oRes = await sb.from("offertes").select("id, nummer, status, bedrijf, email, created_at, verstuurd_at, bekeken_at, keuze_at, getekend_at, afgewezen_at, aantal_bekeken").neq("status", "ingetrokken").order("created_at", { ascending: false }).limit(2000);
  const offertes = ((oRes.data as (OfferteKort & { bedrijf: string; email: string | null })[] | null) || []);
  const perSleutel = new Map<string, KlantKort>();
  for (const k of klanten) {
    const s = k.sleutel || bedrijfSleutel(k.bedrijf);
    if (s && !perSleutel.has(s)) perSleutel.set(s, k);
  }
  // Welk e-mailadres bij welke kaart hoort: van de kaart zelf en van de offertes van hetzelfde bedrijf.
  const klantVanEmail = new Map<string, string>();
  for (const k of klanten) if (k.email) klantVanEmail.set(k.email.toLowerCase(), k.id);
  for (const o of offertes) {
    const k = perSleutel.get(bedrijfSleutel(o.bedrijf));
    if (!k) continue;
    perKlant.get(k.id)?.offertes.push(o);
    if (o.email && !klantVanEmail.has(o.email.toLowerCase())) klantVanEmail.set(o.email.toLowerCase(), k.id);
  }
  // Eén aanroep voor alle adressen; de functie geeft het adres terug (klein geschreven) om het bericht bij de kaart te leggen.
  for (const b of await berichtenVanEmails(sb, klantVanEmail.keys())) {
    const id = b.email ? klantVanEmail.get(b.email) : null;
    if (id) perKlant.get(id)?.berichten.push(b);
  }

  const hashes = new Set<string>();
  const klantVanHash = new Map<string, string>();
  for (const [id, d] of perKlant) {
    for (const b of d.bezoekers) { hashes.add(b.visitor_hash); klantVanHash.set(b.visitor_hash, id); }
    for (const b of d.berichten) if (b.visitor_hash) { hashes.add(b.visitor_hash); klantVanHash.set(b.visitor_hash, id); }
  }
  const [views, klikken, gRes, secties] = await Promise.all([
    viewsVanHashes(sb, hashes),
    klikkenVanHashes(sb, hashes).catch(() => [] as Klik[]),
    offertes.length
      ? sb.from("offerte_gebeurtenissen").select("offerte_id, soort, door, at").in("offerte_id", offertes.map((o) => o.id)).order("at", { ascending: true }).limit(10000)
      : Promise.resolve({ data: [] as OfferteGebeurtenisKort[] }),
    sectiesVanHashes(sb, hashes).catch(() => [] as SectieView[]),
  ]);
  for (const v of views) {
    const id = klantVanHash.get(v.visitor_hash);
    if (id) perKlant.get(id)?.views.push(v);
  }
  for (const s of secties) {
    const id = klantVanHash.get(s.visitor_hash);
    if (id) perKlant.get(id)?.secties.push(s);
  }
  return { aan: true, perKlant, gebeurtenissen: (gRes.data as OfferteGebeurtenisKort[] | null) || [], klikken };
}
