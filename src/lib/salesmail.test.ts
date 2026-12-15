import { describe, expect, it } from "vitest";
import { interesse } from "./interesse";
import { bedrijfSleutel, type Gesprek, type Klant } from "./klanten";
import type { Signaal, Verkoopcijfers } from "./opvolgen";
import { leesAanvraag, leesVerschuiving, momentTekst, salesmail, salesVenster, voornaamUit, type BerichtKern, type SalesInvoer, type SiteBedrijf } from "./salesmail";

// Vrijdag 11 december 2026, 07:00 in Nederland.
const NU = new Date("2026-12-11T06:00:00Z");
const VANDAAG = "2026-12-11";
const SINDS = "2026-12-10T06:00:00.000Z";

const klant = (bedrijf: string, extra: Partial<Klant> = {}): Klant => ({
  id: `id-${bedrijf}`, bedrijf, sleutel: bedrijfSleutel(bedrijf), status: "lead", contactpersoon: null, email: null, telefoon: null, eigenaar: null, bron: null,
  startdatum: null, offerte_retour: false, contract_retour: false, formulieren_retour: false, koppeling: false, facturatie: false, stand: null,
  volgende_actie: null, volgende_actie_op: null, laatste_contact_op: null, laatste_contact: null, notitie: null, lead_id: null, created_by: null,
  created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", ...extra,
});
const regel = (klant_id: string, soort: Gesprek["soort"], tekst: string, created_at: string, door: string | null = null): Gesprek => ({
  id: `g-${tekst}-${created_at}`, klant_id, soort, op: created_at.slice(0, 10), tekst, door, contact: soort !== "status", bron: null, bron_id: null, bron_gebeurtenis: null, created_at,
});
const bericht = (id: string, subject: string, message: string, extra: Partial<BerichtKern> = {}): BerichtKern => ({
  id, name: "Sanne de Vries", email: "sanne@korenaar.nl", phone: "0612345678", subject, message, created_at: "2026-12-10T14:32:00Z", herkomst: null, partner_code: null, ...extra,
});
const site = (name: string, extra: Partial<SiteBedrijf> = {}): SiteBedrijf => ({
  key: name, name, lastSeen: "2026-12-10T15:00:00Z", views: 6, level: "warm", value: 9, signals: ["bekeek diensten", "recent"], hint: null, ignored: false, sleutel: bedrijfSleutel(name), ...extra,
});
const cijfers: Verkoopcijfers = {
  open: { aantal: 7, bekeken: 3, perMaand: 1250, eenmalig: 0 },
  getekend30: { aantal: 2, perMaand: 640, eenmalig: 95 },
  hitrate: { procent: 40, getekend: 2, afgerond: 5 },
  contracten: { getekend: 3, wacht: 1 },
};
const signaal = (bedrijf: string, label: string, toon: Signaal["toon"]): Signaal => ({
  key: bedrijf, soort: "offerte", id: "o1", bedrijf, contactpersoon: null, telefoon: null, href: "/admin/offertes/o1", reden: "bekeken", label, toon, details: ["gisteren bekeken"], termijn: null, opSite: null, gewicht: 10, at: "2026-12-10T10:00:00Z",
});

describe("het venster", () => {
  it("kijkt op maandag terug tot vrijdagochtend en anders tot gisterochtend", () => {
    expect(salesVenster(new Date("2026-12-14T06:00:00Z"))).toEqual({ sinds: "2026-12-11T06:00:00.000Z", periode: "sinds vrijdagochtend" });
    expect(salesVenster(NU)).toEqual({ sinds: SINDS, periode: "sinds gisterochtend" });
  });

  it("schrijft een moment zoals je het zegt, in Nederlandse tijd", () => {
    expect(momentTekst("2026-12-11T05:40:00Z", NU)).toBe("vandaag 06:40");
    expect(momentTekst("2026-12-10T13:32:00Z", NU)).toBe("gisteren 14:32");
    expect(momentTekst("2026-12-07T15:05:00Z", NU)).toBe("maandag 16:05");
    expect(momentTekst("2026-12-01T09:00:00Z", NU)).toBe("1 dec 10:00");
  });

  it("maakt van een e-mailadres een voornaam", () => {
    expect(voornaamUit("cindy.faro@react2u.nl")).toBe("Cindy");
    expect(voornaamUit("automatisch")).toBe("automatisch");
    expect(voornaamUit(null)).toBeNull();
  });
});

