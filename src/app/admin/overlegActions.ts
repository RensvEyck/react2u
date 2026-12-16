"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requirePerm } from "@/lib/admin";
import { isMissingTable } from "@/lib/dbErrors";
import { sendOverlegNotulen, siteBasis } from "@/lib/mail";
import { datumOver } from "@/lib/offertes";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";
import {
  eindeVan, leesActiepunt, leesAgendapunt, leesBezetting, leesMoment, leesNotulenVeld, leesRitme, nlNaarIso, notulenVan, teamNaam, volgendeDatum,
  type Aanwezige, type NotulenVeld, type Ritme,
} from "@/lib/overleg";
import { haalCollegas, haalEenOverleg, haalTeam, inbrengerNaam } from "@/lib/overlegDb";

/**
 * CM-overleg (0053, 0054, 0065, 0076). Inbrengen van agendapunten en de eigen
 * actiepunten afvinken: iedereen met het recht overleg. Wie notuleert kiest het
 * team zelf (Ik notuleer; het beheer kiest ook een ander); de notulist van een
 * overleg houdt bij wie er is, schrijft de check-in, de notulen per punt, de
 * overige aantekeningen en de actiepunten (elk veld bewaart zichzelf terwijl je
 * typt), zet punten door naar het volgende overleg en rondt het overleg af.
 * Plannen en het ritme: het recht omzet. De database controleert hetzelfde (de
 * policies en de functies); dit geeft een nette melding.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const terug = (q: string, anker = "") => `/admin/overleg?${q}${anker ? `#${anker}` : ""}`;
/** Een functie uit 0065 of 0076 bestaat nog niet: PostgREST zegt PGRST202, Postgres 42883. */
const isMissingFunction = (error: { code?: string; message: string }, namen: RegExp) => (error.code === "PGRST202" || error.code === "42883") && namen.test(error.message);
const foutSleutel = (error: { code?: string; message: string }) =>
  isMissingTable(error) ? "migratie-0054"
    : isMissingFunction(error, /cm_notulist_kiezen|cm_aantekeningen_zetten/) ? "migratie-0065"
    : isMissingFunction(error, /cm_overleg_afronden|cm_overleg_gemaild/) || (/doorzetten/.test(error.message) && (error.code === "42703" || error.code === "PGRST204")) ? "migratie-0076"
    : /dossiers/.test(error.message) && (error.code === "42703" || error.code === "PGRST204") ? "migratie-0056"
    : "opslaan";

export type ZetUitkomst = { ok: true } | { ok: false; fout: string };

function ververs() {
  revalidatePath("/admin/overleg", "layout");
  revalidatePath("/admin");
}

type Sb = Awaited<ReturnType<typeof requirePerm>>["sb"];

/** Een overleg op een tijdstip, met de vaste punten uit het ritme erin en het einde uit de duur. */
async function maakOverleg(sb: Sb, datum: string, tijd: string, eind: string | null, locatie: string | null) {
  const { data: r } = await sb.from("cm_ritme").select("*").maybeSingle();
  const ritme = r as (Ritme & { duur_minuten?: number }) | null;
  const { data, error } = await sb
    .from("cm_overleggen")
    .insert({ datum: nlNaarIso(datum, tijd), einde: eindeVan(datum, tijd, eind, ritme?.duur_minuten ?? 60), locatie })
    .select("id")
    .single();
  if (error) return { error, id: null };
  const id = (data as { id: string }).id;
  const vaste = (ritme?.vaste_punten || []).map((titel, i) => ({ overleg_id: id, titel, vast: true, sort: i + 1 }));
  if (vaste.length) await sb.from("cm_agendapunten").insert(vaste);
  await aanwezigenOvernemen(sb, id);
  return { error: null, id };
}

/**
 * Wie er bij het vorige overleg was, staat ook bij het nieuwe klaar (zoals de
 * opzet van het team de vaste namen al heeft): alleen collega's die nog bij het
 * overleg horen, zonder check-in en dossiers. De notulist kiest het team per
 * overleg opnieuw (Ik notuleer, 0065); gasten zonder inlog komen niet vanzelf mee.
 */
