"use server";
import { headers } from "next/headers";
import { supabasePublic } from "@/lib/supabase/public";
import { notifyContactMessage, notifyApplication, bevestigSollicitatie, notifyOfferte, notifyTerugbel, notifyPartner, notifyBedrijfsarts, mailChecklist, mailReady, notifyChecklist } from "@/lib/mail";
import { checklistPoortwachterPdf } from "@/lib/checklistPdf";
import { offerteHuisstijl } from "@/lib/offerteHuisstijl";
import { normaliseerPartnercode, PARTNER_OMVANG, PARTNER_SOORTEN } from "@/lib/partners";
import { BEDRIJFSARTS_BESCHIKBAARHEID, BEDRIJFSARTS_REGIOS, BEDRIJFSARTS_SITUATIES } from "@/lib/collectief";
import { withinLimit, requestIp, type Throttle } from "@/lib/rateLimit";
import { verifyTurnstile } from "@/lib/turnstile";
import { uploadCv, MAX_CV_BYTES, CV_TYPES } from "@/lib/cvs";
import { cvLezenAan, leesCvUit } from "@/lib/cvLezen";
import { schoonSamenvatting, type CvSamenvatting } from "@/lib/cvSamenvatting";
import { isAanbieder, veiligeFoto } from "@/lib/inloggen";
import { recordConversion } from "@/lib/conversionsDb";
import { pathFromReferer, type ConversionExtra, type ConversionKind } from "@/lib/conversions";
import { isTrackablePath, normalizePath, visitorHash } from "@/lib/analytics";
import { HERKOMST_LABEL, isHerkomst, type Herkomst } from "@/lib/herkomst";
import { geldigEmail, TERUGBEL_MOMENTEN } from "@/lib/formulier";
import { isTaal, type Taal } from "@/lib/taal";
import { woordenboek, type Woordenboek } from "@/lib/woordenboek";
import { intern, metVoorvoegsel, siteVoorSlug } from "@/lib/losseSites";
import { schoonUitkomst } from "@/lib/siteUitkomst";

export type FormState = { ok: boolean; error?: string } | null;

const veld = (fd: FormData, naam: string) => String(fd.get(naam) || "").trim();

/**
 * Waar een aanvraag vandaan kwam (migratie 0047): wat de bezoeker koos bij
 * "hoe heb je ons gevonden" (`herkomst`, een sleutel uit lib/herkomst.ts),
 * wat de browser zag (`bron`, uit BronOnthouden) en de eerste pagina van het
 * bezoek (`landing`). Alle drie mogen ontbreken; het formulier zelf bepaalt
 * of de herkomst verplicht is.
 */
function herkomstUit(fd: FormData): { herkomst: Herkomst | null; bron: string | null; landingspagina: string | null } {
  const h = veld(fd, "herkomst");
  const landing = veld(fd, "landing");
  return {
    herkomst: isHerkomst(h) ? h : null,
    bron: veld(fd, "bron").slice(0, 120) || null,
    landingspagina: landing && isTrackablePath(landing) ? normalizePath(landing).slice(0, 200) : null,
  };
}

/**
 * De daghash van de bezoeker, dezelfde als in page_views (lib/analytics.ts),
 * zodat een aanvraag aan het bezoek te koppelen is. Geen IP in de database;
 * zonder zout geen hash, net als bij de bezoekregistratie.
 */
async function bezoekerHash(): Promise<string | null> {
  const salt = process.env.ANALYTICS_SALT;
  const ip = await requestIp();
  if (!salt || !ip) return null;
  const h = await headers();
  return visitorHash(ip, h.get("user-agent") || "", new Date().toISOString().slice(0, 10), salt);
}

/** De extra kolommen voor de conversie en de kolommen voor het bericht, in één keer. */
async function herkomstVoor(fd: FormData): Promise<{ conversie: ConversionExtra; bericht: Record<string, string>; label: string | null; landingspagina: string | null }> {
  const { herkomst, bron, landingspagina } = herkomstUit(fd);
  const visitor_hash = await bezoekerHash();
  const bericht: Record<string, string> = {};
  if (herkomst) bericht.herkomst = herkomst;
  if (bron) bericht.bron = bron;
  if (landingspagina) bericht.landingspagina = landingspagina;
  if (visitor_hash) bericht.visitor_hash = visitor_hash;
  return {
    conversie: { herkomst, bron, landingspagina, visitor_hash },
    bericht,
    label: herkomst ? HERKOMST_LABEL[herkomst] : null,
    landingspagina,
  };
}

