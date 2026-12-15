"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/admin";
import {
  bedrijfSleutel, faseRegel, isFase, isSegment, leesLijst, segmentVoor, sellbirdCsv, type ExportRij, type Fase,
} from "@/lib/acquisitie";
import { haalBeschermdeRijen, haalTeam } from "@/lib/acquisitieDb";
import { alleRijen } from "@/lib/alleRijen";
import { beschermdDoor, maakBescherming, nooitBenaderenLijst, trefferTekst } from "@/lib/beschermd";

const GEEN_LIJST = "De lijst met bestaande relaties (klantenbord, offertes, contracten) kon niet worden geladen. Uit voorzorg is er niets gedaan; probeer het opnieuw.";

/*
 * Koude acquisitie (0068): wat het team in het beheer doet. Lezen en bewerken
 * achter het salesrecht `bellijst`; verwijderen en wissen achter
 * `persoonsgegevens_wissen`. De policies in 0068 eisen hetzelfde, dit is de
 * nette foutmelding ervoor.
 *
 * Zoals op het klantenbord geven de acties op het bord en de leadpagina een
 * resultaat terug in plaats van te herladen: slepen moet direct voelen.
 */

export type Resultaat = { ok: true } | { ok: false; fout: string };

type Sb = Awaited<ReturnType<typeof requirePerm>>["sb"];

const UUID = /^[0-9a-f-]{36}$/;
const tekst = (v: unknown, max = 200) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || null;
};

async function regel(sb: Sb, leadId: string, soort: string, inhoud: string, door: string, contactId: string | null = null) {
  const { error } = await sb.from("acquisitie_activiteiten").insert({ lead_id: leadId, contact_id: contactId, soort, inhoud, door, bron: "admin" });
  if (error) console.error("[acquisitie] regel toevoegen mislukt:", error.message);
}

function ververs(id?: string) {
  revalidatePath("/admin/acquisitie");
  revalidatePath("/admin/acquisitie/activiteit");
  if (id) revalidatePath(`/admin/acquisitie/${id}`);
}

/** Een lead naar een andere fase (slepen op het bord of de knop op de leadpagina). Komt als fasewijziging in de tijdlijn. */
export async function zetFase(leadId: string, fase: string): Promise<Resultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  if (!UUID.test(leadId) || !isFase(fase)) return { ok: false, fout: "Onbekende lead of fase." };
  const { data } = await sb.from("acquisitie_leads").select("fase").eq("id", leadId).maybeSingle();
  if (!data) return { ok: false, fout: "Deze lead bestaat niet meer." };
  const van = (data as { fase: Fase }).fase;
  if (van === fase) return { ok: true };
  const { error } = await sb.from("acquisitie_leads").update({ fase }).eq("id", leadId);
  if (error) return { ok: false, fout: "Opslaan lukte niet. Probeer het opnieuw." };
  await regel(sb, leadId, "fasewijziging", faseRegel(van, fase), admin.email);
  ververs(leadId);
  return { ok: true };
}

/** Eigenaar zetten of weghalen. Alleen een collega met het salesrecht. */
export async function zetEigenaar(leadId: string, userId: string | null): Promise<Resultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  if (!UUID.test(leadId) || (userId !== null && !UUID.test(userId))) return { ok: false, fout: "Onbekende lead of collega." };
  let email: string | null = null;
  if (userId) {
    const lid = (await haalTeam(sb)).find((t) => t.user_id === userId);
    if (!lid) return { ok: false, fout: "Deze collega heeft geen salesrecht." };
    email = lid.email;
  }
  const { error } = await sb.from("acquisitie_leads").update({ eigenaar: userId, eigenaar_email: email }).eq("id", leadId);
  if (error) return { ok: false, fout: "Opslaan lukte niet. Probeer het opnieuw." };
  await regel(sb, leadId, "toegewezen", email ? (email === admin.email ? `${email} pakte deze lead op.` : `Toegewezen aan ${email}.`) : "Eigenaar weggehaald.", admin.email);
  ververs(leadId);
  return { ok: true };
}

