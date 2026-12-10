import { describe, expect, it } from "vitest";
import {
  FUNCTIEPAGINA_SINDS, TITEL_MAX, einddatumBijOpslaan, functieDatum, functieInZin, functieOmschrijving, functieTitel, isBezet,
  plekOpenGemaild, publicatieDatum, teMailen, wachtenden,
} from "./talentpool";
import type { KandidaatMailLog } from "./kandidaatMail";
import type { Application } from "./types";
import { DESC_MAX, TITLE_MAX } from "./seo";

const NU = new Date("2026-12-10T10:00:00Z");
const dagenGeleden = (n: number) => new Date(NU.getTime() - n * 86400000).toISOString();

type Rij = {
  id: string; talentpool: boolean | null; status: Application["status"]; created_at: string; retain_longer: boolean | null; mails: KandidaatMailLog[] | null;
};
const inschrijving = (over: Partial<Rij> = {}): Rij => ({
  id: "a", talentpool: true, status: "nieuw", created_at: dagenGeleden(10), retain_longer: true, mails: [], ...over,
});
const plekOpen = (at: string): KandidaatMailLog => ({ sjabloon: "plek_open", onderwerp: "Er is weer plek", at, door: "rens@react2u.nl" });

describe("bezette functiepagina: titel en omschrijving", () => {
  it("de titel gaat over de functie, met het merk, zonder 'vervuld'", () => {
    expect(functieTitel("Bedrijfspsycholoog", "nl")).toBe("Bedrijfspsycholoog bij React2u • Talentpool");
    expect(functieTitel(" Casemanager verzuim ", "en")).toBe("Casemanager verzuim at React2u • Talent pool");
    expect(functieTitel("Bedrijfspsycholoog", "nl").toLowerCase()).not.toContain("vervuld");
  });

  it("een lange functie krijgt de korte vorm, zodat ze heel in het zoekresultaat blijft", () => {
    expect(TITEL_MAX).toBe(TITLE_MAX);
    expect(functieTitel("Kwaliteitsfunctionaris / privacy officer", "nl")).toBe("Kwaliteitsfunctionaris / privacy officer • React2u");
    expect(functieTitel("Occupational Physiotherapist / Ergonomist", "en")).toBe("Occupational Physiotherapist / Ergonomist • React2u");
    expect(functieTitel("Bedrijfsfysiotherapeut / ergonoom", "nl")).toBe("Bedrijfsfysiotherapeut / ergonoom bij React2u • Talentpool");
  });

  it("de omschrijving noemt de functie en past in een zoekresultaat", () => {
    const o = functieOmschrijving("Bedrijfspsycholoog", "nl");
    expect(o.startsWith("Bedrijfspsycholoog")).toBe(true);
    expect(o).toContain("bezet");
    // Ook met de langste titels op de site (40 en 39 tekens) binnen de grens van het SEO-overzicht.
    expect(functieOmschrijving("Kwaliteitsfunctionaris / privacy officer", "nl").length).toBeLessThanOrEqual(DESC_MAX);
    expect(functieOmschrijving("Functional Administrator Absence System", "en").length).toBeLessThanOrEqual(DESC_MAX);
  });

  it("midden in een zin een kleine letter, maar een afkorting vooraan blijft", () => {
    expect(functieInZin("Bedrijfspsycholoog")).toBe("bedrijfspsycholoog");
    expect(functieInZin("Casemanager verzuim")).toBe("casemanager verzuim");
    expect(functieInZin("RI&E-adviseur")).toBe("RI&E-adviseur");
    expect(functieInZin("ZZP-casemanager")).toBe("ZZP-casemanager");
    expect(functieInZin("A&O-deskundige")).toBe("A&O-deskundige");
  });

  it("alleen een gesloten vacature is bezet", () => {
    expect(isBezet({ status: "closed" })).toBe(true);
    expect(isBezet({ status: "published" })).toBe(false);
    expect(isBezet({ status: "draft" })).toBe(false);
  });
});

describe("sitemap: een nieuwe lastmod voor functiepagina's", () => {
  it("minstens de dag dat de functiepagina's kwamen", () => {
    expect(functieDatum({ updated_at: "2026-11-23T09:00:00Z" }).toISOString()).toBe(new Date(FUNCTIEPAGINA_SINDS).toISOString());
  });
  it("een latere wijziging telt", () => {
    expect(functieDatum({ updated_at: "2027-01-05T09:00:00Z" }).toISOString()).toBe("2027-01-05T09:00:00.000Z");
  });
});