/**
 * De formulieren van de Nederlandse en de Engelse site posten naar dezelfde
 * acties en sturen een veld `taal` mee. Foutmeldingen komen uit het woordenboek
 * van die taal, en de inzending onthoudt de taal (kolom `lang`, migratie 0015),
 * zodat het Postvak IN laat zien dat iemand Engels verwacht.
 */
function taalUit(fd: FormData): Taal {
  const t = fd.get("taal");
  return isTaal(t) ? t : "nl";
}

type Fouten = Woordenboek["formulier"]["fouten"];

/**
 * De poort voor elk formulier, in deze volgorde:
 * 1. honeypot — een bot dat het verborgen veld invult krijgt "gelukt" te zien
 *    en verder niets;
 * 2. limiet per IP en per soort (src/lib/rateLimit.ts);
 * 3. Turnstile, als dat aan staat (src/lib/turnstile.ts).
 * Geeft null terug als de inzending door mag.
 */
// `kind` is de sleutel van de limiet; een conversiesoort of een eigen naam (checklist).
async function poort(fd: FormData, kind: ConversionKind | "checklist", fout: Fouten, perIp?: Throttle): Promise<FormState> {
  if (String(fd.get("website") || "")) return { ok: true };
  if (!(await withinLimit(kind, perIp))) return { ok: false, error: fout.limiet };
  if (!(await verifyTurnstile(veld(fd, "cf-turnstile-response") || null, await requestIp()))) {
    return { ok: false, error: fout.spamcontrole };
  }
  return null;
}

/** De pagina waar het formulier stond, voor de conversiemeting. */
async function paginaPad(): Promise<string> {
  return pathFromReferer((await headers()).get("referer"));
}

type Rij = Record<string, unknown>;

/**
 * Insert met de optionele kolommen uit latere migraties (`lang` uit 0015,
 * `retain_longer` uit 0013, `partner_code` uit 0022), en zonder als een van die kolommen er nog niet is
 * (Postgres 42703 of de schema-cache van PostgREST, PGRST204). Dan gaat die
 * informatie verloren, de inzending niet: een formulier mag nooit stuk zijn
 * omdat één kolom ontbreekt. `nieuwste` zijn de kolommen uit de jongste
 * migratie: die laten we eerst weg, zodat de rest (zoals de toestemming om te
 * bewaren) niet meteen mee verdwijnt.
 */
async function insertMetExtra(tabel: "contact_messages" | "applications", rij: Rij, extra: Rij, nieuwste: string[] = []) {
  const sb = supabasePublic();
  const kolomOntbreekt = (e: { code?: string } | null) => e?.code === "42703" || e?.code === "PGRST204";
  const { error } = await sb.from(tabel).insert({ ...rij, ...extra });
  if (!error) return null;
  if (!kolomOntbreekt(error)) return error;
  if (nieuwste.some((k) => k in extra)) {
    const ouder = Object.fromEntries(Object.entries(extra).filter(([k]) => !nieuwste.includes(k)));
    const { error: zonderNieuwste } = await sb.from(tabel).insert({ ...rij, ...ouder });
    if (!kolomOntbreekt(zonderNieuwste)) return zonderNieuwste;
  }
  const { error: zonder } = await sb.from(tabel).insert(rij);
  return zonder;
}

export async function submitContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const taal = taalUit(formData);
  const fout = woordenboek(taal).formulier.fouten;
  const stop = await poort(formData, "contact", fout);
  if (stop) return stop;
  const name = veld(formData, "name");
  const email = veld(formData, "email");
  const phone = veld(formData, "phone");
  const subject = veld(formData, "subject");
  const message = veld(formData, "message");
  if (!name || !email || !phone || !message) return { ok: false, error: fout.contactVerplicht };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };
  // Het formulier vraagt hoe de bezoeker ons vond (verplicht); een inzending
  // zonder dat veld (een oudere pagina, een ander formulier) gaat gewoon door.
  const h = await herkomstVoor(formData);
  if (formData.has("herkomst") && !h.conversie.herkomst) return { ok: false, error: fout.herkomstVerplicht };

  const error = await insertMetExtra("contact_messages", { name, email, phone, subject, message }, { lang: taal, ...h.bericht }, ["visitor_hash"]);
  if (error) return { ok: false, error: fout.algemeen };
  await Promise.all([
    recordConversion("contact", await paginaPad(), h.conversie),
    notifyContactMessage({ name, email, phone, subject, message, taal, herkomst: h.label, landingspagina: h.landingspagina }),
  ]);
  return { ok: true };
}

