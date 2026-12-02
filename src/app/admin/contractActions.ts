"use server";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/admin";
import {
  CONTRACT_EMAIL, contractFeiten, contractKort, controleerContract, normaliseerOpdrachtgever, offerteKenmerk, opdrachtnemerUit, soortVan,
  type Contract, type ContractSoort, type ContractStatus,
} from "@/lib/contracten";
import { heeftChecklist, type ChecklistStand } from "@/lib/contractChecklist";
import { checklistPdfBijlage } from "@/lib/contractChecklistBestand";
import { contractStructuur, standaardTekst, standaardVersie, versieVan } from "@/lib/contractTekst";
import { tekstHash, versiePdfBijlage } from "@/lib/contractVersieBestand";
import { aankondigbaar, AANKONDIGBAAR_UITLEG, bedingArtikel, controleerVanaf, versieOntvanger, type ContractVersie } from "@/lib/contractVersies";
import { contractUrl, sendContract, sendContractVersie } from "@/lib/mail";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";
import type { VersturenState } from "./offerteActions";

/*
 * Contracten in het beheer (migratie 0031, de resellerovereenkomst sinds 0033):
 * aanmaken, versturen, intrekken. Sinds 0064 ook een aangepaste tekst
 * aankondigen bij getekende contracten (artikel 8.4) en die aankondiging
 * intrekken.
 * Alles achter het salesrecht (`bellijst`), net als offertes. Wat de klant doet
 * (bekijken, tekenen) staat in app/(offerte)/contract/actions.ts; de database
 * laat het beheer die velden ook niet schrijven.
 */

type Sb = Awaited<ReturnType<typeof requirePerm>>["sb"];

export type ContractFormState = { fout?: string } | null;

const tekst = (fd: FormData, naam: string, max = 200) => String(fd.get(naam) ?? "").trim().slice(0, max) || null;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/;

function foutUit(error: { code?: string; hint?: string; message?: string } | null): string {
  if (!error) return "Opslaan mislukt.";
  if (error.hint === "contract-getekend") return "Dit contract is getekend en kan niet meer worden gewijzigd.";
  if (error.code === "PGRST205" || error.code === "42P01") return "Contracten staan nog niet aan: migratie 0031 moet eerst in Supabase worden uitgevoerd.";
  if (error.code === "PGRST204" || error.code === "42703") return "De resellerovereenkomst staat nog niet aan: migratie 0033 moet eerst in Supabase worden uitgevoerd.";
  if (error.code === "23514") return "Een van de velden klopt niet (bijvoorbeeld het e-mailadres, of een einddatum vóór de ingangsdatum).";
  return "Opslaan mislukt.";
}

async function log(sb: Sb, contractId: string, soort: string, door: string, details?: Record<string, unknown>) {
  await sb.from("contract_gebeurtenissen").insert({ contract_id: contractId, soort, door, details: details ?? null });
}

function ververs(id?: string, partnerId?: string | null) {
  revalidatePath("/admin/contracten");
  if (id) revalidatePath(`/admin/contracten/${id}`);
  if (partnerId) revalidatePath(`/admin/partners/${partnerId}`);
}

async function laad(sb: Sb, id: string): Promise<Contract | null> {
  const { data } = await sb.from("contracten").select("*").eq("id", id).maybeSingle();
  return (data as Contract | null) ?? null;
}

/**
 * De Checklist arbeidsomstandigheden als pdf bij de contractmail (0042): met de
 * antwoorden als de klant hem al invulde, anders leeg. Lukt de pdf niet, dan
 * gaat de mail zonder; de checklist staat altijd op de contractpagina.
 */
async function checklistBijlage(sb: Sb, c: Contract) {
  try {
    const { data } = await sb.from("contract_checklists").select("*").eq("contract_id", c.id).maybeSingle();
    return await checklistPdfBijlage(c, (data as ChecklistStand | null) ?? null);
  } catch (e) {
    console.error("[contract] checklist-pdf mislukt:", e);
    return null;
  }
}

/** React2u als partij: elke keer vers uit Instellingen, zodat een verhuizing of nieuw KvK-nummer meteen meegaat. */
async function opdrachtnemer() {
  const { contact } = await offerteHuisstijl();
  return opdrachtnemerUit(contact);
}

