/**
 * Koude acquisitie (migratie 0068): de regels achter /admin/acquisitie.
 *
 * Puur, zonder database. Een eigen omgeving naast de bellijst en het
 * klantenbord (Rens, 13 dec 2026: "zodat de normale leads en de Sellbird-leads
 * niet door elkaar gaan"). Pas bij een offerte stapt een lead over.
 */

import { bedrijfSleutel } from "./klanten";

/* ---------- fases ---------- */

export const FASES = [
  { key: "benaderd", label: "Benaderd", kleur: "#8a86b8", uitleg: "Automatisch toegevoegd, nog geen reactie" },
  { key: "gereageerd", label: "Gereageerd", kleur: "#6250d6", uitleg: "Schreef terug" },
  { key: "afspraak", label: "Afspraak", kleur: "#1baf7a", uitleg: "Er staat een afspraak" },
  { key: "offerte", label: "Offerte", kleur: "#eda100", uitleg: "Offerte gemaakt, nu in het gewone traject" },
  { key: "klant", label: "Klant", kleur: "#0a7a4b", uitleg: "Getekend" },
  { key: "afgewezen", label: "Afgewezen", kleur: "#b0b0c0", uitleg: "Geen interesse of afgemeld" },
] as const;

export type Fase = (typeof FASES)[number]["key"];

export function isFase(v: unknown): v is Fase {
  return typeof v === "string" && FASES.some((f) => f.key === v);
}

export function faseLabel(f: string): string {
  return FASES.find((x) => x.key === f)?.label ?? f;
}

/** Hoe ver een fase is. Afgewezen staat erbuiten: dat is een eindpunt, geen stap. */
const RANG: Record<Exclude<Fase, "afgewezen">, number> = { benaderd: 0, gereageerd: 1, afspraak: 2, offerte: 3, klant: 4 };

/**
 * Mag Sellbird een lead zelf van `huidig` naar `doel` zetten?
 *
 * Alleen vooruit, en nooit weg uit afgewezen of klant: wat een collega hier
 * besliste, overschrijft Sellbird niet. Afgewezen mag Sellbird zetten zolang
 * er nog geen offerte is; een offerte loopt in het gewone traject.
 */
export function sellbirdMagNaar(huidig: Fase, doel: Fase): boolean {
  if (huidig === doel) return false;
  if (huidig === "afgewezen" || huidig === "klant") return false;
  if (doel === "afgewezen") return RANG[huidig] < RANG.offerte;
  return RANG[doel] > RANG[huidig];
}

/** Sellbird-fase (sellbird/deals.py, STAGES) naar onze fase. */
export const FASE_UIT_SELLBIRD: Record<string, Fase> = {
  new: "benaderd",
  talking: "gereageerd",
  meeting_booked: "afspraak",
  proposal: "offerte",
  won: "klant",
  lost: "afgewezen",
};

/* ---------- activiteiten ---------- */

export const ACTIVITEIT_SOORTEN = {
  aangemaakt: "Toegevoegd",
  mail_verstuurd: "Mail verstuurd",
  antwoord: "Antwoord",
  afspraak: "Afspraak",
  fasewijziging: "Fasewijziging",
  notitie: "Notitie",
  toegewezen: "Toegewezen",
  afmelding: "Afmelding",
  offerte: "Offerte",
  gewist: "Gewist",
} as const;

export type ActiviteitSoort = keyof typeof ACTIVITEIT_SOORTEN;

/* ---------- reacties ---------- */

/** De intenties die Sellbird aan een antwoord geeft (sellbird/agents/handler.py), in gewone taal. */
export const INTENT_LABELS: Record<string, string> = {
  interested: "geïnteresseerd",
  accepted_offer: "nam het aanbod aan",
  objection: "bezwaar",
  question: "vraag",
  not_interested: "geen interesse",
  ooo: "afwezigheidsmelding",
  wrong_person: "verkeerde persoon",
  unsubscribe: "afgemeld",
  escalate: "vraagt om een mens",
};

/** Een positieve reactie: de lead gaat naar gereageerd en is klaar om toe te wijzen. */
export const POSITIEVE_INTENTS = new Set(["interested", "accepted_offer"]);