/** Sollicitaties: strenger, want hier hangt een bestand aan. */
const SOLLICITATIE_LIMIET: Throttle = { limit: 3, windowSeconds: 60 * 60 };

/** Maakt van een LinkedIn-invoer een nette https-link, of null als het geen LinkedIn-profiel is. */
function linkedinUrl(invoer: string): string | null {
  const ruw = /^https?:\/\//i.test(invoer) ? invoer : `https://${invoer}`;
  try {
    const u = new URL(ruw);
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname) || u.pathname.length < 2) return null;
    return `https://${u.hostname.toLowerCase()}${u.pathname}`.slice(0, 300);
  } catch {
    return null;
  }
}

export async function submitApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const taal = taalUit(formData);
  const fout = woordenboek(taal).formulier.fouten;
  const stop = await poort(formData, "sollicitatie", fout, SOLLICITATIE_LIMIET);
  if (stop) return stop;
  const vacancyId = veld(formData, "vacancy_id");
  const vacancyTitle = veld(formData, "vacancy_title");
  const name = veld(formData, "name");
  const email = veld(formData, "email");
  const phone = veld(formData, "phone");
  const motivation = veld(formData, "motivation");
  // Toestemming om een jaar te bewaren (zie src/lib/retention.ts).
  const retainLonger = formData.get("retain_longer") === "on";
  // Inschrijving op een bezette functiepagina (lib/talentpool.ts, migratie 0067):
  // zonder toestemming om te bewaren kunnen we niemand laten weten dat er plek is.
  const talentpool = formData.get("talentpool") === "1" && Boolean(vacancyId);
  // Waar de kandidaat vandaan kwam (BronOnthouden, migratie 0018).
  const bron = veld(formData, "bron").slice(0, 120);
  // Ingelogd met LinkedIn, Google of Apple (zie src/lib/inloggen.ts), migratie 0020.
  const viaRuw = veld(formData, "via");
  const via = isAanbieder(viaRuw) ? viaRuw : null;
  const foto = via ? veiligeFoto(veld(formData, "foto")) : "";
  if (!name || !email) return { ok: false, error: fout.sollicitatieVerplicht };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };
  if (talentpool && !retainLonger) return { ok: false, error: fout.talentpoolToestemming };
  // LinkedIn-profiel in plaats van (of naast) een cv, migratie 0019.
  const linkedinInvoer = veld(formData, "linkedin");
  const linkedin = linkedinInvoer ? linkedinUrl(linkedinInvoer) : null;
  if (linkedinInvoer && !linkedin) return { ok: false, error: fout.linkedinOngeldig };

  let cvPath: string | null = null;
  const cv = formData.get("cv") as File | null;
  if (cv && cv.size > 0) {
    if (cv.size > MAX_CV_BYTES) return { ok: false, error: fout.cvTeGroot };
    if (!CV_TYPES.includes(cv.type)) return { ok: false, error: fout.cvType };
    cvPath = await uploadCv(cv);
    if (!cvPath) return { ok: false, error: fout.cvUpload };
  }
  // De samenvatting die het formulier bij het kiezen van het cv al ophaalde,
  // of anders nu. Mislukt het uitlezen, dan gaat de sollicitatie gewoon door.
  let samenvatting: CvSamenvatting | null = null;
  try {
    samenvatting = schoonSamenvatting(JSON.parse(veld(formData, "cv_samenvatting") || "null"));
  } catch {
    samenvatting = null;
  }
  if (!samenvatting && cvPath && cv && cvLezenAan()) samenvatting = await leesCvUit(cv);

  const error = await insertMetExtra("applications", {
    vacancy_id: vacancyId || null,
    vacancy_title: vacancyTitle || null,
    name, email,
    phone: phone || null,
    motivation: motivation || null,
    cv_path: cvPath,
  }, { retain_longer: retainLonger, lang: taal, ...(talentpool ? { talentpool } : {}), ...(bron ? { bron } : {}), ...(linkedin ? { linkedin } : {}),
    ...(via ? { aangemeld_via: via } : {}), ...(foto ? { foto } : {}), ...(samenvatting ? { cv_samenvatting: samenvatting } : {}) },
    ["talentpool"]);
  if (error) return { ok: false, error: fout.sollicitatieAlgemeen };
  await Promise.all([
    recordConversion("sollicitatie", await paginaPad()),
    notifyApplication({
      name, email,
      phone: phone || null,
      vacancyTitle: vacancyTitle || null,
      motivation: motivation || null,
      hasCv: Boolean(cvPath),
      linkedin,
      via,
      samenvatting,
      bron: bron || null,
      taal,
      talentpool,
    }),
    bevestigSollicitatie({ to: email, name, vacancyTitle: vacancyTitle || null, taal, talentpool }),
  ]);
  return { ok: true };
}