/**
 * Nieuw contract of wijzigen. Bij een fout komt de melding terug en blijft
 * alles staan; bij succes naar het contract zelf. De tekst komt uit het
 * formulier (daar begint hij als de standaard); leeg wordt de standaard. De
 * soort ligt vast bij het aanmaken; een resellerovereenkomst heeft geen
 * looptijd en geen offerte, wel een partner.
 */
export async function saveContract(_prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const { sb, user, admin } = await requirePerm("bellijst");
  const id = String(fd.get("id") || "");
  const oud = id ? await laad(sb, id) : null;
  if (id && !oud) return { fout: "Dit contract bestaat niet meer." };
  if (oud?.status === "getekend") return { fout: "Dit contract is getekend en kan niet meer worden gewijzigd." };
  const soort: ContractSoort = oud ? soortVan(oud) : fd.get("soort") === "reseller" ? "reseller" : "basiscontract";
  const reseller = soort === "reseller";
  const ingangsdatum = reseller ? null : String(fd.get("ingangsdatum") || "");
  const einddatum = reseller ? null : String(fd.get("einddatum") || "");
  const offerteId = reseller ? "" : String(fd.get("offerte_id") || "");
  const partnerId = reseller ? String(fd.get("partner_id") || "") : "";
  const tekstIn = String(fd.get("tekst") ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 60000);
  const og = normaliseerOpdrachtgever({
    naam: fd.get("og_naam"), adres: fd.get("og_adres"), postcode: fd.get("og_postcode"), plaats: fd.get("og_plaats"), kvk: fd.get("og_kvk"),
    ...(reseller ? { email: fd.get("og_email"), telefoon: fd.get("og_telefoon") } : {}),
  });

  const rij = {
    bedrijf: tekst(fd, "bedrijf") || "",
    contactpersoon: tekst(fd, "contactpersoon"),
    email: tekst(fd, "email", 254)?.toLowerCase() ?? null,
    telefoon: tekst(fd, "telefoon", 40),
    opdrachtgever: Object.keys(og).length ? og : null,
    opdrachtnemer: await opdrachtnemer(),
    offerte_id: UUID.test(offerteId) ? offerteId : null,
    offerte_kenmerk: reseller ? null : tekst(fd, "offerte_kenmerk"),
    // Alleen bij de reseller: zo blijft een basiscontract ook op te slaan zonder migratie 0033.
    ...(reseller ? { partner_id: UUID.test(partnerId) ? partnerId : null } : {}),
    ingangsdatum,
    einddatum,
    tekst: tekstIn || standaardTekst(soort),
    aanvullend: tekst(fd, "aanvullend", 5000),
    afzender_naam: tekst(fd, "afzender_naam"),
    afzender_functie: tekst(fd, "afzender_functie"),
    afzender_email: tekst(fd, "afzender_email", 254)?.toLowerCase() ?? CONTRACT_EMAIL,
    afzender_telefoon: tekst(fd, "afzender_telefoon", 40),
  };
  // De versie hoort bij de standaardtekst (de huidige of een eerdere); een aangepaste tekst noemt zijn versie niet.
  const tekst_versie = versieVan(rij.tekst, soort);
  const wie = reseller ? "de reseller" : "de klant";

  if (!rij.bedrijf) return { fout: reseller ? "Vul de naam van het kantoor in." : "Vul de naam van het bedrijf in." };
  if (rij.email && !EMAIL.test(rij.email)) return { fout: `Het e-mailadres van ${wie} klopt niet.` };
  if (rij.afzender_email && !EMAIL.test(rij.afzender_email)) return { fout: "Het e-mailadres van de afzender klopt niet." };
  if (!reseller) {
    if (!ingangsdatum || !einddatum || !DATUM.test(ingangsdatum) || !DATUM.test(einddatum)) return { fout: "Vul de ingangsdatum en de einddatum in." };
    if (einddatum <= ingangsdatum) return { fout: "De einddatum moet na de ingangsdatum liggen." };
  }
  if (og.kvk && !/^\d{8}$/.test(og.kvk)) return { fout: "Een KvK-nummer heeft 8 cijfers." };
  if (og.email && !EMAIL.test(og.email)) return { fout: "Het e-mailadres van het kantoor klopt niet." };
  if (!contractStructuur(rij.tekst).artikelen.length) return { fout: "De contracttekst heeft geen artikelen (een artikel begint met ## 1. Titel)." };

  // Gekoppeld aan een offerte zonder eigen kenmerk: het nummer en de datum van die offerte.
  if (rij.offerte_id && !rij.offerte_kenmerk) {
    const { data } = await sb.from("offertes").select("nummer, getekend_at, verstuurd_at").eq("id", rij.offerte_id).maybeSingle();
    if (data) rij.offerte_kenmerk = offerteKenmerk(data as { nummer: string; getekend_at: string | null; verstuurd_at: string | null });
  }

  if (oud) {
    const { error } = await sb.from("contracten").update({ ...rij, tekst_versie }).eq("id", id);
    if (error) return { fout: foutUit(error) };
    if (oud.status !== "concept") await log(sb, id, "gewijzigd", admin.email);
    ververs(id, ("partner_id" in rij ? rij.partner_id : null) || oud.partner_id);
    redirect(`/admin/contracten/${id}?opgeslagen=contract`);
  }

  const { data, error } = await sb.from("contracten").insert({ ...rij, ...(reseller ? { soort } : {}), tekst_versie, created_by: user.id }).select("id").single();
  if (error || !data) return { fout: foutUit(error) };
  const nieuw = (data as { id: string }).id;
  await log(sb, nieuw, "aangemaakt", admin.email, rij.offerte_id ? { offerte: rij.offerte_kenmerk } : reseller && rij.bedrijf ? { partner: rij.bedrijf } : undefined);
  ververs(undefined, "partner_id" in rij ? rij.partner_id : null);
  redirect(`/admin/contracten/${nieuw}?opgeslagen=contract-nieuw`);
}