/** Volgende opvolging en campagne. */
export async function bewaarLead(leadId: string, invoer: { volgende_opvolging?: string | null; campagne?: string | null }): Promise<Resultaat> {
  const { sb } = await requirePerm("bellijst");
  if (!UUID.test(leadId)) return { ok: false, fout: "Onbekende lead." };
  const patch: Record<string, string | null> = {};
  if ("volgende_opvolging" in invoer) {
    const d = invoer.volgende_opvolging || null;
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, fout: "Geen geldige datum." };
    patch.volgende_opvolging = d;
  }
  if ("campagne" in invoer) patch.campagne = tekst(invoer.campagne);
  const { error } = await sb.from("acquisitie_leads").update(patch).eq("id", leadId);
  if (error) return { ok: false, fout: "Opslaan lukte niet. Probeer het opnieuw." };
  ververs(leadId);
  return { ok: true };
}

/** Een notitie in de tijdlijn (formulier op de leadpagina). */
export async function voegNotitieToe(leadId: string, fd: FormData): Promise<Resultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  const t = tekst(fd.get("notitie"), 5000);
  if (!UUID.test(leadId)) return { ok: false, fout: "Onbekende lead." };
  if (!t) return { ok: false, fout: "Schrijf eerst een notitie." };
  const soort = fd.get("soort") === "mail_verstuurd" ? "mail_verstuurd" : "notitie";
  const { error } = await sb.from("acquisitie_activiteiten").insert({ lead_id: leadId, soort, inhoud: t, door: admin.email, bron: "admin" });
  if (error) return { ok: false, fout: "Opslaan lukte niet. Probeer het opnieuw." };
  ververs(leadId);
  return { ok: true };
}

/** Bedrijfsgegevens: wat Sellbird niet stuurt, vult het team aan. */
export async function bewaarBedrijf(bedrijfId: string, leadId: string | null, fd: FormData): Promise<Resultaat> {
  const { sb } = await requirePerm("bellijst");
  if (!UUID.test(bedrijfId)) return { ok: false, fout: "Onbekend bedrijf." };
  const naam = tekst(fd.get("naam"));
  if (!naam) return { ok: false, fout: "Een bedrijf heeft een naam nodig." };
  const kvk = (tekst(fd.get("kvk"), 20) || "").replace(/\D/g, "") || null;
  if (kvk && kvk.length !== 8) return { ok: false, fout: "Een KvK-nummer heeft 8 cijfers." };
  const segment = fd.get("segment");
  const { error } = await sb.from("acquisitie_bedrijven").update({
    naam, sleutel: bedrijfSleutel(naam), kvk, website: tekst(fd.get("website")), plaats: tekst(fd.get("plaats"), 120),
    branche: tekst(fd.get("branche"), 120), notitie: tekst(fd.get("notitie"), 5000),
    ...(isSegment(segment) ? { segment } : {}),
  }).eq("id", bedrijfId);
  if (error) return { ok: false, fout: "Opslaan lukte niet. Probeer het opnieuw." };
  ververs(leadId ?? undefined);
  revalidatePath("/admin/acquisitie/lijsten");
  return { ok: true };
}

/** Contactgegevens en opt-out. Een gewist contact blijft leeg. */
export async function bewaarContact(contactId: string, leadId: string, fd: FormData): Promise<Resultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  if (!UUID.test(contactId) || !UUID.test(leadId)) return { ok: false, fout: "Onbekend contact." };
  const { data } = await sb.from("acquisitie_contacten").select("gewist_at, opt_out").eq("id", contactId).maybeSingle();
  if (!data) return { ok: false, fout: "Dit contact bestaat niet meer." };
  const oud = data as { gewist_at: string | null; opt_out: boolean };
  if (oud.gewist_at) return { ok: false, fout: "De gegevens van dit contact zijn gewist en blijven leeg." };
  const email = tekst(fd.get("email"), 254)?.toLowerCase() ?? null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, fout: "Het e-mailadres klopt niet." };
  const optOut = fd.get("opt_out") === "on";
  const { error } = await sb.from("acquisitie_contacten").update({
    naam: tekst(fd.get("naam")), functie: tekst(fd.get("functie")), email, telefoon: tekst(fd.get("telefoon"), 40),
    linkedin_url: tekst(fd.get("linkedin_url"), 300), email_geverifieerd: fd.get("email_geverifieerd") === "on",
    opt_out: optOut, ...(optOut && !oud.opt_out ? { opt_out_at: new Date().toISOString() } : {}), ...(!optOut ? { opt_out_at: null } : {}),
  }).eq("id", contactId);
  if (error) return { ok: false, fout: error.code === "23505" ? "Dit e-mailadres staat al bij een ander contact." : "Opslaan lukte niet. Probeer het opnieuw." };
  if (optOut !== oud.opt_out) await regel(sb, leadId, "afmelding", optOut ? "Afgemeld (met de hand gezet). Komt niet meer in een export." : "Afmelding weggehaald.", admin.email, contactId);
  ververs(leadId);
  return { ok: true };
}

