import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { contractPdf } = await import("./contractPdf");
const { CONTACT_FALLBACK } = await import("./content");
/** Twee certificaten zoals in Instellingen: een dat de site kent (logo), een dat ze niet kent (naam als tekst). */
const CERTIFICATEN = [{ alt: "ISO 9001:2015", href: "https://react2u.nl/certificaten/iso-9001.pdf", image: "" }, { alt: "FD Certificaat", href: "", image: "" }];
const { CONTRACT_STANDAARD, CONTRACT_VERSIE, RESELLER_VERSIE, resellerTekst } = await import("./contractTekst");
const { opdrachtnemerUit } = await import("./contracten");
const { contractMailHtml, contractCodeHtml, contractGetekendHtml, contractChecklistHtml, contractVersieHtml } = await import("./contractMail");
import type { ContractCertificaat, GetekendContract } from "./contracten";

const inhoud: GetekendContract = {
  nummer: "C2026-0001", bedrijf: "Bakkerij Jansen", contactpersoon: "Marieke Jansen",
  opdrachtnemer: opdrachtnemerUit(CONTACT_FALLBACK),
  opdrachtgever: { naam: "Bakkerij Jansen B.V.", adres: "Markt 1", postcode: "5611 AA", plaats: "Eindhoven", kvk: "12345678" },
  offerte_kenmerk: "Offerte 2026-0012 van 3 november 2026", ingangsdatum: "2026-12-01", einddatum: "2027-11-30",
  tekst: CONTRACT_STANDAARD, tekst_versie: CONTRACT_VERSIE, aanvullend: "Het eerste jaar is het open spreekuur gratis.",
  afzender_naam: "Rens van Eyck", afzender_functie: null, afzender_email: "sales@react2u.nl", verstuurd_at: "2026-11-03T10:00:00Z",
  getekend_naam: "Marieke Jansen", getekend_functie: "directeur", getekend_email: "marieke@jansen.test", getekend_plaats: "Eindhoven",
  getekend_at: "2026-11-04T09:12:33Z", handtekening_hash: "a".repeat(64),
  bevestiging: { methode: "e-mailcode", email: "marieke@jansen.test", verstuurd_at: "2026-11-04T09:11:02Z", bevestigd_at: "2026-11-04T09:12:33Z" },
};
const certificaat: ContractCertificaat = {
  ip: "203.0.113.7", agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", aantal_bekeken: 3,
  tijdlijn: [
    { soort: "verstuurd", at: "2026-11-03T10:00:00Z", wie: "marieke@jansen.test" },
    { soort: "bekeken", at: "2026-11-03T12:00:00Z", wie: null },
    { soort: "code", at: "2026-11-04T09:11:02Z", wie: "marieke@jansen.test" },
    { soort: "getekend", at: "2026-11-04T09:12:33Z", wie: "Marieke Jansen" },
  ],
};

describe("contractPdf", () => {
  it("maakt de getekende pdf met certificaat, en het concept met watermerk", async () => {
    const pdf = await contractPdf({ inhoud, hash: "b".repeat(64), handtekening: null, certificaat, contact: CONTACT_FALLBACK, certificaten: CERTIFICATEN, link: "https://react2u.nl/contract/abc" });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toContain("ondertekeningscertificaat");
    // De hele tekst van acht artikelen, de handtekening van de bestuurder, lettertypen en logo.
    expect(pdf.length).toBeGreaterThan(30_000);
    const leeg = { ...inhoud, opdrachtgever: {}, getekend_naam: "", getekend_functie: "", getekend_email: "", getekend_plaats: "", getekend_at: "", bevestiging: undefined };
    const concept = await contractPdf({ inhoud: leeg, hash: "", handtekening: null, certificaat: null, contact: CONTACT_FALLBACK, certificaten: CERTIFICATEN, link: "https://react2u.nl/contract/abc", concept: true });
    expect(concept.toString("latin1")).toContain("arbodienstverlening, concept");
  }, 60_000);
});