/* ---------- de drie borden (0072) ---------- */

/**
 * Elk bedrijf hoort op één bord (Rens, 14 dec 2026): MKB-werkgevers door heel
 * Nederland, de flexbranche, en de partners die klanten doorverwijzen. De
 * webhook leidt het bord af uit de branche die Sellbird meestuurt; het team
 * kan het op de leadpagina veranderen.
 */
export const SEGMENTEN = [
  { key: "mkb", label: "MKB Nederland", uitleg: "Werkgevers met personeel in loondienst, door heel Nederland: logistiek, productie, bouw, horeca, zorg, retail." },
  { key: "flex", label: "Flexbranche", uitleg: "Payrollbedrijven, backoffice-bureaus en grote uitzendbureaus die eigenrisicodrager zijn." },
  { key: "partner", label: "Partnerprogramma", uitleg: "HR-bureaus, accountants, boekhouders en salariskantoren die hun klanten doorverwijzen." },
] as const;

export type Segment = (typeof SEGMENTEN)[number]["key"];

export function isSegment(v: unknown): v is Segment {
  return SEGMENTEN.some((s) => s.key === v);
}

export function segmentLabel(s: string): string {
  return SEGMENTEN.find((x) => x.key === s)?.label ?? s;
}

const FLEX = /uitzend|detacher|payroll|flexbranche|flexbedrijf|backoffice|back-office|employment_agency|staffing|werving|personeelsdienst|interim/i;
const PARTNER = /accountant|administratie|boekhoud|salaris|loonadmin|loonverwerk|hr[- ]?(bureau|advies|dienst)|p&o|personeelsadvies|assurantie|verzekering|insurance|arbeidsjurist|arbeidsrecht/i;

/** Het bord voor een bedrijf, afgeleid uit zijn branche (en als die ontbreekt, zijn naam). */
export function segmentVoor(branche: string | null | undefined, naam?: string | null): Segment {
  const tekst = `${branche || ""} ${naam || ""}`;
  if (FLEX.test(tekst)) return "flex";
  if (PARTNER.test(tekst)) return "partner";
  return "mkb";
}

/**
 * De branche zoals Sellbird hem meestuurt, leesbaar: een OpenStreetMap-categorie
 * ("car_repair") wordt Nederlands, een lange profielzin wordt zijn kern, de rest
 * krijgt een hoofdletter.
 */
const OSM_BRANCHES: Record<string, string> = {
  car_repair: "Garagebedrijf", car: "Autobedrijf", hotel: "Hotel", restaurant: "Restaurant", cafe: "Café", caterer: "Catering",
  garden_centre: "Tuincentrum", supermarket: "Supermarkt", bakery: "Bakkerij", hardware: "Bouwmarkt", doityourself: "Bouwmarkt",
  wholesale: "Groothandel", logistics: "Logistiek", transport: "Transportbedrijf", works: "Productiebedrijf", metal_construction: "Metaalbedrijf",
  builder: "Bouwbedrijf", construction_company: "Aannemer", electrician: "Installatiebedrijf", plumber: "Loodgieter", hvac: "Installatiebedrijf",
  roofer: "Dakdekker", painter: "Schildersbedrijf", gardener: "Hovenier", cleaning: "Schoonmaakbedrijf", employment_agency: "Uitzendbureau",
  accountant: "Accountantskantoor", insurance: "Assurantiekantoor", dentist: "Tandartspraktijk", pharmacy: "Apotheek", childcare: "Kinderopvang",
  kindergarten: "Kinderopvang", nurse: "Thuiszorg", social_facility: "Zorginstelling", nursing_home: "Zorginstelling", clinic: "Zorg", doctors: "Huisartsenpraktijk",
  company: "Bedrijf",
};

export function brancheLabel(industry: string | null | undefined): string | null {
  const b = (industry || "").trim();
  if (!b) return null;
  const osm = OSM_BRANCHES[b.toLowerCase()];
  if (osm) return osm;
  const kern = b.split(" (")[0].split(" met ")[0].trim();
  return (kern[0].toUpperCase() + kern.slice(1)).slice(0, 120);
}

