import "server-only";
import type { supabaseServer } from "./supabase/server";
import { faseRegel, sorteerContacten, type Activiteit, type Bedrijf, type Contact, type Fase, type Lead, type LeadVolledig } from "./acquisitie";
import type { BeschermdRij } from "./beschermd";
import { alleRijen } from "./alleRijen";

/*
 * Wat de schermen van koude acquisitie (0068) uit de database halen. Altijd
 * met de client van de ingelogde collega: de policies (has_perm('bellijst'))
 * blijven gelden. Alleen de webhook schrijft met de service-role-sleutel
 * (sellbirdRepo.ts).
 */

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

type Een<T> = T | T[] | null;
const een = <T,>(x: Een<T>): T | null => (Array.isArray(x) ? x[0] ?? null : x);

// De lead is het bedrijf (0073): de contacten komen via het bedrijf mee, niet via lead.contact_id.
const LEAD_SELECT = "*, bedrijf:acquisitie_bedrijven(*, contacten:acquisitie_contacten(*))";

function alsVolledig(r: unknown): LeadVolledig {
  const x = r as Lead & { bedrijf: Een<Bedrijf & { contacten: Contact[] | null }> };
  const b = een(x.bedrijf);
  if (!b) return { ...x, bedrijf: null, contacten: [] };
  const { contacten, ...bedrijf } = b;
  return { ...x, bedrijf, contacten: sorteerContacten(contacten || []) };
}

/**
 * Alle leads met bedrijf en contact, nieuwste activiteit eerst. `fout` als de tabel er nog niet is.
 * In blokken op id (alleRijen): een lead die tijdens het laden actief wordt, verschuift dan niet
 * tussen twee blokken. De volgorde op activiteit komt daarna.
 */
export async function haalLeads(sb: Sb): Promise<{ leads: LeadVolledig[]; fout: { code?: string; message: string } | null }> {
  const { rijen, fout } = await alleRijen<unknown>((van, tot) => sb.from("acquisitie_leads").select(LEAD_SELECT).order("id").range(van, tot));
  const perId = new Map(rijen.map((r) => [(r as { id: string }).id, alsVolledig(r)]));
  const leads = [...perId.values()].sort((a, b) => (b.laatst_actief || "").localeCompare(a.laatst_actief || ""));
  return { leads, fout };
}

export type OfferteKort = { id: string; nummer: string | null; status: string };

export async function haalLead(sb: Sb, id: string): Promise<{ lead: LeadVolledig; activiteiten: Activiteit[]; offerte: OfferteKort | null } | null> {
  const { data } = await sb.from("acquisitie_leads").select(LEAD_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const lead = alsVolledig(data);
  const [{ data: acts }, offerte] = await Promise.all([
    sb.from("acquisitie_activiteiten").select("*").eq("lead_id", id).order("op", { ascending: false }).order("created_at", { ascending: false }).limit(500),
    lead.offerte_id ? sb.from("offertes").select("id, nummer, status").eq("id", lead.offerte_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return { lead, activiteiten: (acts as Activiteit[] | null) || [], offerte: (offerte.data as OfferteKort | null) ?? null };
}

export type FeedRegel = Activiteit & { bedrijf: string; contact: string | null; eigenaar_email: string | null };

/** De tijdlijn van alle leads sinds een moment, nieuwste eerst, met bedrijf en eigenaar erbij. */
export async function haalFeed(sb: Sb, sinds: string): Promise<FeedRegel[]> {
  const { data } = await sb
    .from("acquisitie_activiteiten")
    .select("*, contact:acquisitie_contacten(naam), lead:acquisitie_leads(eigenaar_email, bedrijf:acquisitie_bedrijven(naam))")
    .gte("op", sinds)
    .order("op", { ascending: false })
    .limit(1000);
  return ((data as unknown[] | null) || []).map((r) => {
    const x = r as Activiteit & { contact: Een<{ naam: string | null }>; lead: Een<{ eigenaar_email: string | null; bedrijf: Een<{ naam: string }> }> };
    const l = een(x.lead);
    return { ...x, lead: undefined, bedrijf: een(l?.bedrijf ?? null)?.naam ?? "Onbekend", contact: een(x.contact)?.naam ?? null, eigenaar_email: l?.eigenaar_email ?? null } as FeedRegel;
  });
}

/** Alle tijdlijnregels die de cijfers nodig hebben (vanaf een datum). */
export async function haalActiviteitenVoorCijfers(sb: Sb, sinds: string) {
  const { rijen } = await alleRijen<Pick<Activiteit, "lead_id" | "soort" | "inhoud" | "op">>((van, tot) =>
    sb.from("acquisitie_activiteiten").select("lead_id, soort, inhoud, op").gte("op", sinds).in("soort", ["antwoord", "afspraak", "offerte", "fasewijziging"]).order("id").range(van, tot)
  );
  return rijen;
}

export type Teamlid = { user_id: string; email: string };

/** Wie een lead kan krijgen: collega's met het salesrecht (functie in 0068). */
export async function haalTeam(sb: Sb): Promise<Teamlid[]> {
  const { data } = await sb.rpc("acquisitie_teamleden");
  return (data as Teamlid[] | null) || [];
}

/**
 * Een nieuwe offerte vanuit koude acquisitie: de lead krijgt hem, gaat naar
 * fase offerte (tenzij hij al klant is) en de tijdlijn zegt het. Mislukt dit,
 * dan staat de offerte er toch; de koppeling kan dan met de hand.
 */
export async function koppelAanAcquisitie(sb: Sb, leadId: string, offerteId: string, door: string) {
  const { data } = await sb.from("acquisitie_leads").select("id, fase").eq("id", leadId).maybeSingle();
  if (!data) return;
  const huidig = (data as { fase: Fase }).fase;
  const naar: Fase = huidig === "klant" ? "klant" : "offerte";
  const { error } = await sb.from("acquisitie_leads").update({ offerte_id: offerteId, fase: naar }).eq("id", leadId);
  if (error) {
    console.error("[acquisitie] offerte koppelen mislukt:", error.message);
    return;
  }
  const regels = [{ lead_id: leadId, soort: "offerte", inhoud: "Offerte aangemaakt in de offertemodule.", door }];
  if (naar !== huidig) regels.push({ lead_id: leadId, soort: "fasewijziging", inhoud: faseRegel(huidig, naar, "offerte gemaakt"), door });
  await sb.from("acquisitie_activiteiten").insert(regels);
}

/**
 * Wie nooit benaderd mag worden (0069). Null als de lijst niet te laden is: de
 * aanroeper stopt dan (uit voorzorg niets exporteren of importeren), nooit
 * doorgaan met een lege lijst.
 */
export async function haalBeschermdeRijen(sb: Sb): Promise<BeschermdRij[] | null> {
  // Alle kolommen in de volgorde: dan valt geen rij tussen twee blokken (alleRijen).
  const { rijen, fout } = await alleRijen<BeschermdRij>((van, tot) =>
    sb.rpc("acquisitie_beschermd").order("bron").order("sleutel").order("email").order("domein").range(van, tot)
  );
  if (fout) {
    console.error("[acquisitie] beschermde lijst laden mislukt:", fout.message);
    return null;
  }
  return rijen;
}
