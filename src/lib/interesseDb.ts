import type { supabaseServer } from "./supabase/server";
import { berichtenVanEmails, sectiesVanHashes, viewsVanHashes } from "./klantBezoekDb";
import { interesse, type InteresseSignaal, type Weergave } from "./interesse";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** Eén weergave per bezoek, pagina en moment: hetzelfde bezoek kan via een link én via het bedrijfsnetwerk binnenkomen. */
const sleutelVanWeergave = (w: Weergave) => `${w.visitor_hash || ""}|${w.path}|${w.created_at}`;

function voegToe(perId: Map<string, Weergave[]>, gezien: Map<string, Set<string>>, id: string, w: Weergave) {
  let set = gezien.get(id);
  if (!set) gezien.set(id, (set = new Set()));
  const k = sleutelVanWeergave(w);
  if (set.has(k)) return;
  set.add(k);
  let ws = perId.get(id);
  if (!ws) perId.set(id, (ws = []));
  ws.push(w);
}

/**
 * De interesse (lib/interesse.ts) per kaart of lead: de paginaweergaven van de
 * daghashes die aan het bedrijf hangen — de koppelingen via een persoonlijke
 * link (klant_bezoekers, 0071) en de aanvragen op de e-mailadressen
 * (klant_berichten) — plus wat de pagina zelf al weet, zoals de weergaven
 * vanaf het bedrijfsnetwerk (`extra`). Bij al die bezoeken komen de gemeten
 * secties (0075): het blok "Zo start je" telt zo als overstappen. Alleen wie
 * minstens één sleutelpagina bekeek staat in het antwoord. Zonder de migratie
 * of het recht: alleen `extra`.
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
  const gezien = new Map<string, Set<string>>();
  // De secties horen bij elk bezoek dat meetelt: via een koppeling of via het bedrijfsnetwerk.
  const sectieIdVanHash = new Map(idVanHash);
  for (const [id, ws] of opties.extra || []) {
    for (const w of ws) {
      voegToe(perId, gezien, id, w);
      if (w.visitor_hash && !sectieIdVanHash.has(w.visitor_hash)) sectieIdVanHash.set(w.visitor_hash, id);
    }
  }
  const [views, secties] = await Promise.all([
    viewsVanHashes(sb, idVanHash.keys()),
    sectiesVanHashes(sb, sectieIdVanHash.keys()).catch(() => []),
  ]);
  for (const v of views) {
    const id = idVanHash.get(v.visitor_hash);
    if (id) voegToe(perId, gezien, id, { path: v.path, created_at: v.created_at, visitor_hash: v.visitor_hash });
  }
  for (const v of secties) {
    const id = sectieIdVanHash.get(v.visitor_hash);
    if (id) voegToe(perId, gezien, id, v);
  }
  const uit: Record<string, InteresseSignaal[]> = {};
  for (const [id, ws] of perId) {
    const s = interesse(ws);
    if (s.length) uit[id] = s;
  }
  return uit;
}

/** Per bericht uit het Postvak IN (en voor de salesmail): wat de afzender die dag op de site bekeek, via de hash op het bericht, met de gemeten secties erbij. */
export async function interessePerBericht(sb: Sb, berichten: { id: string; visitor_hash?: string | null }[]): Promise<Record<string, InteresseSignaal[]>> {
  const metHash = berichten.filter((b) => b.visitor_hash);
  if (!metHash.length) return {};
  const hashes = metHash.map((b) => b.visitor_hash!);
  const [views, secties] = await Promise.all([viewsVanHashes(sb, hashes), sectiesVanHashes(sb, hashes).catch(() => [])]);
  const perHash = new Map<string, Weergave[]>();
  for (const v of [...views, ...secties]) {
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
