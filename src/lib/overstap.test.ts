import { describe, expect, it } from "vitest";
import { parseDatum } from "./poortwachter";
import { briefAlsTekst, briefAlsWord, dagenTussen, LEGE_BRIEF, maandenTerug, opzegbrief, opzegdatum, overstap, overstapIcs, werkdagOpOfVoor } from "./overstap";

const d = (s: string) => parseDatum(s)!;
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe("opzegdatum", () => {
  it("30 juni met drie maanden is 31 maart (laatste dag blijft laatste dag)", () => {
    expect(iso(opzegdatum(d("2027-06-30"), 3))).toBe("2027-03-31");
  });

  it("31 december met één maand is 30 november", () => {
    expect(iso(maandenTerug(d("2027-12-31"), 1))).toBe("2027-11-30");
  });

  it("een gewone dag blijft dezelfde dag, of de laatste van een kortere maand", () => {
    expect(iso(maandenTerug(d("2027-05-15"), 2))).toBe("2027-03-15");
    expect(iso(maandenTerug(d("2027-05-30"), 3))).toBe("2027-02-28");
    expect(iso(maandenTerug(d("2028-05-29"), 3))).toBe("2028-02-29");
  });

  it("over de jaargrens", () => {
    expect(iso(opzegdatum(d("2027-01-31"), 3))).toBe("2026-10-30"); // 31 oktober 2026 is een zaterdag
  });

  it("valt hij in een weekend, dan de vrijdag ervoor", () => {
    expect(iso(werkdagOpOfVoor(d("2027-01-31")))).toBe("2027-01-29");
    // 31 december 2027 min drie maanden is 30 september 2027 (donderdag): geen verschuiving.
    expect(iso(opzegdatum(d("2027-12-31"), 3))).toBe("2027-09-30");
    // 31 augustus 2027 min twee maanden is 30 juni 2027 (woensdag).
    expect(iso(opzegdatum(d("2027-08-31"), 2))).toBe("2027-06-30");
  });

  it("vooruit rekenen kan ook (de evaluatie na drie maanden)", () => {
    expect(iso(maandenTerug(d("2027-07-01"), -3))).toBe("2027-10-01");
  });
});

describe("de planning", () => {
  const o = overstap(d("2027-06-30"), 3, d("2027-07-01"), d("2026-12-12"));

  it("telt de dagen tot de opzegdatum", () => {
    expect(o.dagenOver).toBe(dagenTussen(d("2026-12-12"), d("2027-03-31")));
    expect(o.dagenOver).toBe(109);
  });

  it("zet zeven stappen op datum, met één harde termijn", () => {
    expect(o.stappen).toHaveLength(7);
    expect(o.stappen.filter((s) => s.hard).map((s) => s.sleutel)).toEqual(["opzeggen"]);
    const bij = Object.fromEntries(o.stappen.map((s) => [s.sleutel, s]));
    expect(bij.behoefte.wanneer).toBe("December 2026");
    expect(bij.vergelijk.wanneer).toBe("Januari 2027");
    expect(bij.opzeggen.wanneer).toBe("Uiterlijk 31 maart 2027");
    expect(iso(bij.dossiers.datum)).toBe("2027-06-03");
    expect(bij.evaluatie.wanneer).toBe("Oktober 2027");
  });

  it("een stap die al voorbij is, staat op Nu", () => {
    const laat = overstap(d("2027-02-28"), 1, d("2027-03-01"), d("2026-12-12"));
    expect(laat.stappen[0].wanneer).toBe("Nu");
    expect(iso(laat.stappen[0].datum)).toBe("2026-12-12");
  });

  it("maakt een geldig agendabestand met een herinnering bij het opzeggen", () => {
    const ics = overstapIcs(o, "https://arbodienstoverstappen.nl");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(7);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270331");
    expect(ics).toContain("TRIGGER:-P7D");
    for (const regel of ics.split("\r\n")) expect(regel.length).toBeLessThanOrEqual(75);
  });

  it("zet op verzoek een hulpregel onder elke stap in de agenda", () => {
    const ontvouwd = (ics: string) => ics.replace(/\r\n[ \t]/g, "");
    expect(ontvouwd(overstapIcs(o, "https://arbodienstoverstappen.nl"))).not.toContain("Hulp bij deze stap");
    const met = overstapIcs(o, "https://arbodienstoverstappen.nl", "Hulp bij deze stap? React2u, 085 620 58 00.");
    expect(ontvouwd(met).split("Hulp bij deze stap? React2u\\, 085 620 58 00.").length - 1).toBe(7);
    for (const regel of met.split("\r\n")) expect(regel.length).toBeLessThanOrEqual(75);
  });
});

describe("de opzegbrief", () => {
  it("zet zonder einddatum en zonder datum van vandaag een invulplek neer, geen voorbeelddatum", () => {
    const tekst = briefAlsTekst(opzegbrief(LEGE_BRIEF, { einde: null, maanden: 2 }, null));
    expect(tekst).toContain("einddatum van [einddatum contract]");
    expect(tekst).toContain("[Plaats], [datum]");
    expect(tekst).toContain("opzegtermijn van twee maanden");
    expect(tekst).not.toMatch(/20\d\d/);
  });
  it("heeft haken waar nog iets in moet", () => {
    const tekst = briefAlsTekst(opzegbrief(LEGE_BRIEF, { einde: d("2027-06-30"), maanden: 3 }, d("2026-12-12")));
    expect(tekst).toContain("[Je bedrijfsnaam]");
    expect(tekst).toContain("[Naam arbodienst]");
    expect(tekst).toContain("op tegen de einddatum van 30 juni 2027, met inachtneming van de opzegtermijn van drie maanden.");
    expect(tekst).toContain("[Plaats], 12 december 2026");
  });

  it("vult in wat er is, en ontsnapt HTML in het Word-bestand", () => {
    const brief = opzegbrief(
      { ...LEGE_BRIEF, bedrijf: "Bakkerij <Jansen> B.V.", arbodienst: "Arbo & Co", contractnummer: "12345", plaats: "Eindhoven", adres: "Markt 1, 5611 AA Eindhoven" },
      { einde: d("2027-06-30"), maanden: 1 },
      d("2026-12-12"),
    );
    const tekst = briefAlsTekst(brief);
    expect(tekst).toContain("tussen Bakkerij <Jansen> B.V. en Arbo & Co, contractnummer 12345, op tegen");
    expect(tekst).toContain("opzegtermijn van één maand");
    expect(tekst).toContain("Markt 1\n5611 AA Eindhoven");
    const word = briefAlsWord(brief);
    expect(word).toContain("Bakkerij &lt;Jansen&gt; B.V.");
    expect(word).toContain("Arbo &amp; Co");
    expect(word).toContain('xmlns:w="urn:schemas-microsoft-com:office:word"');
  });
});