describe("heropenen: een nieuwe datePosted en een echte validThrough", () => {
  it("de eerste publicatie zet de datum", () => {
    expect(publicatieDatum(null, "published", NU)).toBe(NU.toISOString());
    expect(publicatieDatum({ status: "draft", published_at: null }, "published", NU)).toBe(NU.toISOString());
  });
  it("opnieuw opslaan van een open vacature houdt de datum", () => {
    expect(publicatieDatum({ status: "published", published_at: "2026-10-21T08:00:00Z" }, "published", NU)).toBe("2026-10-21T08:00:00Z");
  });
  it("van bezet naar open is een nieuwe vacature voor Google for Jobs", () => {
    expect(publicatieDatum({ status: "closed", published_at: "2026-10-21T08:00:00Z" }, "published", NU)).toBe(NU.toISOString());
  });
  it("sluiten of een concept laat de datum staan", () => {
    expect(publicatieDatum({ status: "published", published_at: "2026-10-21T08:00:00Z" }, "closed", NU)).toBe("2026-10-21T08:00:00Z");
    expect(publicatieDatum(null, "draft", NU)).toBeNull();
  });

  it("een verlopen einddatum vervalt bij heropenen, zodat de vacature 90 dagen geldt", () => {
    expect(einddatumBijOpslaan("2026-11-30", "published", { status: "closed", published_at: null }, NU)).toBeNull();
  });
  it("een einddatum in de toekomst blijft", () => {
    expect(einddatumBijOpslaan("2027-02-01", "published", { status: "closed", published_at: null }, NU)).toBe("2027-02-01");
  });
  it("buiten heropenen blijft de ingevulde einddatum zoals hij is", () => {
    expect(einddatumBijOpslaan("2026-11-30", "published", { status: "published", published_at: null }, NU)).toBe("2026-11-30");
    expect(einddatumBijOpslaan("2026-11-30", "closed", { status: "published", published_at: null }, NU)).toBe("2026-11-30");
    expect(einddatumBijOpslaan(null, "published", { status: "closed", published_at: null }, NU)).toBeNull();
  });
});

describe("wie er op de plek wacht", () => {
  it("alleen inschrijvingen via de functiepagina", () => {
    const rijen = [inschrijving({ id: "pool" }), inschrijving({ id: "sollicitatie", talentpool: false }), inschrijving({ id: "oud", talentpool: null })];
    expect(wachtenden(rijen, NU).map((a) => a.id)).toEqual(["pool"]);
  });
  it("niet wie al aangenomen of afgewezen is", () => {
    const rijen = [inschrijving({ id: "a", status: "aangenomen" }), inschrijving({ id: "b", status: "afgewezen" }), inschrijving({ id: "c", status: "gebeld" })];
    expect(wachtenden(rijen, NU).map((a) => a.id)).toEqual(["c"]);
  });
  it("niet wie over de bewaartermijn van een jaar is", () => {
    const rijen = [inschrijving({ id: "jong", created_at: dagenGeleden(300) }), inschrijving({ id: "oud", created_at: dagenGeleden(400) })];
    expect(wachtenden(rijen, NU).map((a) => a.id)).toEqual(["jong"]);
  });
});

describe("de plek is weer open: wie we mailen", () => {
  const open = { status: "published" as const, published_at: dagenGeleden(2) };

  it("niemand zolang de plek bezet is", () => {
    expect(teMailen([inschrijving()], { status: "closed", published_at: dagenGeleden(90) }, NU)).toEqual([]);
  });
  it("iedereen die sinds de opening nog niets kreeg", () => {
    const rijen = [inschrijving({ id: "nog" }), inschrijving({ id: "al", mails: [plekOpen(dagenGeleden(1))] })];
    expect(teMailen(rijen, open, NU).map((a) => a.id)).toEqual(["nog"]);
  });
  it("een mail van een eerdere opening telt niet: een tweede keer heropenen mailt opnieuw", () => {
    const rijen = [inschrijving({ id: "vorige-keer", mails: [plekOpen(dagenGeleden(60))] })];
    expect(teMailen(rijen, open, NU).map((a) => a.id)).toEqual(["vorige-keer"]);
  });
  it("andere kandidaatmails tellen niet als bericht over de plek", () => {
    const tussen: KandidaatMailLog = { sjabloon: "tussenbericht", onderwerp: "x", at: dagenGeleden(1), door: "rens@react2u.nl" };
    expect(teMailen([inschrijving({ mails: [tussen] })], open, NU)).toHaveLength(1);
  });
  it("plekOpenGemaild geeft de laatste plek-open-mail sinds de opening", () => {
    const a = { mails: [plekOpen(dagenGeleden(60)), plekOpen(dagenGeleden(1))] };
    expect(plekOpenGemaild(a, open.published_at)).toBe(dagenGeleden(1));
    expect(plekOpenGemaild({ mails: [plekOpen(dagenGeleden(60))] }, open.published_at)).toBeNull();
    expect(plekOpenGemaild({ mails: null }, null)).toBeNull();
  });
});