/* ---------- rijen ---------- */

export type Bedrijf = {
  id: string; naam: string; sleutel: string; website: string | null; kvk: string | null; plaats: string | null;
  branche: string | null; segment: Segment; bron: "sellbird" | "import" | "handmatig"; notitie: string | null; created_at: string; updated_at: string;
};

export type Contact = {
  id: string; bedrijf_id: string; naam: string | null; functie: string | null; email: string | null; email_geverifieerd: boolean;
  telefoon: string | null; linkedin_url: string | null; opt_out: boolean; opt_out_at: string | null; sellbird_id: string | null;
  gewist_at: string | null; created_at: string;
};

export type Lead = {
  id: string; bedrijf_id: string; contact_id: string | null; fase: Fase; eigenaar: string | null; eigenaar_email: string | null;
  campagne: string | null; laatst_actief: string; volgende_opvolging: string | null; positief_at: string | null;
  offerte_id: string | null; sellbird_person_id: string | null; bron: string | null; created_at: string; updated_at: string;
};

export type Activiteit = {
  id: string; lead_id: string; soort: ActiviteitSoort; inhoud: string; op: string; bron: "sellbird" | "admin";
  door: string | null; sellbird_event_id: string | null; created_at: string;
  /** Over wie de regel gaat (0073): een antwoord, afmelding of toevoeging van één persoon. Leeg bij een notitie of fasewijziging. */
  contact_id: string | null;
};

/**
 * Een lead is het bedrijf (0073, Rens 14 dec 2026: "samenvoegen"): één kaart
 * met alle contactpersonen erop. `lead.contact_id` is alleen nog het eerste
 * contact; de schermen lezen `contacten`.
 */
export type LeadVolledig = Lead & { bedrijf: Bedrijf | null; contacten: Contact[] };

/* ---------- contacten op de kaart ---------- */

/**
 * De volgorde van contactpersonen op een kaart: wie een naam heeft eerst, dan
 * wie alleen een adres heeft, gewiste contacten achteraan; binnen een groep de
 * oudste eerst (die stond er het eerst).
 */
export function sorteerContacten<C extends Pick<Contact, "naam" | "email" | "gewist_at" | "created_at">>(contacten: C[]): C[] {
  const groep = (c: C) => (c.gewist_at ? 2 : c.naam ? 0 : 1);
  return [...contacten].sort((a, b) => groep(a) - groep(b) || a.created_at.localeCompare(b.created_at));
}

/** Eén regel voor een contact: "Sam de Vries, HR-manager", anders het adres, anders de functie. */
export function contactLabel(c: Pick<Contact, "naam" | "functie" | "email" | "gewist_at">): string {
  if (c.gewist_at) return "gegevens gewist";
  if (c.naam) return `${c.naam}${c.functie ? `, ${c.functie}` : ""}`;
  if (c.email) return c.email;
  return c.functie || "contact zonder naam";
}

/** De naam om in een zin te noemen: de eerste contactpersoon met een naam, anders niets. */
export function eersteNaam(contacten: Pick<Contact, "naam" | "email" | "gewist_at" | "created_at">[]): string | null {
  return sorteerContacten(contacten).find((c) => c.naam && !c.gewist_at)?.naam ?? null;
}

/** Klaar om toe te wijzen: positief gereageerd en nog niemand die hem oppakt. */
export function toeTeWijzen(l: Pick<Lead, "positief_at" | "eigenaar" | "fase">): boolean {
  return Boolean(l.positief_at) && !l.eigenaar && l.fase !== "afgewezen";
}

/** De naam van een collega uit zijn mailadres, voor op een kaart: "rens@react2u.nl" wordt "Rens". */
export function naamUitEmail(email: string | null | undefined): string {
  if (!email) return "";
  const deel = email.split("@")[0].split(/[._-]/)[0] || "";
  return deel ? deel[0].toUpperCase() + deel.slice(1) : "";
}

/* ---------- bedrijf herkennen ---------- */

/**
 * De bedrijfsnaam voor een persoon zonder bedrijf in Sellbird: het domein van
 * zijn mailadres, behalve bij een gewone mailprovider.
 */
