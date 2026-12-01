"use server";
import { revalidatePath } from "next/cache";
import { requirePerm } from "@/lib/admin";
import { BEL_UITKOMSTEN, belVelden, herkomstVoorLead, leadNaam, type BelInvoer } from "@/lib/belrij";
import { bedrijfSleutel, isDatum, vandaagNL, type Klant } from "@/lib/klanten";
import type { Lead } from "@/lib/types";
import { maakKlant, voegGesprekToe } from "./klantenActions";

/*
 * De bellijst in de werkrij (lib/belrij.ts): wat er met een lead gebeurt na
 * een telefoontje. Net als de klantenbord-acties geven deze een resultaat
 * terug in plaats van een redirect: de rij werkt zichzelf bij.
 */

export type LeadResultaat = { ok: true; lead: Lead; klant?: Klant } | { ok: false; fout: string };

type Sb = Awaited<ReturnType<typeof requirePerm>>["sb"];

/** "cindy.faro@react2u.nl" → "Cindy": wie de regel in de notities schreef. */
function voornaam(email: string): string {
  const deel = email.split("@")[0].split(/[._-]/)[0] || email;
  return deel.charAt(0).toUpperCase() + deel.slice(1);
}

async function laad(sb: Sb, id: string): Promise<Lead | null> {
  const { data } = await sb.from("leads").select("*").eq("id", id).maybeSingle();
  return (data as Lead | null) ?? null;
}

// Niet de werkrij zelf: die werkt zichzelf bij en rekent door op de stand van het begin.
const ververs = () => {
  revalidatePath("/admin/bellijst");
  revalidatePath("/admin/klantenbord");
};

/**
 * Gesproken (met of zonder terugbeldatum), niet bereikt, morgen of geen
 * interesse. De regels staan in `belVelden`; hier alleen de controle en het
 * opslaan.
 */
export async function belUitkomst(id: string, invoer: BelInvoer): Promise<LeadResultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  if (!BEL_UITKOMSTEN.includes(invoer.uitkomst) || invoer.uitkomst === "bord") return { ok: false, fout: "Onbekende uitkomst." };
  const tekst = String(invoer.tekst ?? "").trim().slice(0, 2000);
  const op = String(invoer.terugbellenOp ?? "").trim();
  if (op && !isDatum(op)) return { ok: false, fout: "De datum klopt niet." };
  if (invoer.uitkomst === "gesproken" && !tekst && !op) return { ok: false, fout: "Schrijf kort op wat er besproken is, of kies een dag om terug te bellen." };
  const oud = await laad(sb, id);
  if (!oud) return { ok: false, fout: "Deze lead staat niet meer op de bellijst." };
  const nu = new Date();
  const velden = belVelden(oud, { uitkomst: invoer.uitkomst, tekst, terugbellenOp: op || null }, vandaagNL(nu), nu, voornaam(admin.email));
  const { data, error } = await sb.from("leads").update(velden).eq("id", id).select("*").single();
  if (error || !data) return { ok: false, fout: "Opslaan mislukt." };
  ververs();
  return { ok: true, lead: data as Lead };
}

/**
 * Van de bellijst naar het bord: een kaart in *In gesprek* met de gegevens
 * van de lead, de bron van het belbureau als herkomst, de lead eraan
 * gekoppeld (`klanten.lead_id`) en het gesprek als eerste regel in de
 * tijdlijn. Staat het bedrijf al op het bord, dan komt het gesprek op die
 * kaart. De lead gaat van de lijst af (gebeld, zonder datum).
 */
export async function leadNaarBord(id: string, invoer: { tekst?: string | null; terugbellenOp?: string | null }): Promise<LeadResultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  const tekst = String(invoer.tekst ?? "").trim().slice(0, 5000);
  const op = String(invoer.terugbellenOp ?? "").trim();
  if (op && !isDatum(op)) return { ok: false, fout: "De datum klopt niet." };
  const lead = await laad(sb, id);
  if (!lead) return { ok: false, fout: "Deze lead staat niet meer op de bellijst." };
  const bedrijf = leadNaam(lead).trim();
  if (!bedrijfSleutel(bedrijf)) return { ok: false, fout: "Deze lead heeft geen naam om een kaart van te maken." };
  const door = voornaam(admin.email);

  let klant: Klant | null = null;
  const { data: bestaand } = await sb.from("klanten").select("*").eq("sleutel", bedrijfSleutel(bedrijf)).maybeSingle();
  if (bestaand) {
    klant = bestaand as Klant;
    if (!klant.lead_id) await sb.from("klanten").update({ lead_id: lead.id }).eq("id", klant.id);
  } else {
    const { herkomst, toelichting } = herkomstVoorLead(lead.source);
    const r = await maakKlant({
      bedrijf,
      status: "gesprek",
      contactpersoon: lead.company ? lead.name : null,
      telefoon: lead.phone,
      email: lead.email,
      eigenaar: door,
      bron: "bellijst",
      herkomst,
      herkomst_toelichting: toelichting,
      notitie: lead.notes,
      lead_id: lead.id,
      volgende_actie: op ? "Terugbellen" : null,
      volgende_actie_op: op || null,
    });
    if (!r.ok) return r;
    klant = r.klant;
  }
  if (tekst) {
    const g = await voegGesprekToe(klant.id, { soort: "gesprek", tekst, ...(bestaand && op ? { volgende_actie: "Terugbellen", volgende_actie_op: op } : {}) });
    if (g.ok) klant = g.klant;
  }

  const nu = new Date();
  const velden = belVelden(lead, { uitkomst: "bord", tekst }, vandaagNL(nu), nu, door);
  const { data } = await sb.from("leads").update(velden).eq("id", id).select("*").single();
  ververs();
  return { ok: true, lead: (data as Lead | null) ?? lead, klant };
}