/**
 * Het contract mailen naar de klant (of een herinnering). Eerst versturen, dan
 * de status: lukt de mail niet, dan blijft het contract zoals het was. De
 * gegevens van React2u worden bij het versturen nog eens ververst.
 */
export async function verstuurContract(id: string, _prev: VersturenState, fd: FormData): Promise<VersturenState> {
  const { sb, admin } = await requirePerm("bellijst");
  const c = await laad(sb, id);
  if (!c) return { fout: "Dit contract bestaat niet meer." };
  if (c.status === "getekend") return { fout: "Dit contract is al getekend." };
  if (c.status === "ingetrokken") return { fout: "Dit contract is ingetrokken. Heropen het eerst." };
  const aan = String(fd.get("aan") || "").trim().toLowerCase();
  if (!EMAIL.test(aan)) return { fout: "Vul een geldig e-mailadres in." };
  const on = await opdrachtnemer();
  const fouten = controleerContract({ ...c, email: aan, opdrachtnemer: on });
  if (fouten.length) return { fout: fouten[0] };

  const herinnering = c.status === "verstuurd";
  const { contact, certificaten } = await offerteHuisstijl();
  const checklist = heeftChecklist(c) ? await checklistBijlage(sb, c) : null;
  const res = await sendContract({
    to: aan,
    soort: soortVan(c),
    aanhef: tekst(fd, "aanhef", 120) ?? c.contactpersoon?.split(" ")[0] ?? null,
    bedrijf: c.bedrijf,
    nummer: c.nummer,
    link: contractUrl(c.token),
    bericht: tekst(fd, "bericht", 5000),
    afzender: { naam: c.afzender_naam, functie: c.afzender_functie, email: c.afzender_email || CONTRACT_EMAIL, telefoon: c.afzender_telefoon },
    herinnering,
    feiten: contractFeiten(c),
    kort: contractKort(c),
    checklist: Boolean(checklist),
    bijlagen: checklist ? [checklist] : undefined,
    contact,
    certificaten,
  });
  if (!res.ok) {
    return {
      fout:
        res.reden === "uit"
          ? "Mailen staat uit (Resend is niet ingesteld). Kopieer de link en stuur hem zelf."
          : `De mail is niet verstuurd${res.melding ? `: ${res.melding}` : ""}. Kopieer de link en stuur hem zelf, of probeer het opnieuw.`,
    };
  }
  const { error } = await sb
    .from("contracten")
    .update({ status: "verstuurd", verstuurd_at: c.verstuurd_at ?? new Date().toISOString(), email: c.email ?? aan, opdrachtnemer: on })
    .eq("id", id);
  if (error) return { fout: foutUit(error) };
  await log(sb, id, herinnering ? "herinnering" : "verstuurd", admin.email, { aan });
  ververs(id, c.partner_id);
  return { ok: true };
}