const PROVIDERS = new Set(["gmail.com", "hotmail.com", "outlook.com", "live.nl", "live.com", "yahoo.com", "icloud.com", "ziggo.nl", "kpnmail.nl", "hotmail.nl", "outlook.nl"]);

/** De naam voor een persoon zonder bedrijf én zonder bedrijfsdomein. Nooit één bedrijf: elke zo'n persoon krijgt zijn eigen kaart. */
export const ONBEKEND_BEDRIJF = "Onbekend bedrijf";

export function bedrijfsnaamVoor(company: string | null | undefined, email: string | null | undefined): string {
  const naam = (company || "").trim();
  if (naam) return naam.slice(0, 200);
  const domein = (email || "").split("@")[1]?.toLowerCase().trim();
  if (domein && !PROVIDERS.has(domein)) return domein.slice(0, 200);
  return ONBEKEND_BEDRIJF;
}

export { bedrijfSleutel };

/* ---------- export voor `sellbird import` ---------- */

/**
 * De kolommen die `sellbird import` leest (sellbird/importer.py, gelezen op 13
 * dec 2026): alleen `email` is verplicht; voor- en achternaam, functie,
 * bedrijf, telefoon en LinkedIn worden gebruikt als ze er zijn. Website,
 * plaats en branche kent het formaat niet.
 */
export const EXPORT_KOLOMMEN = ["email", "first_name", "last_name", "title", "company", "phone", "linkedin_url"] as const;

export type ExportRij = { email: string | null; naam: string | null; functie: string | null; bedrijf: string; telefoon: string | null; linkedin_url: string | null; opt_out: boolean; gewist: boolean };

/** Eén veld in CSV: tussen aanhalingstekens als dat moet, en nooit als formule te lezen in Excel. */
export function csvVeld(waarde: string | null | undefined): string {
  let s = (waarde ?? "").replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Splitst "Sam van Dijk" in "Sam" en "van Dijk". */
export function splitsNaam(naam: string | null | undefined): [string, string] {
  const s = (naam || "").trim().replace(/\s+/g, " ");
  if (!s) return ["", ""];
  const i = s.indexOf(" ");
  return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + 1)];
}

/**
 * De CSV voor `sellbird import`. Afgemelde en gewiste contacten en rijen
 * zonder geldig e-mailadres gaan er nooit in; een dubbel adres één keer.
 */
export function sellbirdCsv(rijen: ExportRij[]): { csv: string; aantal: number; overgeslagen: number } {
  const regels = [EXPORT_KOLOMMEN.join(",")];
  const gezien = new Set<string>();
  let overgeslagen = 0;
  for (const r of rijen) {
    const email = (r.email || "").trim().toLowerCase();
    if (r.opt_out || r.gewist || !/^[^@\s,;<>]+@[^@\s,;<>]+\.[a-z]{2,63}$/i.test(email) || gezien.has(email)) {
      overgeslagen++;
      continue;
    }
    gezien.add(email);
    const [voor, achter] = splitsNaam(r.naam);
    regels.push([email, voor, achter, r.functie, r.bedrijf, r.telefoon, r.linkedin_url].map(csvVeld).join(","));
  }
  return { csv: regels.join("\n") + "\n", aantal: gezien.size, overgeslagen };
}

/* ---------- cijfers ---------- */

/** De maandag van de ISO-week van een moment, als 2026-12-07 (in Nederlandse tijd). */
export function weekVan(iso: string): string {
  const dag = new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
  const d = new Date(`${dag}T12:00:00Z`);
  const wd = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wd);
  return d.toISOString().slice(0, 10);
}

export type Cijfers = {
  benaderd: number; gereageerd: number; reactiepercentage: number; afspraken: number; offertes: number; klanten: number;
};

export type CijferRij = Cijfers & { key: string };

const leeg = (): Cijfers => ({ benaderd: 0, gereageerd: 0, reactiepercentage: 0, afspraken: 0, offertes: 0, klanten: 0 });