describe("wat er binnenkwam", () => {
  it("leest elk formulier aan zijn onderwerp", () => {
    expect(leesAanvraag({ subject: "Offerteaanvraag: Recover", message: "Aansluiting: Recover\nBedrijf: Bakkerij De Korenaar\nAantal medewerkers: 24" }))
      .toEqual({ soort: "offerte", label: "Vroeg een offerte aan", bedrijf: "Bakkerij De Korenaar", detail: "Recover, 24 medewerkers" });
    expect(leesAanvraag({ subject: "Terugbelverzoek", message: "Wanneer: Morgenochtend\nBedrijf: Groen\nPagina: /contact" }))
      .toEqual({ soort: "terugbel", label: "Wil teruggebeld worden", bedrijf: "Groen", detail: "morgenochtend" });
    expect(leesAanvraag({ subject: "Checklist poortwachterdossier", message: "Vraagt de checklist aan.\nPagina: /kennis" })?.soort).toBe("checklist");
    expect(leesAanvraag({ subject: "Partneraanmelding: Telgen", message: "Kantoor: Telgen Accountants\nSoort kantoor: Accountants- of administratiekantoor" }))
      .toMatchObject({ soort: "partner", bedrijf: "Telgen Accountants" });
    expect(leesAanvraag({ subject: null, message: "Kunnen jullie ook   iets met PAGO?" }))
      .toEqual({ soort: "contact", label: "Stuurde een bericht", bedrijf: null, detail: "“Kunnen jullie ook iets met PAGO?”" });
    // Een ouder onderwerp, zonder dubbele punt: het pakket komt dan uit de tekst.
    expect(leesAanvraag({ subject: "Offerteaanvraag verzuimbegeleiding", message: "Bedrijf: Fietsenmaker Peters\nAantal medewerkers: 12\nAansluiting: Casemanagement Compleet" }))
      .toEqual({ soort: "offerte", label: "Vroeg een offerte aan", bedrijf: "Fietsenmaker Peters", detail: "verzuimbegeleiding, 12 medewerkers" });
  });

  it("laat een bedrijfsarts die wil kennismaken weg: dat is geen lead voor sales", () => {
    expect(leesAanvraag({ subject: "Bedrijfsarts wil kennismaken: Dr. Jansen", message: "…" })).toBeNull();
  });

  it("leest een verschuiving op het bord, met en zonder reden", () => {
    expect(leesVerschuiving("Van offerte uit naar akkoord (offerte 2026-0012 getekend)")).toEqual({ van: "offerte", naar: "akkoord", reden: "offerte 2026-0012 getekend" });
    expect(leesVerschuiving("Van lead naar in gesprek")).toEqual({ van: "lead", naar: "gesprek", reden: null });
    expect(leesVerschuiving("Op het bord gezet als lead")).toBeNull();
  });
});