/** De link zelf gestuurd (WhatsApp, eigen mail): het contract gaat open zonder dat het systeem mailt. */
export async function markeerContractVerstuurd(id: string) {
  const { sb, admin } = await requirePerm("bellijst");
  const c = await laad(sb, id);
  if (!c || c.status !== "concept") redirect(`/admin/contracten/${id}`);
  const on = await opdrachtnemer();
  if (controleerContract({ ...c, opdrachtnemer: on }).length) redirect(`/admin/contracten/${id}?fout=contract-onvolledig`);
  const { error } = await sb.from("contracten").update({ status: "verstuurd", verstuurd_at: new Date().toISOString(), opdrachtnemer: on }).eq("id", id);
  if (error) redirect(`/admin/contracten/${id}?fout=opslaan`);
  await log(sb, id, "verstuurd", admin.email, { handmatig: true });
  ververs(id);
  redirect(`/admin/contracten/${id}?opgeslagen=contract-open`);
}

/** Intrekken: de link toont daarna alleen nog dat het contract niet meer geldt, met de contactgegevens. */
export async function trekContractIn(id: string) {
  const { sb, admin } = await requirePerm("bellijst");
  const { error } = await sb.from("contracten").update({ status: "ingetrokken" }).eq("id", id).in("status", ["concept", "verstuurd"]);
  if (error) redirect(`/admin/contracten/${id}?fout=opslaan`);
  await log(sb, id, "ingetrokken", admin.email);
  ververs(id);
  redirect(`/admin/contracten/${id}?opgeslagen=contract-ingetrokken`);
}

/** Na een intrekking weer openzetten. */
export async function heropenContract(id: string) {
  const { sb, admin } = await requirePerm("bellijst");
  const c = await laad(sb, id);
  if (!c || c.status !== "ingetrokken") redirect(`/admin/contracten/${id}`);
  const status: ContractStatus = c.verstuurd_at ? "verstuurd" : "concept";
  const { error } = await sb.from("contracten").update({ status }).eq("id", id);
  if (error) redirect(`/admin/contracten/${id}?fout=opslaan`);
  await log(sb, id, "heropend", admin.email);
  ververs(id);
  redirect(`/admin/contracten/${id}?opgeslagen=contract-heropend`);
}

export async function verwijderContract(id: string) {
  const { sb } = await requirePerm("bellijst");
  const { error } = await sb.from("contracten").delete().eq("id", id);
  if (error) redirect(`/admin/contracten/${id}?fout=opslaan`);
  ververs();
  redirect("/admin/contracten?opgeslagen=definitief-weg");
}

/** Een nieuwe link, als de oude bij de verkeerde terecht is gekomen. De oude werkt meteen niet meer. */
export async function nieuweContractLink(id: string) {
  const { sb, admin } = await requirePerm("bellijst");
  const { error } = await sb.from("contracten").update({ token: randomBytes(32).toString("hex") }).eq("id", id).neq("status", "getekend");
  if (error) redirect(`/admin/contracten/${id}?fout=opslaan`);
  await log(sb, id, "gewijzigd", admin.email, { link: "vernieuwd" });
  ververs(id);
  redirect(`/admin/contracten/${id}?opgeslagen=contract-link`);
}

/** De interne notitie; de klant ziet hem nooit. Blijft bewerkbaar, ook na ondertekening. */
export async function saveContractNotitie(id: string, fd: FormData) {
  const { sb } = await requirePerm("bellijst");
  await sb.from("contracten").update({ notitie: tekst(fd, "notitie", 5000) }).eq("id", id);
  ververs(id);
  redirect(`/admin/contracten/${id}?opgeslagen=notitie`);
}