const PAKKETTEN = ["Casemanagement Compleet", "Verrichtingenbasis", "Maatwerk"];

/**
 * Offerteaanvraag vanaf de tarievenpagina. Komt als bericht in het Postvak IN
 * (geen eigen tabel: het is een lead zoals een contactbericht) en gaat per mail
 * naar sales.
 */
export async function submitOfferte(_prev: FormState, formData: FormData): Promise<FormState> {
  const taal = taalUit(formData);
  const fout = woordenboek(taal).formulier.fouten;
  const stop = await poort(formData, "offerte", fout);
  if (stop) return stop;
  const name = veld(formData, "name");
  const company = veld(formData, "company");
  const email = veld(formData, "email");
  const phone = veld(formData, "phone");
  const extra = veld(formData, "message");
  const employees = Math.round(Number(formData.get("employees")) || 0);
  const gekozen = veld(formData, "pakket");
  const pakket = PAKKETTEN.includes(gekozen) ? gekozen : gekozen.slice(0, 80) || "Onbekend";
  if (!name || !company || !email || !phone || employees < 1) return { ok: false, error: fout.offerteVerplicht };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };
  const h = await herkomstVoor(formData);
  if (formData.has("herkomst") && !h.conversie.herkomst) return { ok: false, error: fout.herkomstVerplicht };

  // De samenvatting is voor het Postvak IN en blijft Nederlands: dat leest het team.
  // Via de aanmeldlink van een partner (lib/partnercode.ts). De database koppelt
  // de code aan een actieve partner (migratie 0022); in de tekst staat hij ook,
  // zodat hij zichtbaar is als die migratie nog niet gedraaid is. Hetzelfde
  // geldt voor de herkomst (0047): in de kolom én in de tekst.
  const partner = normaliseerPartnercode(formData.get("partner"));
  const message = [
    `Aansluiting: ${pakket}`,
    `Bedrijf: ${company}`,
    `Aantal medewerkers: ${employees}`,
    partner ? `Partnercode: ${partner}` : "",
    h.label ? `Gevonden via: ${h.label}` : "",
    extra ? `\n${extra}` : "",
  ].filter(Boolean).join("\n");

  const error = await insertMetExtra("contact_messages", {
    name, email, phone, subject: `Offerteaanvraag: ${pakket}`, message,
  }, { lang: taal, ...(partner ? { partner_code: partner } : {}), ...h.bericht }, ["visitor_hash"]);
  if (error) return { ok: false, error: fout.algemeen };
  await Promise.all([
    recordConversion("offerte", await paginaPad(), h.conversie),
    notifyOfferte({ name, company, email, phone, pakket, employees, message: extra || null, taal, partner, herkomst: h.label, landingspagina: h.landingspagina }),
  ]);
  return { ok: true };
}

/**
 * Terugbelverzoek vanuit de belbalk op de werkgeverspagina's (mobiel). Alleen
 * naam en nummer zijn nodig: hoe minder velden, hoe meer mensen hem invullen.
 * Komt als bericht in het Postvak IN, zodat hij met één klik op de bellijst
 * kan, en gaat per mail naar sales. Het gekozen moment is de Nederlandse waarde
 * uit TERUGBEL_MOMENTEN, ook op de Engelse site: dat leest het team.
 */