/**
 * Een contactpersoon erbij op een bestaande kaart (0073: de lead is het
 * bedrijf). Het team kent vaak zelf de tweede persoon: de HR-manager naast de
 * directeur. Komt met naam in de tijdlijn, en in de volgende export naar Sellbird.
 */
export async function voegContactToe(bedrijfId: string, leadId: string, fd: FormData): Promise<Resultaat> {
  const { sb, admin } = await requirePerm("bellijst");
  if (!UUID.test(bedrijfId) || !UUID.test(leadId)) return { ok: false, fout: "Onbekend bedrijf." };
  const naam = tekst(fd.get("naam"));
  const email = tekst(fd.get("email"), 254)?.toLowerCase() ?? null;
  if (!naam && !email) return { ok: false, fout: "Vul een naam of een e-mailadres in." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, fout: "Het e-mailadres klopt niet." };
  const { data, error } = await sb
    .from("acquisitie_contacten")
    .insert({ bedrijf_id: bedrijfId, naam, functie: tekst(fd.get("functie")), email, telefoon: tekst(fd.get("telefoon"), 40), linkedin_url: tekst(fd.get("linkedin_url"), 300) })
    .select("id")
    .single();
  if (error || !data) return { ok: false, fout: error?.code === "23505" ? "Dit e-mailadres staat al bij een ander contact." : "Opslaan lukte niet. Probeer het opnieuw." };
  await regel(sb, leadId, "aangemaakt", `Contactpersoon toegevoegd: ${naam ?? email}.`, admin.email, (data as { id: string }).id);
  ververs(leadId);
  return { ok: true };
}

/* ---------- alleen met persoonsgegevens_wissen ---------- */

/** Persoonsgegevens van een contact wissen op verzoek. Zie acquisitie_contact_wissen in 0068 voor wat er precies gebeurt. */
export async function wisContact(contactId: string, leadId: string): Promise<void> {
  const { sb, admin } = await requirePerm("persoonsgegevens_wissen");
  if (!UUID.test(contactId)) redirect(`/admin/acquisitie/${leadId}?fout=onbekend`);
  const { error } = await sb.rpc("acquisitie_contact_wissen", { p_contact: contactId, p_door: admin.email });
  if (error) {
    console.error("[acquisitie] wissen mislukt:", error.message);
    redirect(`/admin/acquisitie/${leadId}?fout=wissen`);
  }
  ververs(leadId);
  redirect(`/admin/acquisitie/${leadId}?opgeslagen=acquisitie-gewist`);
}

/** Een lead verwijderen, met zijn tijdlijn. Het bedrijf en zijn contacten blijven (voor lijsten); wis een contact apart. */
export async function verwijderLead(leadId: string): Promise<void> {
  const { sb } = await requirePerm("persoonsgegevens_wissen");
  if (!UUID.test(leadId)) redirect("/admin/acquisitie");
  const { error } = await sb.from("acquisitie_leads").delete().eq("id", leadId);
  if (error) redirect(`/admin/acquisitie/${leadId}?fout=verwijderen`);
  ververs();
  redirect("/admin/acquisitie?opgeslagen=acquisitie-verwijderd");
}

/* ---------- lijsten ---------- */

export type ImportResultaat = { ok: true; bedrijven: number; contacten: number; bestaand: number; beschermd: number; problemen: string[] } | { ok: false; fout: string; problemen?: string[] };

/**
 * Een lijst bedrijven (CSV) in koude acquisitie zetten, met bron "import".
 * Dezelfde bedrijfsnaam wordt herkend; een bekend e-mailadres slaat over. Er
 * komen nog geen leads: die maakt Sellbird zodra de lijst daar geïmporteerd
 * is (lead.created vindt het contact terug op e-mailadres).
 */