async function aanwezigenOvernemen(sb: Sb, id: string) {
  const { data: vorige } = await sb.from("cm_overleggen").select("id").neq("id", id).order("datum", { ascending: false }).limit(1);
  const vorigId = (vorige as { id: string }[] | null)?.[0]?.id;
  if (!vorigId) return;
  const [{ data: rijen }, collegas] = await Promise.all([
    sb.from("cm_aanwezigen").select("user_id, naam, sort").eq("overleg_id", vorigId).not("user_id", "is", null).order("sort"),
    haalCollegas(sb),
  ]);
  const nog = new Set(collegas.map((c) => c.user_id));
  const mee = ((rijen as { user_id: string; naam: string; sort: number }[] | null) || [])
    .filter((a) => nog.has(a.user_id))
    .map((a, i) => ({ overleg_id: id, user_id: a.user_id, naam: a.naam, sort: i + 1 }));
  if (mee.length) await sb.from("cm_aanwezigen").insert(mee);
}

/* ---------- plannen en afronden (omzet) ---------- */

export async function overlegPlannen(formData: FormData) {
  const { sb } = await requirePerm("omzet");
  const moment = leesMoment(formData);
  if ("fout" in moment) redirect(terug(`fout=${moment.fout}`, "volgend"));
  const { data: open } = await sb.from("cm_overleggen").select("id").is("afgerond_at", null).limit(1);
  if (open?.length) redirect(terug("fout=overleg-al-gepland", "volgend"));
  const { error } = await maakOverleg(sb, moment.datum, moment.tijd, moment.eind, moment.locatie);
  if (error) redirect(terug(`fout=${foutSleutel(error)}`, "volgend"));
  ververs();
  redirect(terug("opgeslagen=overleg-gepland", "volgend"));
}

export async function overlegVerzetten(formData: FormData) {
  const { sb } = await requirePerm("omzet");
  const id = String(formData.get("id") || "");
  const moment = leesMoment(formData);
  if (!UUID.test(id)) redirect(terug("fout=opslaan"));
  if ("fout" in moment) redirect(terug(`fout=${moment.fout}`, "volgend"));
  // Verzet: de herinnering gaat dan opnieuw.
  const { error } = await sb
    .from("cm_overleggen")
    .update({ datum: nlNaarIso(moment.datum, moment.tijd), einde: eindeVan(moment.datum, moment.tijd, moment.eind), locatie: moment.locatie, herinnerd_at: null })
    .eq("id", id)
    .is("afgerond_at", null);
  if (error) redirect(terug(`fout=${foutSleutel(error)}`, "volgend"));
  ververs();
  redirect(terug("opgeslagen=overleg-verzet", "volgend"));
}

/**
 * Wie er bij is en wie notuleert. Het beheer kiest de notulist; de notulist
 * zelf houdt de aanwezigen bij. De check-in van wie blijft, blijft staan.
 */