export async function submitTerugbel(_prev: FormState, formData: FormData): Promise<FormState> {
  const taal = taalUit(formData);
  const fout = woordenboek(taal).formulier.fouten;
  const stop = await poort(formData, "terugbel", fout);
  if (stop) return stop;
  const name = veld(formData, "name");
  const phone = veld(formData, "phone");
  const company = veld(formData, "company");
  const email = veld(formData, "email");
  const gekozen = veld(formData, "moment");
  const moment = (TERUGBEL_MOMENTEN as readonly string[]).includes(gekozen) ? gekozen : TERUGBEL_MOMENTEN[0];
  if (!name || !phone) return { ok: false, error: fout.terugbelVerplicht };
  if (phone.replace(/\D/g, "").length < 8) return { ok: false, error: fout.telefoonOngeldig };
  if (email && !geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };

  const path = await paginaPad();
  const message = [
    `Wanneer: ${moment}`,
    company ? `Bedrijf: ${company}` : "",
    `Pagina: ${path}`,
  ].filter(Boolean).join("\n");
  // De belbalk vraagt niet hoe iemand ons vond (hoe minder velden, hoe beter);
  // bron en landingspagina gaan wel mee.
  const h = await herkomstVoor(formData);

  const error = await insertMetExtra("contact_messages", {
    name, email, phone, subject: "Terugbelverzoek", message,
  }, { lang: taal, ...h.bericht }, ["visitor_hash"]);
  if (error) return { ok: false, error: fout.terugbelAlgemeen };
  await Promise.all([
    recordConversion("terugbel", path, h.conversie),
    notifyTerugbel({ name, phone, company: company || null, moment, path }),
  ]);
  return { ok: true };
}

/**
 * De checklist poortwachterdossier (/kennis/checklist-poortwachterdossier):
 * naam en e-mail, dan de pdf per mail en meteen als download. De aanvraag
 * komt als bericht in het Postvak IN, zodat een collega kan bellen; een eigen
 * limietsleutel, zodat het contactformulier er geen last van heeft. Geen
 * conversie: de tabel kent alleen de vier aanvraagsoorten (migratie 0047).
 */
export async function submitChecklist(_prev: FormState, formData: FormData): Promise<FormState> {
  const fout = woordenboek("nl").formulier.fouten;
  const stop = await poort(formData, "checklist", fout);
  if (stop) return stop;
  const name = veld(formData, "name");
  const email = veld(formData, "email");
  const company = veld(formData, "company").slice(0, 120);
  if (!name || !email) return { ok: false, error: fout.checklistVerplicht };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };

  const path = await paginaPad();
  const h = await herkomstVoor(formData);
  const message = ["Vraagt de checklist poortwachterdossier aan (pdf per mail).", company ? `Bedrijf: ${company}` : "", `Pagina: ${path}`].filter(Boolean).join("\n");
  const error = await insertMetExtra("contact_messages", { name, email, subject: "Checklist poortwachterdossier", message }, { lang: "nl", ...h.bericht }, ["visitor_hash"]);
  if (error) return { ok: false, error: fout.algemeen };

  // De pdf mailen als dat kan; lukt het niet, dan blijft de download op de pagina.
  let gemaild = false;
  if (mailReady()) {
    try {
      const site = process.env.NEXT_PUBLIC_SITE_URL || "https://react2u.nl";
      const { contact } = await offerteHuisstijl();
      const pdf = await checklistPoortwachterPdf({ contact, site });
      gemaild = (await mailChecklist({ to: email, naam: name, pdf, site })).ok;
    } catch (err) {
      console.error("[checklist] pdf of mail mislukt:", err);
    }
  }
  await notifyChecklist({ name, email, company: company || null, path, gemaild });
  return { ok: true };
}

/**
 * Aanmelding voor het partnerprogramma (/partners). Een kantoor vraagt om een
 * terugbelmoment, dus het telt als terugbelverzoek in de conversies en de
 * limiet (een eigen soort vraagt een migratie van de check op `kind`). In het
 * Postvak IN staat hij als "Partneraanmelding", per mail gaat hij naar sales.
 */