/**
 * De cijfers per week en per campagne, uit de tijdlijn.
 *
 * - benaderd: leads die erbij kwamen (aangemaakt). Sellbird meldt niet wanneer
 *   een mail echt de deur uit gaat; "benaderd" is dus "toegevoegd".
 * - gereageerd: leads met een antwoord (afmeldingen niet meegeteld), elke lead één keer;
 * - afspraken, offertes en klanten: fasewijzigingen naar die fase, of een afspraak in de tijdlijn.
 * Reactiepercentage: gereageerd gedeeld door benaderd, binnen dezelfde groep.
 */
export function cijfers(
  leads: Pick<Lead, "id" | "campagne" | "created_at">[],
  activiteiten: Pick<Activiteit, "lead_id" | "soort" | "inhoud" | "op">[],
  groep: "week" | "campagne"
): CijferRij[] {
  const perLead = new Map(leads.map((l) => [l.id, l]));
  const tel = new Map<string, Cijfers>();
  const gezien = new Map<string, Set<string>>();
  const sleutel = (leadId: string, op: string) => {
    if (groep === "week") return weekVan(op);
    return perLead.get(leadId)?.campagne || "Zonder campagne";
  };
  const plus = (k: string, veld: keyof Omit<Cijfers, "reactiepercentage">, leadId: string) => {
    const s = gezien.get(`${k}|${veld}`) ?? new Set<string>();
    if (s.has(leadId)) return;
    s.add(leadId);
    gezien.set(`${k}|${veld}`, s);
    const c = tel.get(k) ?? leeg();
    c[veld]++;
    tel.set(k, c);
  };
  for (const l of leads) plus(sleutel(l.id, l.created_at), "benaderd", l.id);
  for (const a of activiteiten) {
    if (!perLead.has(a.lead_id)) continue;
    const k = sleutel(a.lead_id, a.op);
    if (a.soort === "antwoord") plus(k, "gereageerd", a.lead_id);
    else if (a.soort === "afspraak") plus(k, "afspraken", a.lead_id);
    else if (a.soort === "offerte") plus(k, "offertes", a.lead_id);
    else if (a.soort === "fasewijziging") {
      const naar = /→ (\w+)/.exec(a.inhoud)?.[1]?.toLowerCase();
      if (naar === "afspraak") plus(k, "afspraken", a.lead_id);
      if (naar === "offerte") plus(k, "offertes", a.lead_id);
      if (naar === "klant") plus(k, "klanten", a.lead_id);
    }
  }
  return [...tel.entries()]
    .map(([key, c]) => ({ key, ...c, reactiepercentage: c.benaderd ? Math.round((c.gereageerd / c.benaderd) * 100) : 0 }))
    .sort((a, b) => (groep === "week" ? b.key.localeCompare(a.key) : b.benaderd - a.benaderd || a.key.localeCompare(b.key)));
}

/** De regel voor een fasewijziging in de tijdlijn. De cijfers lezen de doelfase terug uit "→ Fase". */
export function faseRegel(van: Fase, naar: Fase, toelichting?: string | null): string {
  return `${faseLabel(van)} → ${faseLabel(naar)}${toelichting ? ` (${toelichting})` : ""}`;
}

/* ---------- lijst importeren ---------- */

/** Wat een rij in een geïmporteerde lijst kan hebben. Alleen `bedrijf` is verplicht. */
export type LijstRij = {
  bedrijf: string; website: string | null; kvk: string | null; plaats: string | null; branche: string | null;
  naam: string | null; functie: string | null; email: string | null; telefoon: string | null;
};

const LIJST_KOLOMMEN: Record<keyof LijstRij, string[]> = {
  bedrijf: ["bedrijf", "bedrijfsnaam", "company", "organisatie", "klant", "naambedrijf"],
  website: ["website", "site", "url", "domein"],
  kvk: ["kvk", "kvknummer", "kvknr", "kamervankoophandel"],
  plaats: ["plaats", "stad", "vestigingsplaats", "city", "woonplaats"],
  branche: ["branche", "sector", "industrie", "industry"],
  naam: ["naam", "contactpersoon", "contact", "name", "volledigenaam"],
  functie: ["functie", "title", "rol", "jobtitle"],
  email: ["email", "e-mail", "emailadres", "mail", "e-mailadres"],
  telefoon: ["telefoon", "tel", "telefoonnummer", "phone", "mobiel"],
};