export async function importeerLijst(tekstInvoer: string, brancheStandaard: string | null): Promise<ImportResultaat> {
  const { sb } = await requirePerm("bellijst");
  if (tekstInvoer.length > 3_000_000) return { ok: false, fout: "Het bestand is te groot (max. 3 MB)." };
  const { rijen, problemen } = leesLijst(tekstInvoer);
  if (!rijen.length) return { ok: false, fout: problemen[0] || "Geen rijen gevonden.", problemen };
  const branche = tekst(brancheStandaard, 120);
  const rijenBeschermd = await haalBeschermdeRijen(sb);
  if (!rijenBeschermd) return { ok: false, fout: GEEN_LIJST };
  const bescherming = maakBescherming(rijenBeschermd);

  // Alles wat er al staat, in blokken (lib/alleRijen.ts): met één verzoek kwamen er maar 1000 terug,
  // en werd elk bedrijf daarboven als nieuw gezien.
  const [bedrijvenRes, contactenRes] = await Promise.all([
    alleRijen<{ id: string; sleutel: string }>((van, tot) => sb.from("acquisitie_bedrijven").select("id, sleutel").order("id").range(van, tot), { max: 200_000 }),
    alleRijen<{ email: string }>((van, tot) => sb.from("acquisitie_contacten").select("email").not("email", "is", null).order("id").range(van, tot), { max: 200_000 }),
  ]);
  if (bedrijvenRes.fout || contactenRes.fout) return { ok: false, fout: "De bestaande bedrijven konden niet worden geladen. Er is niets geïmporteerd; probeer het opnieuw." };
  const perSleutel = new Map(bedrijvenRes.rijen.map((b) => [b.sleutel, b.id]));
  const bekend = new Set(contactenRes.rijen.map((c) => c.email.toLowerCase()));

  let bedrijven = 0, contacten = 0, bestaand = 0, beschermd = 0;
  const beschermdeNamen: string[] = [];
  for (const r of rijen) {
    // Bestaande klanten, leads en alles van het klantenbord komen er nooit in (0069).
    const t = beschermdDoor(bescherming, { email: r.email, bedrijf: r.bedrijf, website: r.website });
    if (t) {
      beschermd++;
      if (beschermdeNamen.length < 10) beschermdeNamen.push(`${r.bedrijf}: ${trefferTekst(t)}, overgeslagen.`);
      continue;
    }
    const sleutel = bedrijfSleutel(r.bedrijf);
    let bedrijfId = perSleutel.get(sleutel);
    if (!bedrijfId) {
      const { data, error } = await sb.from("acquisitie_bedrijven").insert({
        naam: r.bedrijf, sleutel, website: r.website, kvk: r.kvk, plaats: r.plaats, branche: r.branche || branche, bron: "import",
        segment: segmentVoor(r.branche || branche, r.bedrijf),
      }).select("id").single();
      if (error || !data) { problemen.push(`${r.bedrijf}: opslaan lukte niet.`); continue; }
      bedrijfId = (data as { id: string }).id;
      perSleutel.set(sleutel, bedrijfId);
      bedrijven++;
    } else bestaand++;
    if (r.email && !bekend.has(r.email)) {
      const { error } = await sb.from("acquisitie_contacten").insert({ bedrijf_id: bedrijfId, naam: r.naam, functie: r.functie, email: r.email, telefoon: r.telefoon });
      if (!error) { contacten++; bekend.add(r.email); }
    }
  }
  revalidatePath("/admin/acquisitie/lijsten");
  return { ok: true, bedrijven, contacten, bestaand, beschermd, problemen: [...beschermdeNamen, ...problemen].slice(0, 20) };
}