export async function submitPartner(_prev: FormState, formData: FormData): Promise<FormState> {
  const taal = taalUit(formData);
  const fout = woordenboek(taal).formulier.fouten;
  const stop = await poort(formData, "terugbel", fout);
  if (stop) return stop;
  const name = veld(formData, "name");
  const company = veld(formData, "company");
  const email = veld(formData, "email");
  const phone = veld(formData, "phone");
  const gekozen = veld(formData, "soort");
  const soort = (PARTNER_SOORTEN as readonly string[]).includes(gekozen) ? gekozen : "Onbekend";
  const omvangKeuze = veld(formData, "omvang");
  const omvang = (PARTNER_OMVANG as readonly string[]).includes(omvangKeuze) ? omvangKeuze : null;
  if (!name || !company || !email || !phone || !formData.get("privacy")) return { ok: false, error: fout.partnerVerplicht };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };
  if (phone.replace(/\D/g, "").length < 8) return { ok: false, error: fout.telefoonOngeldig };

  const path = await paginaPad();
  const message = [
    `Kantoor: ${company}`,
    `Soort kantoor: ${soort}`,
    omvang ? `Werkgevers in het klantenbestand: ${omvang}` : "",
    "Wil teruggebeld worden over het partnerprogramma.",
  ].filter(Boolean).join("\n");
  const h = await herkomstVoor(formData);

  const error = await insertMetExtra("contact_messages", {
    name, email, phone, subject: `Partneraanmelding: ${company}`, message,
  }, { lang: taal, ...h.bericht }, ["visitor_hash"]);
  if (error) return { ok: false, error: fout.terugbelAlgemeen };
  await Promise.all([
    recordConversion("terugbel", path, h.conversie),
    notifyPartner({ name, company, email, phone, soort, omvang, path }),
  ]);
  return { ok: true };
}

/**
 * Kennismaken als bedrijfsarts (/zelfstandig-bedrijfsarts, lib/collectief.ts).
 * Een zelfstandige bedrijfsarts vraagt om een gesprek over aansluiten bij het
 * collectief; net als de partneraanmelding telt dat als terugbelverzoek in de
 * conversies en de limiet. In het Postvak IN staat hij als "Bedrijfsarts wil
 * kennismaken", per mail gaat hij naar NOTIFY_BEDRIJFSARTS_TO (anders naar
 * het adres van de offertes). Geen BIG-nummer, geen cv: dat komt pas in het gesprek.
 */
export async function submitBedrijfsarts(_prev: FormState, formData: FormData): Promise<FormState> {
  const taal = taalUit(formData);
  const fout = woordenboek(taal).formulier.fouten;
  const stop = await poort(formData, "terugbel", fout);
  if (stop) return stop;
  const name = veld(formData, "name");
  const email = veld(formData, "email");
  const phone = veld(formData, "phone");
  const situatieKeuze = veld(formData, "situatie");
  const situatie = (BEDRIJFSARTS_SITUATIES as readonly string[]).includes(situatieKeuze) ? situatieKeuze : "Onbekend";
  const regioKeuze = veld(formData, "regio");
  const regio = (BEDRIJFSARTS_REGIOS as readonly string[]).includes(regioKeuze) ? regioKeuze : null;
  const beschikbaarKeuze = veld(formData, "beschikbaarheid");
  const beschikbaarheid = (BEDRIJFSARTS_BESCHIKBAARHEID as readonly string[]).includes(beschikbaarKeuze) ? beschikbaarKeuze : null;
  const toelichting = veld(formData, "toelichting").slice(0, 2000);
  // De week uit de planner (components/blocks/collectief/WeekPlanner.tsx), als de arts die meenam.
  const week = veld(formData, "week").slice(0, 200);
  if (!name || !email || !phone || !regio || !formData.get("privacy")) return { ok: false, error: fout.bedrijfsartsVerplicht };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };
  if (phone.replace(/\D/g, "").length < 8) return { ok: false, error: fout.telefoonOngeldig };

  const path = await paginaPad();
  const message = [
    `Situatie: ${situatie}`,
    `Regio: ${regio}`,
    beschikbaarheid ? `Beschikbaarheid: ${beschikbaarheid}` : "",
    week ? `Week uit de planner: ${week}` : "",
    "Wil kennismaken over aansluiten bij het bedrijfsartsencollectief.",
    toelichting ? `\n${toelichting}` : "",
  ].filter(Boolean).join("\n");
  const h = await herkomstVoor(formData);

  const error = await insertMetExtra("contact_messages", {
    name, email, phone, subject: `Bedrijfsarts wil kennismaken: ${name}`, message,
  }, { lang: taal, ...h.bericht }, ["visitor_hash"]);
  if (error) return { ok: false, error: fout.terugbelAlgemeen };
  await Promise.all([
    recordConversion("terugbel", path, h.conversie),
    notifyBedrijfsarts({ name, email, phone, situatie, regio, beschikbaarheid, week: week || null, toelichting: toelichting || null, path }),
  ]);
  return { ok: true };
}

export type CvLezenState = { ok: boolean; gegevens?: CvSamenvatting };