describe("een aangepaste tekst (0064)", () => {
  const versie = {
    id: "v1", tekst: `${CONTRACT_STANDAARD}\n\n8.5. Een bepaling die er in een latere versie bij kwam.`, tekst_versie: "maart 2027", hash: "c".repeat(64),
    vanaf: "2027-04-01", toelichting: "De tekst is aangepast aan de nieuwe regeling.\n\nDe looptijd en de tarieven veranderen niet.", aangekondigd_at: "2027-03-01T10:00:00Z",
  };

  it("als pdf: op de getekende kop, zonder handtekeningen en certificaat, met ingangsdatum en kenmerk", async () => {
    const pdf = await contractPdf({ inhoud, hash: "", handtekening: null, certificaat: null, contact: CONTACT_FALLBACK, certificaten: CERTIFICATEN, link: "https://react2u.nl/contract/abc", versie });
    const t = pdf.toString("latin1");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(t).toContain("basiscontract, arbodienstverlening, aangepaste tekst");
    expect(t).not.toContain("ondertekeningscertificaat");
    // De hele tekst van acht artikelen plus 8.5, de lettertypen en het logo; geen handtekening van de bestuurder.
    expect(pdf.length).toBeGreaterThan(30_000);
  }, 60_000);

  it("als mail: de toelichting, het beding, de ingangsdatum en de weg naar bezwaar", () => {
    const html = contractVersieHtml({
      basis: "https://react2u.nl", aanhef: "Marieke", bedrijf: "Bakkerij Jansen", nummer: "C2026-0001", link: "https://react2u.nl/contract/abc",
      versie: "maart 2027", vanaf: "2027-04-01", vorige: "december 2026", toelichting: versie.toelichting, beding: "artikel 8.4",
      getekendOp: "2026-11-04T09:12:33Z", getekendDoor: "Marieke Jansen",
      afzender: { naam: "Rens van Eyck", functie: "Bestuurder", email: "sales@react2u.nl", telefoon: null }, contact: CONTACT_FALLBACK, certificaten: CERTIFICATEN,
    });
    expect(html).toContain("Beste Marieke,");
    expect(html).toContain("De tekst is aangepast aan de nieuwe regeling.");
    expect(html).toContain("Volgens artikel 8.4 van je contract");
    expect(html).toContain("geldt vanaf 1 april 2027");
    expect(html).toContain("vervangt versie december 2026");
    expect(html).toContain("binnen 30 dagen na deze mail schriftelijk weten");
    expect(html).toContain("Aangepaste tekst van basiscontract C2026-0001 voor Bakkerij Jansen");
  });
});

describe("resellerovereenkomst als pdf", () => {
  it("met de partijen, de vergoeding en het certificaat; concept zonder ingangsdatum", async () => {
    const reseller: GetekendContract = {
      ...inhoud, nummer: "C2026-0004", soort: "reseller", bedrijf: "Jouw HR Partner", offerte_kenmerk: null, ingangsdatum: "2026-11-04", einddatum: null,
      opdrachtgever: { naam: "Jouw HR Partner B.V.", adres: "Kerkstraat 1", postcode: "5611 AA", plaats: "Eindhoven", kvk: "12345678", email: "info@jouwhr.test", telefoon: "040 123 45 67" },
      tekst: resellerTekst({ jaarEen: 50, vervolg: 50 }), tekst_versie: RESELLER_VERSIE, aanvullend: null,
    };
    const pdf = await contractPdf({ inhoud: reseller, hash: "b".repeat(64), handtekening: null, certificaat, contact: CONTACT_FALLBACK, certificaten: CERTIFICATEN, link: "https://react2u.nl/contract/abc" });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toContain("resellerovereenkomst, partner, arbodienstverlening, getekend");
    const concept = await contractPdf({
      inhoud: { ...reseller, ingangsdatum: "", opdrachtgever: {}, getekend_naam: "", getekend_functie: "", getekend_email: "", getekend_plaats: "", getekend_at: "", bevestiging: undefined },
      hash: "", handtekening: null, certificaat: null, contact: CONTACT_FALLBACK, certificaten: CERTIFICATEN, link: "https://react2u.nl/contract/abc", concept: true,
    });
    expect(concept.toString("latin1")).toContain("resellerovereenkomst, partner, arbodienstverlening, concept");
  }, 60_000);
});