export async function overlegBezetting(formData: FormData) {
  const { sb, admin } = await requirePerm("overleg");
  const beheer = admin.permissions.includes("omzet");
  const id = String(formData.get("id") || "");
  if (!UUID.test(id)) redirect(terug("fout=opslaan"));
  const [{ data: o }, collegas, { data: oud }] = await Promise.all([
    sb.from("cm_overleggen").select("notulist, afgerond_at").eq("id", id).maybeSingle(),
    haalCollegas(sb),
    sb.from("cm_aanwezigen").select("*").eq("overleg_id", id),
  ]);
  if (!o || (o as { afgerond_at: string | null }).afgerond_at) redirect(terug("fout=overleg-gesloten", "volgend"));
  if (!beheer) formData.set("notulist", (o as { notulist: string | null }).notulist || "");
  const b = leesBezetting(formData, collegas);
  if ("fout" in b) redirect(terug(`fout=${b.fout}`, "volgend"));

  const bestaand = (oud as Aanwezige[] | null) || [];
  const sleutel = (a: { user_id: string | null; naam: string }) => a.user_id || `naam:${a.naam.toLowerCase()}`;
  const nieuwSet = new Map(b.aanwezig.map((a, i) => [sleutel(a), { ...a, sort: i + 1 }]));
  const weg = bestaand.filter((a) => !nieuwSet.has(sleutel(a))).map((a) => a.id);
  if (weg.length) {
    const { error } = await sb.from("cm_aanwezigen").delete().in("id", weg);
    if (error) redirect(terug(`fout=${/row-level security|policy/i.test(error.message) ? "overleg-geen-notulist" : foutSleutel(error)}`, "volgend"));
  }
  for (const a of bestaand.filter((x) => nieuwSet.has(sleutel(x)))) {
    const sort = nieuwSet.get(sleutel(a))!.sort;
    if (a.sort !== sort) await sb.from("cm_aanwezigen").update({ sort }).eq("id", a.id);
  }
  const erbij = [...nieuwSet.entries()].filter(([k]) => !bestaand.some((a) => sleutel(a) === k)).map(([, a]) => ({ overleg_id: id, user_id: a.user_id, naam: a.naam, sort: a.sort }));
  if (erbij.length) {
    const { error } = await sb.from("cm_aanwezigen").insert(erbij);
    if (error) redirect(terug(`fout=${/row-level security|policy/i.test(error.message) ? "overleg-geen-notulist" : foutSleutel(error)}`, "volgend"));
  }
  if (beheer) {
    const notulist = collegas.find((c) => c.user_id === b.notulist);
    const { error } = await sb.from("cm_overleggen").update({ notulist: notulist?.user_id ?? null, notulist_naam: notulist?.naam ?? null }).eq("id", id);
    if (error) redirect(terug(`fout=${foutSleutel(error)}`, "volgend"));
  }
  ververs();
  redirect(terug("opgeslagen=overleg-bezetting", "volgend"));
}

/**
 * Eén veld van de notulen in de database. Bij een agendapunt of een aanwezige
 * zeggen de policies (0054, 0056) of dat mag: de notulist van een lopend overleg
 * of het beheer, anders komt er geen rij terug. De overige aantekeningen gaan
 * via cm_aantekeningen_zetten (0065), met dezelfde regel.
 */
async function bewaarNotulenVeld(sb: Sb, id: string, veld: NotulenVeld): Promise<{ bewaard: boolean; fout: string | null }> {
  if (veld.soort === "overig") {
    const { data, error } = await sb.rpc("cm_aantekeningen_zetten", { overleg: id, tekst: veld.tekst });
    return error ? { bewaard: false, fout: foutSleutel(error) } : { bewaard: Boolean(data), fout: null };
  }
  const tekst = veld.tekst || null;
  const { data, error } = veld.soort === "punt"
    ? await sb.from("cm_agendapunten").update({ notulen: tekst }).eq("id", veld.rij!).eq("overleg_id", id).select("id")
    : await sb.from("cm_aanwezigen").update({ [veld.soort]: tekst }).eq("id", veld.rij!).eq("overleg_id", id).select("id");
  return error ? { bewaard: false, fout: foutSleutel(error) } : { bewaard: Boolean(data?.length), fout: null };
}

/**
 * De notulen in één keer bewaren (de knop onder het formulier, en zonder
 * JavaScript de enige weg): per agendapunt (punt:<id>), per aanwezige de
 * check-in (checkin:<id>) en de dossiers (dossiers:<id>), en de overige
 * aantekeningen (overig). Alleen de notulist van een lopend overleg of het
 * beheer; de database weigert de rest, en dan zegt de melding dat.
 */