describe("salesmail", () => {
  const korenaar = klant("Bakkerij De Korenaar B.V.", { status: "akkoord", eigenaar: "Cindy", volgende_actie: "Contract sturen", volgende_actie_op: "2026-12-09" });
  const oost = klant("Zorggroep Oost", { status: "gesprek", volgende_actie: "Kennismaking", volgende_actie_op: VANDAAG });
  const groen = klant("Hoveniersbedrijf Groen", { status: "lead", created_at: "2026-12-10T09:00:00Z", herkomst: "google", eigenaar: "Rens" });
  const bvGroen = klant("Groen Onderhoud B.V.", { status: "lead", hoofd_id: groen.id, created_at: "2026-12-10T09:05:00Z" });
  const klantX = klant("Transport Vlug", { status: "klant" });
  const weg = klant("Weg BV", { status: "inactief" });
  // Door een module meteen als klant aangemaakt (een partner bracht hem aan): geen lead, wel iets dat op het bord gebeurde.
  const molen = klant("Tandartspraktijk Molenstraat", { status: "klant", bron: "partner", herkomst: "partner", created_at: "2026-12-10T13:00:00Z" });
  // Nieuw in het venster en meteen doorgeschoven: telt één keer, in de kolom waar hij nu staat.
  const dam = klant("Installatie Van Dam", { status: "gesprek", created_at: "2026-12-10T08:30:00Z" });
  const invoer: SalesInvoer = {
    klanten: [korenaar, oost, groen, bvGroen, klantX, weg, molen, dam],
    verschoven: [
      regel(korenaar.id, "status", "Van offerte uit naar akkoord (offerte 2026-0012 getekend)", "2026-12-10T16:00:00Z", "automatisch"),
      regel(oost.id, "status", "Van lead naar in gesprek", "2026-12-10T11:00:00Z", "rens@react2u.nl"),
      regel(oost.id, "status", "Van lead naar in gesprek", "2026-12-08T11:00:00Z", "rens@react2u.nl"),
      regel(dam.id, "status", "Van lead naar in gesprek", "2026-12-10T10:00:00Z", "rens@react2u.nl"),
    ],
    klantdeed: [regel(korenaar.id, "systeem", "Offerte 2026-0012 getekend door Sanne", "2026-12-10T16:00:00Z", "klant")],
    signalen: [signaal("Zorggroep Oost", "Offerte bekeken", "warm"), signaal("Ander", "Getekend", "goed")],
    cijfers,
    berichten: [
      bericht("m1", "Terugbelverzoek", "Wanneer: Vanmiddag\nBedrijf: Kapsalon Knip", { created_at: "2026-12-10T12:00:00Z" }),
      bericht("m2", "Offerteaanvraag: Recover", "Aansluiting: Recover\nBedrijf: Bouwbedrijf Stevig\nAantal medewerkers: 40", { herkomst: "google" }),
      bericht("m3", "Bedrijfsarts wil kennismaken: Dr. Jansen", "…"),
      bericht("m0", "Offerteaanvraag: Ready", "Bedrijf: Te Oud", { created_at: "2026-12-09T12:00:00Z" }),
    ],
    nieuweLeads: [
      { id: "l1", source: "belbureau", created_at: "2026-12-10T08:00:00Z" },
      { id: "l2", source: "belbureau", created_at: "2026-12-10T08:00:00Z" },
      { id: "l3", source: "Website", created_at: "2026-12-10T08:00:00Z" },
      { id: "l4", source: "belbureau", created_at: "2026-11-10T08:00:00Z" },
    ],
    bellijst: { beloofd: 3, voorraad: 120 },
    opSite: [
      site("Zorggroep Oost", { value: 12 }),
      site("Metaalwerk Noord", { level: "lauw", value: 5, signals: ["bekeek contact"] }),
      site("Transport Vlug", { value: 20 }),
      site("Uitzendbureau Snel", { hint: "Bekeek alleen vacatures — waarschijnlijk een sollicitant." }),
      site("Koud BV", { level: "koud", value: 2 }),
      site("Oud BV", { lastSeen: "2026-12-01T10:00:00Z" }),
    ],
    vandaag: VANDAAG,
    sinds: SINDS,
    periode: "sinds gisterochtend",
    basis: "https://react2u.nl",
    nu: NU,
  };

  it("vat de dag samen in het onderwerp en de vier getallen", () => {
    const m = salesmail(invoer);
    expect(m.onderwerp).toBe("Stand van zaken vrijdag 11 december: 5 nieuwe leads, 7 offertes open, 1 te laat");
    expect(m.nieuweLeads).toBe(5);
    expect(m.kpis).toEqual([
      { label: "Nieuwe leads", waarde: "5", sub: "2 via de site · 3 op het bord" },
      { label: "Offertes open", waarde: "7", sub: "€1.250 per maand" },
      { label: "Getekend, 30 dagen", waarde: "2", sub: "€640 per maand + €95 eenmalig" },
      { label: "Acties vandaag", waarde: "2", sub: "1 te laat", nadruk: true },
    ]);
    expect(m.preheader).toBe("Bouwbedrijf Stevig: vroeg een offerte aan · Kapsalon Knip: wil teruggebeld worden · Bakkerij De Korenaar B.V. naar akkoord · Tandartspraktijk Molenstraat naar klant · Bakkerij De Korenaar tekende de offerte");
  });

  it("telt werkgevers per kolom, met wat er in het venster bij kwam of af ging", () => {
    const m = salesmail(invoer);
    expect(m.trechter.map((s) => [s.key, s.aantal, s.verschil])).toEqual([
      // Groen en zijn bv zijn één werkgever; de bv telt ook niet mee in het verschil.
      // Van Dam kwam erbij en schoof door: alleen +1 in gesprek, geen -1 in lead.
      ["lead", 1, 0], ["gesprek", 2, 2], ["offerte", 0, -1], ["akkoord", 1, 1], ["inrichten", 0, 0], ["klant", 2, 1],
    ]);
    // Oost schoof van lead naar gesprek (-1) en Groen kwam erbij (+1): per saldo nul in lead.
    expect(m.bordTekst).toBe("6 werkgevers op het bord, 1 inactief");
  });

  it("zet bij een aanvraag wat de afzender die dag nog meer bekeek", () => {
    const dag = (path: string, created_at: string) => ({ path, created_at });
    const m = salesmail({ ...invoer, interesse: { m2: interesse([dag("/verzuimabonnementen", "2026-12-10T11:50:00Z"), dag("/werkgevers#starten", "2026-12-10T11:40:00Z"), dag("/contact", "2026-12-10T12:00:00Z")]), m1: interesse([dag("/contact", "2026-12-10T12:00:00Z")]) } });
    const stevig = m.delen[0].regels.find((r) => r.bedrijf === "Bouwbedrijf Stevig")!;
    expect(stevig.sub).toContain("bekeek ook de prijzen en overstappen · via Google");
    // Alleen het formulier zelf bekeken: dat is geen nieuws bij een verstuurd formulier.
    const knip = m.delen[0].regels.find((r) => r.bedrijf === "Kapsalon Knip")!;
    expect(knip.sub).not.toContain("bekeek");
  });

  it("zet de delen in een vaste volgorde, met de leads bovenaan", () => {
    const m = salesmail(invoer);
    expect(m.delen.map((d) => d.kop)).toEqual(["Nieuwe leads", "Verschoven op het bord", "Wat klanten deden", "Op de site gezien", "Opvolgen volgens de modules", "Te laat en vandaag", "Bellijst"]);
    const leads = m.delen[0].regels;
    expect(leads.map((r) => r.bedrijf)).toEqual(["Bouwbedrijf Stevig", "Kapsalon Knip", "Groen Onderhoud B.V.", "Hoveniersbedrijf Groen", "Installatie Van Dam", "3 nieuwe adressen op de bellijst"]);
    expect(leads[0]).toEqual({
      bedrijf: "Bouwbedrijf Stevig",
      tekst: "Vroeg een offerte aan · Sanne de Vries",
      sub: "Recover, 40 medewerkers · via Google · 0612345678 · gisteren 15:32",
      href: "https://react2u.nl/admin/postvak-in#bericht-m2",
    });
    expect(leads[3]).toMatchObject({ tekst: "Nieuw op het bord, kolom Lead", sub: "via Google · Rens · gisteren 10:00", href: "https://react2u.nl/admin/klantenbord#klant-id-Hoveniersbedrijf Groen" });
    expect(leads[5].tekst).toBe("2 belbureau · 1 Website");
  });

  it("laat zien wat er schoof, nieuwste eerst, en alleen binnen het venster", () => {
    const schuif = salesmail(invoer).delen[1].regels;
    expect(schuif.map((r) => [r.bedrijf, r.tekst, r.sub])).toEqual([
      ["Bakkerij De Korenaar B.V.", "Offerte uit → Akkoord", "offerte 2026-0012 getekend · automatisch · gisteren 17:00"],
      ["Tandartspraktijk Molenstraat", "Nieuw → Klant", "partner · via Partner · gisteren 14:00"],
      ["Zorggroep Oost", "Lead → In gesprek", "Rens · gisteren 12:00"],
      ["Installatie Van Dam", "Lead → In gesprek", "Rens · gisteren 11:00"],
    ]);
  });

  it("noemt op de site alleen warme en lauwe bedrijven die nog geen klant zijn", () => {
    const opSite = salesmail(invoer).delen[3].regels;
    expect(opSite.map((r) => [r.bedrijf, r.tekst])).toEqual([
      ["Zorggroep Oost", "Op de site, staat op het bord in de kolom In gesprek"],
      ["Metaalwerk Noord", "Op de site, nog niet op het bord"],
    ]);
    expect(opSite[1].sub).toBe("lauw · bekeek contact · 6 pagina's · laatst gisteren 16:00");
    expect(opSite[1].href).toBe("https://react2u.nl/admin/bezoek/bedrijven");
  });

  it("toont hooguit acht regels per deel en verwijst voor de rest", () => {
    const veel = Array.from({ length: 11 }, (_, n) => bericht(`x${n}`, "Terugbelverzoek", `Bedrijf: Bedrijf ${n}`));
    const m = salesmail({ ...invoer, berichten: veel, klanten: [], nieuweLeads: [] });
    expect(m.delen[0].regels).toHaveLength(8);
    expect(m.delen[0].meer).toEqual({ tekst: "En nog 3 in het Postvak IN en op het bord", href: "https://react2u.nl/admin/postvak-in" });
  });

  it("gaat ook op een rustige dag, met de stand van het bord", () => {
    const m = salesmail({ ...invoer, verschoven: [], klantdeed: [], signalen: [], berichten: [], nieuweLeads: [], bellijst: null, opSite: [], klanten: [klantX], cijfers: null });
    expect(m.onderwerp).toBe("Stand van zaken vrijdag 11 december: geen nieuwe leads");
    expect(m.delen).toEqual([]);
    expect(m.kpis[1]).toEqual({ label: "Offertes open", waarde: "–", sub: null });
    expect(m.kpis[0].sub).toBe("sinds gisterochtend");
    expect(m.preheader).toBe("Het bord, de leads en wat er opgevolgd moet worden, sinds gisterochtend.");
  });
});