describe("contractmails", () => {
  const afzender = { naam: "Rens van Eyck", functie: null, email: "sales@react2u.nl", telefoon: "085 620 58 00" };

  it("de mail met het contract: knop, kerngegevens, in het kort, en alles ge-escaped", () => {
    const html = contractMailHtml({
      basis: "https://react2u.nl", aanhef: "Marieke", bedrijf: "Jansen & <Zn>", nummer: "C2026-0001", link: "https://react2u.nl/contract/abc",
      bericht: "Fijn dat we gaan samenwerken!", afzender, feiten: [{ label: "Ingangsdatum", waarde: "1 december 2026" }], kort: ["Looptijd 1 jaar"], certificaten: CERTIFICATEN,
    });
    expect(html).toContain("Bekijk en onderteken het contract");
    expect(html).toContain("https://react2u.nl/contract/abc");
    expect(html).toContain("Jansen &amp; &lt;Zn&gt;");
    expect(html).not.toContain("<Zn>");
    expect(html).toContain("1 december 2026");
    expect(html).toContain("Looptijd 1 jaar");
    expect(html).toContain("Arbowet");
  });

  it("de resellerovereenkomst in zijn eigen woorden", () => {
    const html = contractMailHtml({
      basis: "https://react2u.nl", soort: "reseller", aanhef: "Sanne", bedrijf: "Jouw HR Partner", nummer: "C2026-0004", link: "https://react2u.nl/contract/abc",
      bericht: null, afzender, feiten: [{ label: "Vergoeding", waarde: "50% en 25%" }], kort: ["Vrijblijvend en niet exclusief"], certificaten: CERTIFICATEN,
    });
    expect(html).toContain("Bekijk en onderteken de overeenkomst");
    expect(html).toContain(">Reseller<");
    expect(html).toContain("Overeenkomst arbodienstverlening.");
    expect(html).not.toContain("Arbowet");
    const code = contractCodeHtml({ basis: "https://react2u.nl", soort: "reseller", code: "123456", nummer: "C2026-0004", bedrijf: "Jouw HR Partner", afzender, certificaten: CERTIFICATEN });
    expect(code).toContain("om de resellerovereenkomst voor Jouw HR Partner te ondertekenen.");
    const klaar = contractGetekendHtml({
      basis: "https://react2u.nl", soort: "reseller", naam: "Sanne de Vries", bedrijf: "Jouw HR Partner", nummer: "C2026-0004", link: "https://react2u.nl/contract/abc",
      hash: "c".repeat(64), moment: "4 november 2026 om 10.12 uur", regels: [], afzender, pdf: true, certificaten: CERTIFICATEN,
    });
    expect(klaar).toContain("Welkom als partner.");
    expect(klaar).toContain("de resellerovereenkomst voor Jouw HR Partner");
  });

  it("de checklist arbeidsomstandigheden (0042): het blok in de contractmail, de regel in de bevestiging en de kopie", () => {
    const basis = { basis: "https://react2u.nl", aanhef: "Marieke", bedrijf: "Jansen", nummer: "C2026-0001", link: "https://react2u.nl/contract/abc", bericht: null, afzender, feiten: [], kort: [], certificaten: CERTIFICATEN };
    expect(contractMailHtml({ ...basis, checklist: true })).toContain("Bij dit contract");
    expect(contractMailHtml({ ...basis, checklist: true })).toContain("Als pdf in de bijlage");
    expect(contractMailHtml(basis)).not.toContain("Bij dit contract");
    // Een resellerovereenkomst heeft geen checklist, ook niet als de vlag per ongeluk meekomt.
    expect(contractMailHtml({ ...basis, soort: "reseller", checklist: true })).not.toContain("Checklist arbeidsomstandigheden");
    const b = { basis: "https://react2u.nl", naam: "Marieke Jansen", bedrijf: "Jansen", nummer: "C2026-0001", link: "https://react2u.nl/contract/abc", hash: "c".repeat(64), moment: "4 november 2026 om 10.12 uur", regels: [], afzender, pdf: true, certificaten: CERTIFICATEN };
    expect(contractGetekendHtml({ ...b, checklist: "bijgevoegd" })).toContain("ingevulde Checklist arbeidsomstandigheden zit er ook bij");
    expect(contractGetekendHtml({ ...b, checklist: "open" })).toContain("hoort ook de Checklist arbeidsomstandigheden");
    expect(contractGetekendHtml(b)).not.toContain("Checklist arbeidsomstandigheden");
    const kopie = contractChecklistHtml({
      basis: "https://react2u.nl", aanhef: "Marieke", bedrijf: "Jansen & <Zn>", nummer: "C2026-0001", link: "https://react2u.nl/contract/abc/checklist",
      beantwoord: 3, totaal: 8, opnieuw: false, door: "Marieke Jansen", afzender, pdf: true, certificaten: CERTIFICATEN,
    });
    expect(kopie).toContain("Je checklist is opgeslagen");
    expect(kopie).toContain("3 van 8 onderdelen beantwoord");
    expect(kopie).toContain("Jansen &amp; &lt;Zn&gt;");
    expect(kopie).toContain("https://react2u.nl/contract/abc/checklist");
    expect(contractChecklistHtml({ basis: "https://react2u.nl", aanhef: null, bedrijf: "Jansen", nummer: "C2026-0001", link: "x", beantwoord: 8, totaal: 8, opnieuw: true, door: null, afzender, pdf: false, certificaten: CERTIFICATEN })).toContain("Je checklist is bijgewerkt");
  });

  it("de code en de bevestiging", () => {
    const code = contractCodeHtml({ basis: "https://react2u.nl", code: "123456", nummer: "C2026-0001", bedrijf: "Jansen", afzender, certificaten: CERTIFICATEN });
    expect(code).toContain("123456");
    expect(code).toContain("Een kwartier geldig");
    // Geen punt achter de naam midden in de zin.
    expect(code).toContain("om het basiscontract voor Jansen te ondertekenen.");
    const klaar = contractGetekendHtml({
      basis: "https://react2u.nl", naam: "Marieke Jansen", bedrijf: "Jansen", nummer: "C2026-0001", link: "https://react2u.nl/contract/abc",
      hash: "c".repeat(64), moment: "4 november 2026 om 10.12 uur", regels: [{ label: "Looptijd", waarde: "1 jaar" }], afzender, pdf: true, certificaten: CERTIFICATEN,
    });
    expect(klaar).toContain("Bedankt, Marieke.");
    expect(klaar).toContain("In de bijlage zit het ondertekende contract");
    expect(klaar).toContain("c".repeat(64));
  });
});