export async function overlegNotulenBewaren(formData: FormData) {
  const { sb } = await requirePerm("overleg");
  const id = String(formData.get("id") || "");
  const naarArchief = formData.get("naar") === "archief";
  const terugNaar = (q: string) => (naarArchief ? `/admin/overleg/${id}?${q}` : terug(q, "notulen"));
  if (!UUID.test(id)) redirect(terug("fout=opslaan"));
  let gezien = 0;
  let bewaard = 0;
  for (const [naam, waarde] of formData.entries()) {
    const veld = leesNotulenVeld(naam, waarde);
    if (!veld) continue;
    if ("fout" in veld) redirect(terugNaar(`fout=${veld.fout}`));
    gezien++;
    const uit = await bewaarNotulenVeld(sb, id, veld);
    if (uit.fout && uit.fout !== "opslaan") redirect(terugNaar(`fout=${uit.fout}`));
    if (uit.bewaard) bewaard++;
  }
  if (gezien && !bewaard) redirect(terugNaar("fout=overleg-geen-notulist"));
  ververs();
  redirect(terugNaar("opgeslagen=overleg-notulen"));
}

/**
 * Eén veld bewaart zichzelf terwijl de notulist typt (NotulenVeld): zonder de
 * pagina te verversen, zodat het overleg gewoon doorgaat. De melding staat
 * onder het veld; de knop Notulen bewaren blijft er voor de zekerheid.
 */
export async function notulenVeldBewaren(overlegId: string, naam: string, waarde: string): Promise<ZetUitkomst> {
  const { sb } = await requirePerm("overleg");
  if (!UUID.test(overlegId)) return { ok: false, fout: "Dat lukte niet." };
  const veld = leesNotulenVeld(naam, waarde);
  if (!veld) return { ok: false, fout: "Dat lukte niet." };
  if ("fout" in veld) return { ok: false, fout: "Te lang om te bewaren. Houd het kort; de details bespreek je in het overleg." };
  const uit = await bewaarNotulenVeld(sb, overlegId, veld);
  if (uit.fout?.startsWith("migratie-")) return { ok: false, fout: `Niet bewaard: ${uit.fout.replace("-", " ")} moet eerst in Supabase worden uitgevoerd.` };
  if (uit.fout) return { ok: false, fout: "Niet bewaard. Probeer het nog eens, of klik op Notulen bewaren." };
  if (!uit.bewaard) return { ok: false, fout: "Niet bewaard: alleen de notulist van dit overleg (of het beheer) schrijft de notulen." };
  return { ok: true };
}

/**
 * Zelf notulist worden van het lopende overleg, of het van een collega
 * overnemen (cm_notulist_kiezen, 0065): iedereen met het recht overleg kiest
 * zichzelf, het beheer kiest ook een ander. De notulist komt meteen bij de
 * aanwezigen, en kan dan per punt meeschrijven.
 */
export async function notulistKiezen(formData: FormData) {
  await kiesNotulist(String(formData.get("id") || ""), String(formData.get("wie") || ""));
}

/** Het notuleren van een collega overnemen (de knop met bevestiging): jezelf als notulist. */
export async function notulistOvernemen(id: string) {
  await kiesNotulist(id, "");
}

async function kiesNotulist(id: string, gekozen: string) {
  const { sb, admin } = await requirePerm("overleg");
  const wie = gekozen || admin.userId;
  if (!UUID.test(id) || !UUID.test(wie)) redirect(terug("fout=opslaan", "notulen"));
  const naam = (await haalCollegas(sb)).find((c) => c.user_id === wie)?.naam ?? null;
  const { data, error } = await sb.rpc("cm_notulist_kiezen", { overleg: id, wie, gekozen_naam: naam });
  if (error) redirect(terug(`fout=${foutSleutel(error)}`, "notulen"));
  if (!data) redirect(terug("fout=overleg-notulist-recht", "notulen"));
  ververs();
  redirect(terug(`opgeslagen=${wie === admin.userId ? "overleg-notulist-ik" : "overleg-notulist-gekozen"}`, "notulen"));
}