const kolomSleutel = (s: string) => s.toLowerCase().replace(/[\s_\-.]+/g, "").replace(/^﻿/, "");

/** Splitst CSV-tekst in rijen, met aanhalingstekens en ; of , als scheidingsteken (Excel in het Nederlands gebruikt ;). */
export function csvRijen(tekst: string): string[][] {
  const schoon = tekst.replace(/^﻿/, "");
  const eersteRegel = schoon.split(/\r?\n/, 1)[0] || "";
  const sep = (eersteRegel.match(/;/g)?.length ?? 0) > (eersteRegel.match(/,/g)?.length ?? 0) ? ";" : eersteRegel.includes("\t") && !eersteRegel.includes(",") ? "\t" : ",";
  const rijen: string[][] = [];
  let rij: string[] = [];
  let veld = "";
  let inQuote = false;
  for (let i = 0; i < schoon.length; i++) {
    const c = schoon[i];
    if (inQuote) {
      if (c === '"' && schoon[i + 1] === '"') { veld += '"'; i++; }
      else if (c === '"') inQuote = false;
      else veld += c;
    } else if (c === '"') inQuote = true;
    else if (c === sep) { rij.push(veld); veld = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && schoon[i + 1] === "\n") i++;
      rij.push(veld); veld = "";
      if (rij.some((v) => v.trim())) rijen.push(rij);
      rij = [];
    } else veld += c;
  }
  rij.push(veld);
  if (rij.some((v) => v.trim())) rijen.push(rij);
  return rijen;
}

/** Leest een lijst (CSV met kopregel) in. Geeft de rijen en per overgeslagen rij een zin waarom. */
export function leesLijst(tekst: string, max = 5000): { rijen: LijstRij[]; problemen: string[] } {
  const alle = csvRijen(tekst);
  if (!alle.length) return { rijen: [], problemen: ["Het bestand is leeg."] };
  const kop = alle[0].map(kolomSleutel);
  const index = {} as Record<keyof LijstRij, number>;
  for (const [veld, namen] of Object.entries(LIJST_KOLOMMEN) as [keyof LijstRij, string[]][]) {
    index[veld] = kop.findIndex((k) => namen.map(kolomSleutel).includes(k));
  }
  if (index.bedrijf < 0) return { rijen: [], problemen: ["Geen kolom 'bedrijf'. De eerste regel moet de kolommen noemen, en één heet 'bedrijf'."] };
  const rijen: LijstRij[] = [];
  const problemen: string[] = [];
  const pak = (r: string[], veld: keyof LijstRij, lengte = 200) => {
    const i = index[veld];
    const v = i >= 0 ? (r[i] ?? "").replace(/\s+/g, " ").trim().slice(0, lengte) : "";
    return v || null;
  };
  for (let n = 1; n < alle.length; n++) {
    if (rijen.length >= max) { problemen.push(`Gestopt na ${max} rijen. Splits het bestand en importeer de rest apart.`); break; }
    const r = alle[n];
    const bedrijf = pak(r, "bedrijf");
    if (!bedrijf) { problemen.push(`Rij ${n + 1}: geen bedrijfsnaam.`); continue; }
    let email = pak(r, "email", 254)?.toLowerCase() ?? null;
    if (email && !/^[^@\s,;<>]+@[^@\s,;<>]+\.[a-z]{2,63}$/i.test(email)) { problemen.push(`Rij ${n + 1}: "${email}" is geen e-mailadres, alleen het bedrijf is meegenomen.`); email = null; }
    let kvk = pak(r, "kvk", 20)?.replace(/\D/g, "") ?? null;
    if (kvk && kvk.length !== 8) kvk = null;
    rijen.push({
      bedrijf, website: pak(r, "website"), kvk, plaats: pak(r, "plaats", 120), branche: pak(r, "branche", 120),
      naam: pak(r, "naam"), functie: pak(r, "functie"), email, telefoon: pak(r, "telefoon", 40),
    });
  }
  return { rijen, problemen };
}