/* ---------- een aangepaste tekst aankondigen (0064, artikel 8.4) ---------- */

export type AankondigenState = {
  ok?: boolean;
  fout?: string;
  /** Per contract hoe het ging: gemaild, of waarom niet. */
  uitkomst?: { id: string; bedrijf: string; nummer: string; ok: boolean; melding: string }[];
} | null;

function versieFoutUit(error: { code?: string; hint?: string; message?: string } | null): string {
  if (!error) return "Opslaan mislukt.";
  switch (error.hint) {
    case "versie-niet-getekend": return "Dit contract is niet getekend.";
    case "versie-soort": return "Alleen een basiscontract kent een wijzigingsbeding.";
    case "versie-geen-beding": return "De getekende tekst heeft geen wijzigingsbeding.";
    case "versie-geldt": return "Deze tekst geldt al en kan niet meer worden ingetrokken.";
    case "versie-ingetrokken": return "Deze aankondiging was al ingetrokken.";
    case "versie-vast": return "Een aankondiging kan niet worden gewijzigd.";
  }
  if (error.code === "PGRST205" || error.code === "42P01") return "Aankondigen staat nog niet aan: migratie 0064 moet eerst in Supabase worden uitgevoerd.";
  if (error.code === "23505") return "De huidige tekst is bij dit contract al aangekondigd.";
  if (error.code === "23514") return "De ingangsdatum ligt te vroeg (ten minste 30 dagen na vandaag, tenzij de wet eerder eist).";
  return "Opslaan mislukt.";
}

/**
 * De huidige standaardtekst aankondigen bij een of meer getekende contracten:
 * per contract een rij in contract_versies (de database bewaakt het beding en
 * de termijn), dan de mail met de tekst als pdf aan wie tekende. Lukt de mail
 * niet, dan wordt de aankondiging meteen ingetrokken, zodat er niets geldt wat
 * de klant nooit kreeg. Elk contract apart: één mislukking houdt de rest niet op.
 */