/** De notulen per mail aan de aanwezigen met een inlog, met hun eigen actiepunten bovenaan. */
async function mailNotulen(sb: Sb, id: string): Promise<number> {
  const uit = await haalEenOverleg(sb, id);
  if (!uit.ok || !uit.data) return 0;
  const { overleg, agenda, acties, aanwezigen, collegas } = uit.data;
  const notulen = notulenVan(overleg, agenda, aanwezigen, acties, inbrengerNaam(collegas));
  const { contact, certificaten } = await offerteHuisstijl();
  const link = `${siteBasis()}/admin/overleg/${id}`;
  let verstuurd = 0;
  for (const a of aanwezigen) {
    const collega = a.user_id ? collegas.find((c) => c.user_id === a.user_id) : null;
    if (!collega) continue;
    const mijn = acties.filter((x) => x.wie === collega.user_id && !x.gedaan_at).map((x) => x.wat);
    const res = await sendOverlegNotulen({ to: collega.email, voornaam: collega.naam.split(" ")[0], notulen, mijnActies: mijn, link, contact, certificaten });
    if (res.ok) verstuurd++;
    else console.error("[overleg] notulen mailen mislukt:", collega.email, res.reden);
  }
  // Via de functie (0076): ook als de notulist afrondt, die mag cm_overleggen zelf niet wijzigen.
  if (verstuurd) await sb.rpc("cm_overleg_gemaild", { overleg: id });
  return verstuurd;
}

/**
 * Na afloop (0076): het overleg gaat het archief in, het volgende wordt volgens het
 * ritme gepland (met de vaste punten en dezelfde collega's), de punten die het team
 * doorzette en de punten voor het volgende overleg komen als "uit vorig overleg" op
 * de nieuwe agenda, en de aanwezigen krijgen de notulen per mail. Wat niet is
 * doorgezet, blijft bij dit overleg: zo komt een besproken onderwerp niet vanzelf
 * terug. Het beheer rondt af, of de notulist aan het eind van het overleg
 * (cm_overleg_afronden; de database zegt wie mag).
 */
export async function overlegAfronden(id: string) {
  const { sb } = await requirePerm("overleg");
  if (!UUID.test(id)) redirect(terug("fout=opslaan"));
  const [{ data: o }, { data: r }] = await Promise.all([
    sb.from("cm_overleggen").select("datum, afgerond_at").eq("id", id).maybeSingle(),
    sb.from("cm_ritme").select("*").maybeSingle(),
  ]);
  if (!o || (o as { afgerond_at: string | null }).afgerond_at) redirect(terug("fout=overleg-gesloten"));
  const ritme = r as Ritme | null;
  const volgende = ritme ? volgendeDatum(ritme, datumOver(0), (o as { datum: string }).datum) : null;
  const { data: gelukt, error } = await sb.rpc("cm_overleg_afronden", {
    overleg: id,
    volgende: volgende ? nlNaarIso(volgende.datum, volgende.tijd) : null,
    volgende_einde: volgende ? eindeVan(volgende.datum, volgende.tijd, null, ritme?.duur_minuten ?? 60) : null,
  });
  if (error) redirect(terug(`fout=${foutSleutel(error)}`, "afronden"));
  if (!gelukt) redirect(terug("fout=overleg-afronden-recht", "afronden"));
  const gemaild = await mailNotulen(sb, id);
  ververs();
  redirect(terug(`opgeslagen=${gemaild ? "overleg-afgerond" : "overleg-afgerond-geen-mail"}`));
}

export async function overlegVerwijderen(id: string) {
  const { sb } = await requirePerm("omzet");
  if (!UUID.test(id)) redirect(terug("fout=opslaan"));
  const { error } = await sb.from("cm_overleggen").delete().eq("id", id);
  if (error) redirect(terug(`fout=${foutSleutel(error)}`));
  ververs();
  redirect(terug("opgeslagen=overleg-weg"));
}

export async function ritmeOpslaan(formData: FormData) {
  const { sb } = await requirePerm("omzet");
  const ritme = leesRitme(formData);
  if ("fout" in ritme) redirect(terug(`fout=${ritme.fout}`, "ritme"));
  const { error } = await sb.from("cm_ritme").update(ritme).eq("id", 1);
  if (error) redirect(terug(`fout=${foutSleutel(error)}`, "ritme"));
  ververs();
  redirect(terug("opgeslagen=overleg-ritme", "ritme"));
}