/**
 * Leest een gekozen cv meteen uit, zodat het formulier zich vult voordat de
 * kandidaat op versturen drukt. Zelfde controles als bij het versturen, plus
 * een eigen limiet omdat elke aanroep een AI-verzoek kost.
 */
export async function leesCv(formData: FormData): Promise<CvLezenState> {
  if (!cvLezenAan() || String(formData.get("website") || "")) return { ok: false };
  const cv = formData.get("cv");
  if (!(cv instanceof File) || !cv.size || cv.size > MAX_CV_BYTES || !CV_TYPES.includes(cv.type)) return { ok: false };
  if (!(await withinLimit("cvlezen", { limit: 6, windowSeconds: 60 * 60 }))) return { ok: false };
  const gegevens = await leesCvUit(cv);
  return gegevens ? { ok: true, gegevens } : { ok: false };
}

/* ---------- de vijf losse sites (lib/losseSites.ts) ---------- */

/**
 * Het formulier onderaan een losse site: "Vraag een casemanager" (meekijken)
 * of, op verzuimvragen.nl, "Stel je verzuimvraag". Komt als gewoon bericht in
 * het Postvak IN, met het domein in het onderwerp en als bron, zodat Bezoek
 * en het klantenbord laten zien welke naam iets oplevert.
 *
 * Geen Turnstile: de widget is gebonden aan de domeinen die in Cloudflare
 * staan, en een site die daar (nog) niet in staat, zou elk bericht weigeren.
 * De honeypot en de limiet per IP blijven.
 */
export async function submitSiteVraag(_prev: FormState, formData: FormData): Promise<FormState> {
  const fout = woordenboek("nl").formulier.fouten;
  if (String(formData.get("website") || "")) return { ok: true };
  if (!(await withinLimit("contact"))) return { ok: false, error: fout.limiet };

  const site = siteVoorSlug(veld(formData, "site"));
  if (!site) return { ok: false, error: fout.algemeen };
  const isVraag = site.slug === "verzuimvragen";
  const name = veld(formData, "name").slice(0, 120);
  const email = veld(formData, "email").slice(0, 200);
  const phone = veld(formData, "phone").slice(0, 40);
  const bedrijf = veld(formData, "company").slice(0, 120);
  const vraag = veld(formData, "message").slice(0, 4000);
  if (!name || !email || (isVraag && !vraag)) return { ok: false, error: isVraag ? "Vul je naam, je e-mailadres en je vraag in." : "Vul je naam en je e-mailadres in." };
  if (!geldigEmail(email)) return { ok: false, error: fout.emailOngeldig };

  // Bron en landingspagina: het domein vooraan, het interne pad ervoor.
  const clientBron = veld(formData, "bron");
  formData.set("bron", `${site.host}${clientBron ? ` · ${clientBron}` : ""}`.slice(0, 120));
  formData.set("landing", metVoorvoegsel(intern(site.slug), veld(formData, "landing") || "/"));
  const h = await herkomstVoor(formData);
  if (formData.has("herkomst") && !h.conversie.herkomst) return { ok: false, error: fout.herkomstVerplicht };

  const subject = `${isVraag ? "Verzuimvraag" : site.meekijken.knop} via ${site.host}`;
  // Wat de bezoeker in het hulpmiddel invulde, alleen als het vinkje "Stuur
  // mijn uitkomst mee" aan stond (SiteVraag). Het is invoer uit de browser:
  // gewone tekst, ingekort, en in het bericht duidelijk als zodanig gemerkt.
  const uitkomst = schoonUitkomst(veld(formData, "uitkomst"));
  const message = [
    vraag || "(geen vraag ingevuld)",
    "",
    bedrijf ? `Bedrijf: ${bedrijf}` : null,
    `Via: ${site.host}`,
    ...(uitkomst ? ["", "Door de bezoeker meegestuurd uit het hulpmiddel op de site:", uitkomst] : []),
  ].filter((r): r is string => r !== null).join("\n");

  const error = await insertMetExtra("contact_messages", { name, email, phone: phone || null, subject, message }, { lang: "nl", ...h.bericht });
  if (error) return { ok: false, error: fout.algemeen };
  await Promise.all([
    recordConversion("contact", intern(site.slug), h.conversie),
    notifyContactMessage({ name, email, phone, subject, message, taal: "nl", herkomst: h.label, landingspagina: h.landingspagina }),
  ]);
  return { ok: true };
}