export async function kondigVersieAan(_prev: AankondigenState, fd: FormData): Promise<AankondigenState> {
  const { sb, admin } = await requirePerm("bellijst");
  const ids = fd.getAll("ids").map(String).filter((id) => UUID.test(id));
  if (!ids.length) return { fout: "Kies ten minste één contract." };
  const vanaf = String(fd.get("vanaf") || "");
  const wettelijk = fd.get("wettelijk") === "1";
  const toelichting = tekst(fd, "toelichting", 5000);
  const datumFout = controleerVanaf(vanaf, wettelijk);
  if (datumFout) return { fout: datumFout };
  if (!toelichting) return { fout: "Schrijf een toelichting: wat er verandert en waarom. Die komt in de mail en in de pdf." };

  const versie = standaardVersie("basiscontract");
  const nieuweTekst = standaardTekst("basiscontract");
  const hash = tekstHash(nieuweTekst);
  const { contact, certificaten } = await offerteHuisstijl();
  const [{ data: rijen }, { data: bestaand }] = await Promise.all([
    sb.from("contracten").select("*").in("id", ids),
    sb.from("contract_versies").select("contract_id, tekst_versie, vanaf, aangekondigd_at, ingetrokken_at").in("contract_id", ids),
  ]);
  const contracten = (rijen as Contract[] | null) || [];
  const versies = (bestaand as Pick<ContractVersie, "contract_id" | "tekst_versie" | "vanaf" | "aangekondigd_at" | "ingetrokken_at">[] | null) || [];

  const uitkomst: NonNullable<AankondigenState>["uitkomst"] = [];
  for (const id of ids) {
    const c = contracten.find((r) => r.id === id);
    if (!c) { uitkomst.push({ id, bedrijf: "Onbekend contract", nummer: "", ok: false, melding: "Dit contract bestaat niet meer." }); continue; }
    const kan = aankondigbaar(c, versies.filter((v) => v.contract_id === id));
    if (kan !== "ja") { uitkomst.push({ id, bedrijf: c.bedrijf, nummer: c.nummer, ok: false, melding: AANKONDIGBAAR_UITLEG[kan] }); continue; }
    const aan = versieOntvanger(c);
    if (!aan || !EMAIL.test(aan)) { uitkomst.push({ id, bedrijf: c.bedrijf, nummer: c.nummer, ok: false, melding: "Geen e-mailadres bekend." }); continue; }
    const inhoud = c.getekend_inhoud!;

    const { data, error } = await sb
      .from("contract_versies")
      .insert({ contract_id: id, tekst: nieuweTekst, tekst_versie: versie, hash, vanaf, toelichting, wettelijk, aangekondigd_door: admin.email, aan })
      .select("*")
      .single();
    if (error || !data) { uitkomst.push({ id, bedrijf: c.bedrijf, nummer: c.nummer, ok: false, melding: versieFoutUit(error) }); continue; }
    const v = data as ContractVersie;

    let melding = "";
    try {
      const pdf = await versiePdfBijlage(inhoud, v, contractUrl(c.token));
      const res = await sendContractVersie({
        to: aan,
        aanhef: inhoud.getekend_naam.split(" ")[0] || c.contactpersoon?.split(" ")[0] || null,
        bedrijf: inhoud.opdrachtgever?.naam || c.bedrijf,
        nummer: c.nummer,
        link: contractUrl(c.token),
        versie,
        vanaf,
        vorige: versieVan(inhoud.tekst),
        toelichting,
        beding: bedingArtikel(inhoud.tekst),
        getekendOp: inhoud.getekend_at,
        getekendDoor: inhoud.getekend_naam,
        afzender: { naam: c.afzender_naam, functie: c.afzender_functie, email: c.afzender_email || CONTRACT_EMAIL, telefoon: c.afzender_telefoon },
        contact,
        certificaten,
        pdf,
      });
      if (!res.ok) melding = res.reden === "uit" ? "Mailen staat uit (Resend is niet ingesteld)." : `De mail is niet verstuurd${res.melding ? `: ${res.melding}` : ""}.`;
    } catch (e) {
      console.error("[contract] aankondiging mislukt:", e);
      melding = "De pdf of de mail lukte niet.";
    }
    if (melding) {
      // Niets laten gelden wat de klant nooit kreeg: de aankondiging meteen weer intrekken.
      await sb.from("contract_versies").update({ ingetrokken_at: new Date().toISOString(), ingetrokken_door: "mail mislukt" }).eq("id", v.id);
      await log(sb, id, "versie", admin.email, { versie, vanaf, aan, ingetrokken: true, reden: "mail mislukt" });
      uitkomst.push({ id, bedrijf: c.bedrijf, nummer: c.nummer, ok: false, melding: `${melding} De aankondiging is niet doorgegaan.` });
      continue;
    }
    await log(sb, id, "versie", admin.email, { versie, vanaf, aan, wettelijk });
    uitkomst.push({ id, bedrijf: c.bedrijf, nummer: c.nummer, ok: true, melding: `Gemaild naar ${aan}` });
  }
  ververs();
  for (const u of uitkomst) if (u.ok) revalidatePath(`/admin/contracten/${u.id}`);
  revalidatePath("/admin/contracten/versie");
  return { ok: uitkomst.some((u) => u.ok), uitkomst };
}

/** Een aankondiging intrekken, zolang de tekst nog niet geldt. De klant krijgt daar geen mail over: dat doe je zelf, met uitleg. */
export async function trekVersieIn(contractId: string, versieId: string) {
  const { sb, admin } = await requirePerm("bellijst");
  const { data, error } = await sb
    .from("contract_versies")
    .update({ ingetrokken_at: new Date().toISOString(), ingetrokken_door: admin.email })
    .eq("id", versieId)
    .eq("contract_id", contractId)
    .select("tekst_versie, vanaf, aan")
    .maybeSingle();
  if (error || !data) redirect(`/admin/contracten/${contractId}?fout=versie-intrekken`);
  const v = data as Pick<ContractVersie, "tekst_versie" | "vanaf" | "aan">;
  await log(sb, contractId, "versie", admin.email, { versie: v.tekst_versie, vanaf: v.vanaf, aan: v.aan, ingetrokken: true });
  ververs(contractId);
  revalidatePath("/admin/contracten/versie");
  redirect(`/admin/contracten/${contractId}?opgeslagen=versie-ingetrokken`);
}