/* ---------- agenda ---------- */

export async function agendapuntInbrengen(formData: FormData) {
  const { sb } = await requirePerm("overleg");
  const overleg = String(formData.get("overleg_id") || "");
  const punt = leesAgendapunt(formData);
  const voorVolgend = formData.get("voor_volgend") === "on";
  if (!UUID.test(overleg)) redirect(terug("fout=opslaan", "agenda"));
  if ("fout" in punt) redirect(terug(`fout=${punt.fout}`, "agenda"));
  const { error } = await sb.from("cm_agendapunten").insert({ overleg_id: overleg, ...punt, voor_volgend: voorVolgend, sort: 100 });
  if (error) redirect(terug(`fout=${/row-level security|policy/i.test(error.message) ? "overleg-gesloten" : foutSleutel(error)}`, "agenda"));
  ververs();
  redirect(terug(`opgeslagen=${voorVolgend ? "agendapunt-volgend" : "agendapunt"}`, voorVolgend ? "volgend-overleg" : "agenda"));
}

export async function agendapuntWeg(id: string) {
  const { sb } = await requireAdmin();
  if (!UUID.test(id)) redirect(terug("fout=opslaan", "agenda"));
  const { data, error } = await sb.from("cm_agendapunten").delete().eq("id", id).select("id");
  if (error || !data?.length) redirect(terug("fout=overleg-niet-van-jou", "agenda"));
  ververs();
  redirect(terug("opgeslagen=agendapunt-weg", "agenda"));
}

/** Tijdens het overleg een punt als besproken markeren: de notulist of het beheer. */
export async function agendapuntBesproken(id: string, besproken: boolean): Promise<ZetUitkomst> {
  const { sb } = await requirePerm("overleg");
  if (!UUID.test(id)) return { ok: false, fout: "Dat lukte niet." };
  const { data, error } = await sb.from("cm_agendapunten").update({ besproken }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, fout: "Alleen de notulist vinkt af wat besproken is." };
  ververs();
  return { ok: true };
}

/**
 * Een ingebracht punt doorzetten naar het volgende overleg (0076), of dat weer
 * terugdraaien: de notulist, wie het punt inbracht, of het beheer (de policies
 * van 0053 en 0054). Bij het afronden komt het als kopie op de nieuwe agenda.
 */
export async function agendapuntDoorzetten(id: string, aan: boolean): Promise<ZetUitkomst> {
  const { sb } = await requirePerm("overleg");
  if (!UUID.test(id)) return { ok: false, fout: "Dat lukte niet." };
  const { data, error } = await sb.from("cm_agendapunten").update({ doorzetten: aan }).eq("id", id).eq("vast", false).eq("voor_volgend", false).select("id");
  if (error) return { ok: false, fout: foutSleutel(error) === "migratie-0076" ? "Nog niet mogelijk: migratie 0076 moet eerst in Supabase worden uitgevoerd." : "Dat lukte niet. Probeer het nog eens." };
  if (!data?.length) return { ok: false, fout: "Doorzetten doet de notulist, of wie het punt inbracht." };
  ververs();
  return { ok: true };
}

/**
 * Wie er bij het overleg is, met één klik bij de check-in (0076): een collega erbij
 * of weer eraf. De notulist of het beheer (policy cm_aanwezigen_notulist uit 0054).
 * De notulist zelf is er altijd bij; wie eraf gaat, neemt de eigen check-in mee.
 */
