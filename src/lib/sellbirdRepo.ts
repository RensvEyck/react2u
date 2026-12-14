import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Contact, Lead } from "./acquisitie";
import type { BeschermdRij } from "./beschermd";
import type { BedrijfKort, Repo } from "./sellbirdVerwerken";

const BEDRIJF_KORT = "id, website, plaats, branche, segment";

/**
 * De Repo uit sellbirdVerwerken.ts op Supabase, voor de webhook. Krijgt de
 * client met de service-role-sleutel: er is geen ingelogde collega, en de
 * handtekening is dan al gecontroleerd (zie src/lib/supabase/admin.ts).
 */
export function supabaseRepo(sb: SupabaseClient): Repo {
  const fout = (wat: string, e: { message: string } | null) => {
    if (e) throw new Error(`${wat}: ${e.message}`);
  };
  return {
    async claim({ id, type, payload }) {
      const { error } = await sb.from("sellbird_events").insert({ id, type, payload });
      if (!error) return "nieuw";
      if (error.code !== "23505") fout("event vastleggen", error);
      const { data, error: e2 } = await sb.from("sellbird_events").select("verwerkt_at").eq("id", id).maybeSingle();
      fout("event lezen", e2);
      return (data as { verwerkt_at: string | null } | null)?.verwerkt_at ? "dubbel" : "nieuw";
    },
    async markeer(id, f) {
      const { error } = await sb.from("sellbird_events").update(f ? { fout: f } : { verwerkt_at: new Date().toISOString(), fout: null }).eq("id", id);
      fout("event markeren", error);
    },
    async geblokkeerd(hash) {
      const { data, error } = await sb.from("acquisitie_blokkades").select("email_hash").eq("email_hash", hash).maybeSingle();
      fout("blokkade lezen", error);
      return Boolean(data);
    },
    async zoekContact(sellbirdId, email) {
      const { data, error } = await sb.from("acquisitie_contacten").select("*").eq("sellbird_id", sellbirdId).maybeSingle();
      fout("contact zoeken", error);
      if (data) return data as Contact;
      if (!email) return null;
      const { data: d2, error: e2 } = await sb.from("acquisitie_contacten").select("*").ilike("email", email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
      fout("contact zoeken op e-mail", e2);
      return (d2 as Contact | null) ?? null;
    },
    async zoekBedrijf(sleutel) {
      const { data, error } = await sb.from("acquisitie_bedrijven").select(BEDRIJF_KORT).eq("sleutel", sleutel).order("created_at").limit(1).maybeSingle();
      fout("bedrijf zoeken", error);
      return (data as BedrijfKort | null) ?? null;
    },
    async haalBedrijf(id) {
      const { data, error } = await sb.from("acquisitie_bedrijven").select(BEDRIJF_KORT).eq("id", id).maybeSingle();
      fout("bedrijf lezen", error);
      return (data as BedrijfKort | null) ?? null;
    },
    async maakBedrijf(b) {
      const { data, error } = await sb.from("acquisitie_bedrijven").insert(b).select("id").single();
      fout("bedrijf maken", error);
      return data as { id: string };
    },
    async werkBedrijfBij(id, patch) {
      const { error } = await sb.from("acquisitie_bedrijven").update(patch).eq("id", id);
      fout("bedrijf bijwerken", error);
    },
    async maakContact(c) {
      const { data, error } = await sb.from("acquisitie_contacten").insert(c).select("*").single();
      fout("contact maken", error);
      return data as Contact;
    },
    async werkContactBij(id, patch) {
      const { error } = await sb.from("acquisitie_contacten").update(patch).eq("id", id);
      fout("contact bijwerken", error);
    },
    async zoekLead(bedrijfId) {
      const { data, error } = await sb.from("acquisitie_leads").select("*").eq("bedrijf_id", bedrijfId).order("created_at").limit(1).maybeSingle();
      fout("lead zoeken", error);
      return (data as Lead | null) ?? null;
    },
    async andereContacten(bedrijfId, contactId) {
      const { count, error } = await sb
        .from("acquisitie_contacten")
        .select("id", { count: "exact", head: true })
        .eq("bedrijf_id", bedrijfId)
        .neq("id", contactId)
        .eq("opt_out", false)
        .is("gewist_at", null);
      fout("contacten tellen", error);
      return count ?? 0;
    },
    async maakLead(l) {
      const { data, error } = await sb.from("acquisitie_leads").insert(l).select("*").single();
      fout("lead maken", error);
      return data as Lead;
    },
    async werkLeadBij(id, patch) {
      const { error } = await sb.from("acquisitie_leads").update(patch).eq("id", id);
      fout("lead bijwerken", error);
    },
    async voegActiviteitToe(a) {
      const { error } = await sb.from("acquisitie_activiteiten").insert({ ...a, bron: "sellbird", door: "Acquisitieprogramma" });
      if (error && error.code !== "23505") fout("activiteit toevoegen", error);
    },
    async beschermdeLijst() {
      // Eén keer per event: de lijst is een paar duizend regels en events zijn zeldzaam.
      const { data, error } = await sb.rpc("acquisitie_beschermd");
      fout("beschermde lijst lezen", error);
      return (data as BeschermdRij[] | null) || [];
    },
    async zagBeschermd(r) {
      const { error } = await sb.from("acquisitie_beschermd_gezien").insert(r);
      if (!error) return true;
      if (error.code !== "23505") fout("beschermd contact vastleggen", error);
      const { data, error: e2 } = await sb.from("acquisitie_beschermd_gezien").select("aantal").eq("email", r.email).maybeSingle();
      fout("beschermd contact lezen", e2);
      const { error: e3 } = await sb
        .from("acquisitie_beschermd_gezien")
        .update({ aantal: ((data as { aantal: number } | null)?.aantal ?? 1) + 1, laatste_at: new Date().toISOString(), event_type: r.event_type })
        .eq("email", r.email);
      fout("beschermd contact bijwerken", e3);
      return false;
    },
  };
}