/** Eén bedrijf met de hand toevoegen, met eventueel een contactpersoon. */
export async function maakBedrijf(fd: FormData): Promise<Resultaat> {
  const { sb } = await requirePerm("bellijst");
  const naam = tekst(fd.get("naam"));
  if (!naam) return { ok: false, fout: "Vul de naam van het bedrijf in." };
  const email = tekst(fd.get("email"), 254)?.toLowerCase() ?? null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, fout: "Het e-mailadres klopt niet." };
  const rijenBeschermd = await haalBeschermdeRijen(sb);
  if (!rijenBeschermd) return { ok: false, fout: GEEN_LIJST };
  const t = beschermdDoor(maakBescherming(rijenBeschermd), { email, bedrijf: naam, website: tekst(fd.get("website")) });
  if (t) return { ok: false, fout: `Niet toegevoegd: dit bedrijf ${trefferTekst(t)}. Bestaande relaties benadert koude acquisitie nooit.` };
  const branche = tekst(fd.get("branche"), 120);
  const gekozen = fd.get("segment");
  const { data, error } = await sb.from("acquisitie_bedrijven").insert({
    naam, sleutel: bedrijfSleutel(naam), plaats: tekst(fd.get("plaats"), 120), branche, website: tekst(fd.get("website")), bron: "handmatig",
    segment: isSegment(gekozen) ? gekozen : segmentVoor(branche, naam),
  }).select("id").single();
  if (error || !data) return { ok: false, fout: "Opslaan lukte niet. Probeer het opnieuw." };
  if (email) {
    const { error: e2 } = await sb.from("acquisitie_contacten").insert({ bedrijf_id: (data as { id: string }).id, naam: tekst(fd.get("contact")), functie: tekst(fd.get("functie")), email });
    if (e2) return { ok: false, fout: e2.code === "23505" ? "Bedrijf toegevoegd, maar dit e-mailadres staat al bij een ander contact." : "Bedrijf toegevoegd, het contact niet." };
  }
  revalidatePath("/admin/acquisitie/lijsten");
  return { ok: true };
}

/**
 * De gekozen bedrijven als CSV voor `sellbird import`: hun contacten met een
 * e-mailadres, zonder afgemelde en gewiste. De browser maakt er een bestand van.
 */
export async function exporteerVoorSellbird(bedrijfIds: string[]): Promise<{ ok: true; csv: string; aantal: number; overgeslagen: number; zonderContact: number; beschermd: number } | { ok: false; fout: string }> {
  const { sb } = await requirePerm("bellijst");
  const ids = bedrijfIds.filter((i) => UUID.test(i)).slice(0, 5000);
  if (!ids.length) return { ok: false, fout: "Kies eerst een of meer bedrijven." };
  const rijenBeschermd = await haalBeschermdeRijen(sb);
  if (!rijenBeschermd) return { ok: false, fout: GEEN_LIJST };
  const bescherming = maakBescherming(rijenBeschermd);
  let beschermd = 0;
  const rijen: ExportRij[] = [];
  const metContact = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await sb
      .from("acquisitie_contacten")
      .select("bedrijf_id, naam, functie, email, telefoon, linkedin_url, opt_out, gewist_at, bedrijf:acquisitie_bedrijven(naam, website)")
      .in("bedrijf_id", ids.slice(i, i + 200));
    if (error) return { ok: false, fout: "De contacten konden niet worden opgehaald." };
    for (const c of (data as unknown as { bedrijf_id: string; naam: string | null; functie: string | null; email: string | null; telefoon: string | null; linkedin_url: string | null; opt_out: boolean; gewist_at: string | null; bedrijf: { naam: string; website: string | null } | { naam: string; website: string | null }[] | null }[]) || []) {
      metContact.add(c.bedrijf_id);
      const b = Array.isArray(c.bedrijf) ? c.bedrijf[0] : c.bedrijf;
      // Bestaande klanten, leads en alles van het klantenbord gaan nooit naar Sellbird (0069).
      if (beschermdDoor(bescherming, { email: c.email, bedrijf: b?.naam, website: b?.website })) {
        beschermd++;
        continue;
      }
      rijen.push({ email: c.email, naam: c.naam, functie: c.functie, bedrijf: b?.naam ?? "", telefoon: c.telefoon, linkedin_url: c.linkedin_url, opt_out: c.opt_out, gewist: Boolean(c.gewist_at) });
    }
  }
  const { csv, aantal, overgeslagen } = sellbirdCsv(rijen);
  return { ok: true, csv, aantal, overgeslagen, zonderContact: ids.length - metContact.size, beschermd };
}

/**
 * De nooit-benaderen-lijst voor Sellbird, als tekst: één domein of adres per
 * regel, voor `sellbird suppressions add` of compliance.do_not_contact.
 * Dezelfde lijst als api/sellbird/nooit-benaderen, voor wie hem met de hand zet.
 */
export async function nooitBenaderenBestand(): Promise<{ ok: true; tekst: string; aantal: number } | { ok: false; fout: string }> {
  const { sb } = await requirePerm("bellijst");
  const rijen = await haalBeschermdeRijen(sb);
  if (!rijen) return { ok: false, fout: GEEN_LIJST };
  const lijst = nooitBenaderenLijst(rijen);
  return { ok: true, tekst: lijst.join("\n") + (lijst.length ? "\n" : ""), aantal: lijst.length };
}