export async function aanwezigeZetten(overlegId: string, userId: string, aanwezig: boolean): Promise<ZetUitkomst> {
  const { sb } = await requirePerm("overleg");
  if (!UUID.test(overlegId) || !UUID.test(userId)) return { ok: false, fout: "Dat lukte niet." };
  const [{ data: o }, collegas, { data: rijen }, team] = await Promise.all([
    sb.from("cm_overleggen").select("notulist, afgerond_at").eq("id", overlegId).maybeSingle(),
    haalCollegas(sb),
    sb.from("cm_aanwezigen").select("id, user_id, sort").eq("overleg_id", overlegId),
    haalTeam(sb),
  ]);
  const overleg = o as { notulist: string | null; afgerond_at: string | null } | null;
  if (!overleg || overleg.afgerond_at) return { ok: false, fout: "Dit overleg is al afgerond." };
  const collega = collegas.find((c) => c.user_id === userId);
  if (!collega) return { ok: false, fout: "Die collega hoort niet bij het overleg." };
  const bestaand = (rijen as { id: string; user_id: string | null; sort: number }[] | null) || [];
  const rij = bestaand.find((a) => a.user_id === userId);
  const nietToegestaan = { ok: false as const, fout: "Wie er is, houdt de notulist bij." };
  if (aanwezig) {
    if (rij) return { ok: true };
    const sort = Math.max(0, ...bestaand.map((a) => a.sort)) + 1;
    const { error } = await sb.from("cm_aanwezigen").insert({ overleg_id: overlegId, user_id: userId, naam: teamNaam(collega.naam, team), sort });
    if (error) return /row-level security|policy/i.test(error.message) ? nietToegestaan : { ok: false, fout: "Dat lukte niet. Probeer het nog eens." };
  } else {
    if (!rij) return { ok: true };
    if (overleg.notulist === userId) return { ok: false, fout: "De notulist is er altijd bij." };
    const { data, error } = await sb.from("cm_aanwezigen").delete().eq("id", rij.id).select("id");
    if (error) return { ok: false, fout: "Dat lukte niet. Probeer het nog eens." };
    if (!data?.length) return nietToegestaan;
  }
  ververs();
  return { ok: true };
}

/* ---------- actiepunten ---------- */

/** Een actiepunt maken: de notulist van dit overleg of het beheer. */
export async function actiepuntMaken(formData: FormData) {
  const { sb } = await requirePerm("overleg");
  const overleg = String(formData.get("overleg_id") || "");
  const actie = leesActiepunt(formData);
  if (!UUID.test(overleg)) redirect(terug("fout=opslaan", "acties"));
  if ("fout" in actie) redirect(terug(`fout=${actie.fout}`, "acties"));
  const collega = (await haalCollegas(sb)).find((c) => c.user_id === actie.wie);
  if (!collega) redirect(terug("fout=overleg-actie", "acties"));
  const { error } = await sb.from("cm_actiepunten").insert({ overleg_id: overleg, wat: actie.wat, wie: actie.wie, wie_naam: collega.naam, wanneer: actie.wanneer });
  if (error) redirect(terug(`fout=${/row-level security|policy/i.test(error.message) ? "overleg-geen-notulist" : foutSleutel(error)}`, "acties"));
  ververs();
  redirect(terug("opgeslagen=actiepunt", "acties"));
}

/** Gedaan of weer open: de eigen actiepunten, of alles met het recht omzet (cm_actiepunt_zetten in 0053). */
export async function actiepuntZetten(id: string, gedaan: boolean): Promise<ZetUitkomst> {
  const { sb } = await requireAdmin();
  if (!UUID.test(id)) return { ok: false, fout: "Dat lukte niet." };
  const { data, error } = await sb.rpc("cm_actiepunt_zetten", { actie: id, gedaan });
  if (error) return { ok: false, fout: "Dat lukte niet. Probeer het nog eens." };
  if (!data) return { ok: false, fout: "Alleen je eigen actiepunten vink je af." };
  ververs();
  return { ok: true };
}

export async function actiepuntWeg(id: string) {
  const { sb } = await requirePerm("overleg");
  if (!UUID.test(id)) redirect(terug("fout=opslaan", "acties"));
  const { data, error } = await sb.from("cm_actiepunten").delete().eq("id", id).select("id");
  if (error || !data?.length) redirect(terug("fout=overleg-geen-notulist", "acties"));
  ververs();
  redirect(terug("opgeslagen=actiepunt-weg", "acties"));
}
