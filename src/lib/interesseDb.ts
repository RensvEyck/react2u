import type { supabaseServer } from "./supabase/server";
import { berichtenVanEmails, viewsVanHashes } from "./klantBezoekDb";
import { interesse, type InteresseSignaal, type Weergave } from "./interesse";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/**
 * De interesse (lib/interesse.ts) per kaart of lead: de paginaweergaven van de
 * daghashes die aan het bedrijf hangen — de koppelingen via een persoonlijke
 * link (klant_bezoekers, 0071) en de aanvragen op de e-mailadressen
 * (klant_berichten) — plus wat de pagina zelf al weet, zoals de weergaven
 * vanaf het bedrijfsnetwerk (`extra`). Alleen wie minstens één sleutelpagina
 * bekeek staat in het antwoord. Zonder de migratie of het recht: alleen `extra`.
 */
export async function interessePerId(
  sb: Sb,
  items: { id: string; email: string | null | undefined }[],
  opties: { metKoppelingen?: boolean; extra?: Map<string, Weergave[]> } = {},
): Promise<Record<string, InteresseSignaal[]>> {
  const idVanHash = new Map<string, string>();
  if (opties.metKoppelingen) {
    const { data, error } = await sb.from("klant_bezoekers").select("klant_id, visitor_hash").limit(5000);
    if (!error) for (const b of (data as { klant_id: string; visitor_hash: string }[] | null) || []) idVanHash.set(b.visitor_hash, b.klant_id);
  }
  const idVanEmail = new Map<string, string>();
  for (const it of items) {
    const e = (it.email || "").trim().toLowerCase();
    if (e.includes("@") && !idVanEmail.has(e)) idVanEmail.set(e, it.id);
  }
  for (const b of await berichtenVanEmails(sb, idVanEmail.keys())) {
    const id = b.email ? idVanEmail.get(b.email) : null;
    if (id && b.visitor_hash && !idVanHash.has(b.visitor_hash)) idVanHash.set(b.visitor_hash, id);
  }
  const perId = new Map<string, Weergave[]>();
  for (const [id, ws] of opties.extra || []) perId.set(id, [...ws]);
  for (const v of await viewsVanHashes(sb, idVanHash.keys())) {
    const id = idVanHash.get(v.visitor_hash);
    if (!id) continue;
    let ws = perId.get(id);
    if (!ws) perId.set(id, (ws = []));
    ws.push({ path: v.path, created_at: v.created_at });
  }
  const uit: Record<string, InteresseSignaal[]> = {};
  for (const [id, ws] of perId) {
    const s = interesse(ws);
    if (s.length) uit[id] = s;
  }
  return uit;
}

/** Per bericht uit het Postvak IN (en voor de salesmail): wat de afzender die dag op de site bekeek, via de hash op het bericht. */
export async function interessePerBericht(sb: Sb, berichten: { id: string; visitor_hash?: string | null }[]): Promise<Record<string, InteresseSignaal[]>> {
  const metHash = berichten.filter((b) => b.visitor_hash);
  if (!metHash.length) return {};
  const perHash = new Map<string, Weergave[]>();
  for (const v of await viewsVanHashes(sb, metHash.map((b) => b.visitor_hash!))) {
    let ws = perHash.get(v.visitor_hash);
    if (!ws) perHash.set(v.visitor_hash, (ws = []));
    ws.push({ path: v.path, created_at: v.created_at });
  }
  const uit: Record<string, InteresseSignaal[]> = {};
  for (const b of metHash) {
    const s = interesse(perHash.get(b.visitor_hash!) || []);
    if (s.length) uit[b.id] = s;
  }
  return uit;
}

/**
 * Voor de trechter op Bezoek → Klanten: de daghashes van verstuurde
 * formulieren sinds een datum — de berichten in het Postvak IN en de
 * conversies van het soort formulier (niet de klikken op bellen of mailen).
 * Wat het recht niet toestaat, valt stil weg.
 */
export async function aanvraagHashes(sb: Sb, sinds: string): Promise<Set<string>> {
  const [m, c] = await Promise.all([
    sb.from("contact_messages").select("visitor_hash").not("visitor_hash", "is", null).gte("created_at", sinds).limit(5000),
    sb.from("conversions").select("visitor_hash").not("visitor_hash", "is", null).not("kind", "in", "(bel,mail)").gte("created_at", sinds).limit(5000),
  ]);
  const uit = new Set<string>();
  for (const r of ((m.data as { visitor_hash: string | null }[] | null) || [])) if (r.visitor_hash) uit.add(r.visitor_hash);
  for (const r of ((c.data as { visitor_hash: string | null }[] | null) || [])) if (r.visitor_hash) uit.add(r.visitor_hash);
  return uit;
}
