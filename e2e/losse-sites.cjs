// De vijf losse sites (ADR 0009) van begin tot eind, elk op zijn eigen domein:
// <slug>.localhost staat voor <slug>.nl (lib/losseSites.ts, siteVoorHost). Per site: de
// voorpagina met eigen titel, canonical en kleur; www en /sites/<slug> sturen door; robots,
// sitemap, llms, pictogrammen en deelafbeelding zijn van de site zelf; react2u-omleidingen
// gelden er niet. Dan elk hulpmiddel in de browser, op telefoon en scherm zonder te brede
// pagina, en het formulier: een bericht komt binnen met de site erbij, met een mail; de
// uitkomst van het hulpmiddel gaat alleen mee als de bezoeker dat aanvinkt. Dan de herinnering
// per mail op twee sites (migratie 0074): aanmelden, bevestigen via de mail, de dagelijkse
// ronde en stoppen. Draaien via e2e/run.mjs.
const { chromium } = require("playwright");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { BASIS, UIT, BEHEERDER, mails, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "losse-sites");
fs.mkdirSync(SHOTS, { recursive: true });
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function totDat(cond, ms = 20000) {
  for (const eind = Date.now() + ms; Date.now() < eind; await wacht(250)) if (await cond()) return true;
  return false;
}

const POORT = new URL(BASIS).port || "80";
const SITES = {
  loonsanctiecheck: { kleur: "#B3121F", h1: "Loop je risico op een loonsanctie? Check je dossier." },
  poortwachterwijzer: { kleur: "#007A6D", h1: "Welke poortwachtertermijn is nu aan de beurt?" },
  verzuimvragen: { kleur: "#C2105E", h1: "Welke vraag over verzuim heb jij?" },
  arbodienstvergelijken: { kleur: "#1C6A93", h1: "Welke arbodienst past bij jouw bedrijf, en wat kost hij echt?" },
  arbodienstoverstappen: { kleur: "#A35700", h1: "Wanneer moet je je arbodienst opzeggen om op tijd over te stappen?" },
};
const url = (slug, pad = "/") => `http://${slug}.localhost:${POORT}${pad}`;
/** De twee sites met een herinnering per mail (lib/siteHerinnering.ts). */
const MET_HERINNERING = ["poortwachterwijzer", "arbodienstoverstappen"];
/** Vandaag in Nederland, zoals de server rekent, en een dag n dagen verder. */
const vandaagNl = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const plus = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Een verzoek met een eigen Host-kop, zoals Vercel het doorgeeft; volgt geen doorverwijzing. */
function haal(host, pad) {
  return new Promise((ok, mis) => {
    const req = http.request({ host: "127.0.0.1", port: POORT, path: pad, headers: { host: `${host}:${POORT}` } }, (res) => {
      const delen = [];
      res.on("data", (d) => delen.push(d));
      res.on("end", () => ok({ status: res.statusCode, kop: res.headers, body: Buffer.concat(delen) }));
    });
    req.on("error", mis);
    req.end();
  });
}
const pngMaat = (b) => (b.length > 24 && b.readUInt32BE(0) === 0x89504e47 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null);

/**
 * Naar een pagina, en wachten tot React de knoppen heeft overgenomen. Niet op "networkidle"
 * alleen: een trage /api/track mag de test niet laten vastlopen.
 */
async function naar(page, adres) {
  await page.goto(adres, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.next), null, { timeout: 30000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
}

let huidige = null;

(async () => {
  stap("Elke site op zijn eigen domein: pagina, doorverwijzingen en eigen bestanden");
  for (const [slug, s] of Object.entries(SITES)) {
    const host = `${slug}.localhost`;
    const voor = await haal(host, "/");
    const html = voor.body.toString();
    check(voor.status === 200, `${slug}: voorpagina 200`);
    check(voor.kop["x-losse-site"] === slug, `${slug}: kop x-losse-site voor de controle in het beheer`);
    // De kop mag een zacht afbreekstreepje krijgen (poortwachter­termijn); de titel en og:title niet.
    check(html.replace(/\u00AD|&shy;/g, "").includes(`>${s.h1}</h1>`), `${slug}: eigen kop`);
    check(html.includes(`rel="canonical" href="https://${slug}.nl"`), `${slug}: canonical naar ${slug}.nl`);
    check(html.includes(s.kleur), `${slug}: eigen kleur`);
    // De familie van react2u.nl: de kop zegt van wie het hulpmiddel is, de voet noemt de andere vier en de weg naar react2u.nl.
    const kop = html.match(/<header[\s\S]*?<\/header>/)?.[0] || "";
    check(/een hulpmiddel van <strong[^>]*>React2u<\/strong>/.test(kop) && kop.includes('href="https://react2u.nl"'), `${slug}: kop zegt van wie het hulpmiddel is, met link naar react2u.nl`);
    // Rust (Rens, 15 december 2026): één regel in de kop, geen telefoonnummer of tweede knop erin.
    check(!kop.includes("tel:") && (kop.match(/href="#vraag"/g) || []).length === 1, `${slug}: kop is één rustige regel met één knop`);
    const voet = html.match(/<footer[\s\S]*?<\/footer>/)?.[0] || "";
    check(voet.includes('href="https://react2u.nl/kennismaken"') && Object.keys(SITES).filter((x) => x !== slug).every((x) => voet.includes(`href="https://${x}.nl"`)), `${slug}: voet met kennismaken op react2u.nl en de andere vier hulpmiddelen`);
    check(!html.includes(">Zo helpt React2u<") && !html.includes("Nog vier hulpmiddelen"), `${slug}: geen extra blokken tussen hulpmiddel en uitleg`);
    check((html.match(/class="[^"]*\bls-donker\b/g) || []).length === 1, `${slug}: één donker vlak op de pagina (het contactblok)`);
    check(!/React2u • Arbodienst|cookie/i.test(html.match(/<title>[^<]*<\/title>/)?.[0] || ""), `${slug}: eigen titel, niet die van react2u.nl`);
    check(!html.includes('id="cookie') && !/Cookie-instellingen/i.test(html), `${slug}: geen cookiemelding`);

    const www = await haal(`www.${host}`, "/privacy?x=1");
    check(www.status === 308 && www.kop.location === `https://${slug}.nl/privacy?x=1`, `${slug}: www stuurt door naar het kale domein (${www.status} ${www.kop.location})`);
    const dubbel = await haal(host, `/sites/${slug}`);
    check(dubbel.status === 308 && new URL(dubbel.kop.location, "http://x").pathname === "/", `${slug}: /sites/${slug} stuurt door naar /`);

    const robots = await haal(host, "/robots.txt");
    check(robots.status === 200 && robots.body.toString().includes(`Sitemap: https://${slug}.nl/sitemap.xml`), `${slug}: eigen robots.txt`);
    const kaart = (await haal(host, "/sitemap.xml")).body.toString();
    check(kaart.includes(`<loc>https://${slug}.nl</loc>`) && kaart.includes(`<loc>https://${slug}.nl/privacy</loc>`) && !kaart.includes("react2u.nl/"), `${slug}: eigen sitemap, zonder react2u-pagina's`);
    const llms = await haal(host, "/llms.txt");
    check(llms.status === 200 && llms.body.toString().startsWith(`# ${slug}.nl`), `${slug}: eigen llms.txt`);
    const svg = await haal(host, "/icon.svg");
    check(svg.status === 200 && /image\/svg\+xml/.test(svg.kop["content-type"]) && svg.body.toString().includes(s.kleur), `${slug}: pictogram in de eigen kleur`);
    for (const [pad, maat] of [["/favicon.ico", 48], ["/apple-icon.png", 180]]) {
      const r = await haal(host, pad);
      const m = pngMaat(r.body);
      check(r.status === 200 && m?.[0] === maat && m?.[1] === maat, `${slug}: ${pad} ${maat}×${maat} (${r.status}, ${m})`);
    }
    const og = await haal(host, "/og.png");
    const om = pngMaat(og.body);
    check(og.status === 200 && om?.[0] === 1200 && om?.[1] === 630, `${slug}: deelafbeelding 1200×630 (${og.status}, ${om})`);
    if (slug === "loonsanctiecheck") fs.writeFileSync(path.join(SHOTS, `${slug}-og.png`), og.body);

    const privacy = await haal(host, "/privacy");
    check(privacy.status === 200, `${slug}: privacypagina`);
    const privacyTekst = privacy.body.toString();
    check(privacyTekst.includes("Stuur mijn uitkomst mee"), `${slug}: privacy noemt dat de uitkomst alleen meegaat als je dat aanvinkt`);
    check(privacyTekst.includes(">De herinnering per mail<") === MET_HERINNERING.includes(slug), `${slug}: privacy ${MET_HERINNERING.includes(slug) ? "legt de herinnering per mail uit" : "noemt geen herinnering per mail"}`);
    const weg = await haal(host, "/bestaat-niet");
    check(weg.status === 404 && weg.body.toString().includes("data-niet-gevonden"), `${slug}: onbekend adres geeft de eigen 404`);
    const oud = await haal(host, "/werkgever/diensten/verzuimbegeleiding");
    check(oud.status === 404, `${slug}: oude react2u-omleiding geldt hier niet (${oud.status})`);
    const ics = await haal(host, "/agenda.ics?datum=2026-10-05");
    if (slug === "poortwachterwijzer") {
      check(ics.status === 200 && ics.body.toString().startsWith("BEGIN:VCALENDAR") && ics.body.toString().includes("react2u.nl"), "poortwachterwijzer: agendabestand met links naar de gids op react2u.nl");
      // Regels van meer dan 75 tekens zijn in het bestand gevouwen; eerst weer aan elkaar.
      const ontvouwd = ics.body.toString().replace(/\r\n[ \t]/g, "");
      const hulpregels = ontvouwd.match(/Hulp bij deze stap\? React2u\\, [^.\\]+\./g) || [];
      check(hulpregels.length === ontvouwd.split("BEGIN:VEVENT").length - 1 && hulpregels.length > 9, `poortwachterwijzer: in elke agenda-afspraak staat waar React2u te bereiken is (${hulpregels.length}, ${hulpregels[0]})`);
      check((await haal(host, "/agenda.ics")).status === 400, "poortwachterwijzer: agenda zonder datum geeft 400");
    } else check(ics.status === 404, `${slug}: geen agendabestand`);
  }
  const react2u = await haal("localhost", "/werkgever/diensten/verzuimbegeleiding");
  check([301, 308].includes(react2u.status), `react2u.nl: dezelfde omleiding werkt daar wel (${react2u.status})`);

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", reducedMotion: "reduce", acceptDownloads: true });
  const page = await ctx.newPage();
  huidige = page;
  const paginafouten = [];
  page.on("pageerror", (e) => paginafouten.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|_vercel\/insights/.test(m.text()) && paginafouten.push(`console: ${m.text()}`));

  stap("Op telefoon en scherm: niets breder dan het scherm");
  for (const slug of Object.keys(SITES)) {
    for (const breedte of [390, 1024, 1440]) {
      // Eerst een lege pagina: anders vraagt de oude pagina bij het verbreden de grotere foto op en breekt
      // de navigatie dat verzoek af. De lokale beeldserver van `next start` laat het gelijke verzoek van de
      // nieuwe pagina dan soms eeuwig wachten (Vercel optimaliseert zelf en heeft dit niet).
      await page.goto("about:blank");
      await page.setViewportSize({ width: breedte, height: 900 });
      await naar(page, url(slug));
      const breed = await page.evaluate(() => document.documentElement.scrollWidth);
      check(breed <= breedte, `${slug} op ${breedte}: ${breed}px breed`);
      if (breedte !== 1024) await page.screenshot({ path: path.join(SHOTS, `${slug}-${breedte}.png`), fullPage: true });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  stap("Het bezoek telt, onder /sites/<slug> en zonder bedrijf");
  // De route zelf telt lokaal niets (geen zout, geen IP, en een headless browser is een bot);
  // hier telt wat de pagina meestuurt.
  const [meting] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/track") && r.method() === "POST", { timeout: 20000 }),
    naar(page, url("verzuimvragen")),
  ]);
  const gemeten = meting.postDataJSON();
  check(gemeten.path === "/sites/verzuimvragen", `bezoek gaat als /sites/verzuimvragen naar de meting (${gemeten.path})`);
  check(gemeten.consent === false, "zonder bedrijfsherkenning (consent: false)");
  check(!(await ctx.cookies()).length, "geen enkele cookie gezet");

  // De kaart schuift 260 ms na een antwoord door; wacht daarop voor de volgende klik.
  const beantwoord = async (kaart, keuzes) => {
    for (let i = 0; i < keuzes.length; i++) {
      await kaart.getByRole("button", { name: keuzes[i], exact: true }).click();
      const verder = i + 1 < keuzes.length ? `Vraag ${i + 2} van` : null;
      await totDat(async () => (verder ? (await kaart.innerText()).includes(verder) : (await kaart.getByRole("region", { name: "Uitkomst" }).count()) > 0), 5000);
    }
  };

  stap("loonsanctiecheck.nl: de check, vraag voor vraag naast het dossier");
  await naar(page, url("loonsanctiecheck"));
  const check1 = page.locator("#hulpmiddel");
  check((await check1.innerText()).includes("Vraag 1 van 12"), "kaart begint bij vraag 1 van 12");
  await beantwoord(check1, Array.from({ length: 12 }, (_, i) => (i < 4 ? "Nee" : "Ja")));
  const uitkomst = check1.getByRole("region", { name: "Uitkomst" });
  check(await totDat(async () => (await uitkomst.count()) > 0, 5000), "na twaalf antwoorden verschijnt de uitkomst");
  check((await uitkomst.innerText()).includes("Wat ontbreekt, zwaarste eerst"), "lijst van wat ontbreekt, zwaarste eerst");
  check(/4 van 12 punten ontbreken/.test(await uitkomst.innerText()), "vier keer nee: 4 van 12 punten ontbreken");
  check(/Verhoogd risico|Hoog risico/.test(await check1.innerText()), "het dossier noemt het risico in woorden");
  check(await check1.getByRole("button", { name: /: ontbreekt\. Naar deze vraag$/ }).count() === 4, "het dossier zet de vier ontbrekende stukken erin");
  await check1.getByRole("button", { name: "Terug naar de vragen" }).click();
  check(await totDat(async () => (await check1.innerText()).includes("Vraag 12 van 12"), 5000), "terug naar de vragen werkt");
  await check1.getByRole("button", { name: /^Probleemanalyse, week 6/ }).click();
  check(await totDat(async () => (await check1.innerText()).includes("Probleemanalyse, vanaf week 6"), 5000), "een stuk in het dossier opent die vraag");
  // Sneltoetsen: J beantwoordt de vraag als het instrument in beeld is. Herladen begint leeg.
  await naar(page, url("loonsanctiecheck"));
  await page.locator("#hulpmiddel").scrollIntoViewIfNeeded();
  await wacht(300);
  await page.keyboard.press("j");
  check(await totDat(async () => (await page.locator("#hulpmiddel").innerText()).includes("1 van 12 beantwoord"), 5000), "sneltoets J beantwoordt de vraag");

  stap("poortwachterwijzer.nl: datum in drie vakken, de 104 weken en alle termijnen");
  await naar(page, url("poortwachterwijzer"));
  const termijnen = page.locator("#termijnen");
  const gids = await termijnen.locator("a", { hasText: "Eerst de stappen lezen" }).getAttribute("href");
  check(/^https:\/\/react2u\.nl\//.test(gids || ""), `gidslink naar react2u.nl (${gids})`);
  check(!(await termijnen.innerText()).includes("okt 2026"), "zonder ziektedag nog geen datums in de lijst");
  const ziektedag = page.locator("#hulpmiddel").getByRole("group", { name: "Eerste ziektedag" });
  await ziektedag.getByLabel("Dag").fill("05");
  await ziektedag.getByLabel("Maand").fill("10");
  await ziektedag.getByLabel("Jaar").fill("2026");
  check(await totDat(async () => (await page.locator("#hulpmiddel", { hasText: "Eerstvolgende termijn" }).count()) > 0, 5000), "kaart noemt de eerstvolgende termijn");
  const agenda = await page.locator('#hulpmiddel a[href^="/agenda.ics"]').getAttribute("href");
  check(agenda === "/agenda.ics?datum=2026-10-05", `agendalink op de eigen site (${agenda})`);
  check((await termijnen.innerText()).includes("okt 2026"), "dezelfde ziektedag geeft de lijst eronder datums");
  check(new URL(page.url()).searchParams.get("datum") === "2026-10-05", "de datum staat in het adres, om te delen");
  await naar(page, url("poortwachterwijzer", "/?datum=2026-10-05"));
  check((await ziektedag.getByLabel("Jaar").inputValue()) === "2026" && (await ziektedag.getByLabel("Dag").inputValue()) === "05", "een gedeeld adres vult de drie vakken");
  await ziektedag.getByLabel("Dag").fill("");
  await ziektedag.getByLabel("Dag").fill("12-01-2026");
  check(await totDat(async () => (await ziektedag.getByLabel("Maand").inputValue()) === "01", 5000), "een hele datum in één vak vult alle drie");

  stap("verzuimvragen.nl: zoeken, het leesvlak, onderwerpen en de lijst");
  await naar(page, url("verzuimvragen"));
  const zoekKaart = page.locator("#hulpmiddel");
  const zoekvak = zoekKaart.getByRole("searchbox");
  await zoekvak.fill("loonsanctie");
  const treffers = zoekKaart.getByRole("list", { name: "Vragen" }).getByRole("button");
  check(await totDat(async () => (await treffers.count()) > 1, 5000), `zoeken in de kaart geeft vragen (${await treffers.count()})`);
  const lezer = zoekKaart.getByRole("article", { name: "Antwoord" }).last();
  const eerste = (await treffers.nth(0).innerText()).split("\n")[0];
  check((await lezer.getByRole("heading").innerText()) === eerste, `het leesvlak toont meteen het antwoord op de eerste treffer (${eerste})`);
  check(/loonsanctie/i.test(eerste + (await lezer.innerText())), "en die gaat over loonsanctie");
  const link = await lezer.locator('a[href*="react2u.nl/"]').first().getAttribute("href");
  check(/^https:\/\/react2u\.nl\/[a-z-]+/.test(link || ""), `antwoord linkt naar de gids op react2u.nl (${link})`);
  const tweede = (await treffers.nth(1).innerText()).split("\n")[0];
  await zoekvak.press("ArrowDown");
  check(await totDat(async () => (await lezer.innerText()).includes(tweede), 5000), "pijltje omlaag in het zoekvak opent de volgende vraag");
  await treffers.nth(0).click();
  check(await totDat(async () => (await treffers.nth(0).getAttribute("aria-current")) === "true", 5000), "klikken kiest een vraag");
  const id = await page.locator("#vragen details").first().getAttribute("id");
  check(/^vv-/.test(id || "") && (await page.locator("#vragen details").count()) >= 12, "alle vragen staan ook als lijst in de HTML, voor zoekmachines");
  const eersteVraag = page.locator("#vragen details").first();
  check(await eersteVraag.locator("p").count() === 0 && await eersteVraag.locator('a[href^="https://react2u.nl/"]').count() === 1, "dicht: alleen de vraag en de link naar de gids, het antwoord staat op react2u.nl");
  await eersteVraag.locator("summary").click();
  check(await totDat(async () => (await eersteVraag.locator("p").count()) === 1, 5000), "opengeklapt: het antwoord verschijnt");
  const telTekst = () => page.locator("#vragen p[aria-live]").innerText();
  await page.getByLabel("Zoek in de vragen").fill("");
  await totDat(async () => /^\d+ vragen/.test(await telTekst()), 5000);
  const alles = await telTekst();
  await page.locator("#vragen").getByRole("button", { name: /^Preventie/ }).click();
  check(await totDat(async () => (await telTekst()) !== alles, 5000), `onderwerp Preventie filtert (${alles} → ${await telTekst()})`);

  stap("arbodienstvergelijken.nl: scorebord, service en kosten");
  await naar(page, url("arbodienstvergelijken"));
  const vk = page.locator("#hulpmiddel");
  await vk.getByLabel("Welke arbodienst heb je nu?").fill("Arbo Een");
  const rijen = vk.getByRole("list", { name: "Negen vragen" }).getByRole("group");
  check((await rijen.count()) === 9, "negen vragen, elk met ja, nee of weet ik niet");
  for (let i = 0; i < 9; i++) await rijen.nth(i).getByRole("button", { name: i % 3 === 1 ? "Nee" : "Ja", exact: true }).click();
  check(await totDat(async () => /6\s*van 9 ja/.test(await vk.innerText()), 5000), "scorebord telt: 6 van 9 ja");
  check(await vk.getByRole("img", { name: "Arbo Een: nee" }).count() === 3, "scorebord zet de drie keer nee naast React2u");
  check(await vk.getByRole("img", { name: "React2u: ja" }).count() === 9, "kolom React2u: eigen antwoorden");
  await rijen.nth(1).getByRole("button", { name: "Nee", exact: true }).click();
  check(await totDat(async () => (await vk.getByRole("img", { name: "Arbo Een: nog niet ingevuld" }).count()) === 1, 5000), "nogmaals klikken haalt het antwoord weg");
  await rijen.nth(1).getByRole("button", { name: "Nee", exact: true }).click();
  const vergelijker = page.locator("#vergelijker");
  check((await vergelijker.getByLabel("Arbodienst 1 (bijvoorbeeld je huidige)").inputValue()) === "Arbo Een", "de vergelijker eronder neemt de naam over");
  check(await vergelijker.getByText(/^6\s*van 9$/).count() > 0 || /6\s*van 9/.test(await vergelijker.innerText()), "en de antwoorden: 6 van 9");
  check(await vergelijker.getByText("€ 4.308").count() > 0, "React2u-kolom rekent met de prijslijst: € 4.308 bij het voorbeeld");
  for (const [regel, bedrag] of [["Abonnement per werknemer per jaar", "40"], ["Casemanager per uur", "150"], ["Bedrijfsarts per uur", "250"], ["Probleemanalyse per stuk", "250"]]) {
    await vergelijker.getByLabel(`${regel}, Arbo Een`).fill(bedrag);
  }
  check(await vergelijker.getByText("€ 4.500").count() > 0, "Arbo Een: 25 × 40 + 10 × 150 + 6 × 250 + 2 × 250 = € 4.500");
  await vergelijker.getByRole("button", { name: "Verberg de kolom React2u" }).click();
  check(await vergelijker.getByText("€ 4.308").count() === 0, "kolom React2u is te verbergen");

  stap("arbodienstoverstappen.nl: datum, stappen en opzegbrief");
  await naar(page, url("arbodienstoverstappen"));
  const brief = page.getByRole("article", { name: "Voorbeeld van de opzegbrief" });
  check((await brief.innerText()).includes("[einddatum contract]"), "zonder einddatum een invulplek in de brief, geen voorbeelddatum");
  check(await page.locator("#stappen").count() === 0, "zonder einddatum nog geen stappen");
  check(await page.locator("#hulpmiddel").getByRole("button", { name: /^31 dec \d{4}$/ }).count() === 2, "kaart biedt de eerstvolgende jaareinden aan");
  const einde = page.locator("#hulpmiddel").getByRole("group", { name: "Einddatum van je contract" });
  await einde.getByLabel("Dag").fill("30");
  await einde.getByLabel("Maand").fill("06");
  await einde.getByLabel("Jaar").fill("2027");
  check(await totDat(async () => (await page.locator("#hulpmiddel", { hasText: "Uiterlijk opzeggen op" }).count()) > 0, 5000), "uiterste opzegdatum verschijnt");
  check((await page.locator("#hulpmiddel").innerText()).includes("31 maart 2027"), "drie maanden voor 30 juni 2027: 31 maart 2027");
  check(/Uiterlijk opzeggen\s*31 mrt 2027/.test(await page.locator("#hulpmiddel dl").innerText()), "de som laat zien hoe die datum ontstaat");
  await page.locator("#hulpmiddel").getByRole("button", { name: "6 maanden" }).click();
  check(await totDat(async () => (await page.locator("#hulpmiddel").innerText()).includes("31 december 2026"), 5000), "opzegtermijn 6 maanden: 31 december 2026");
  await page.locator("#hulpmiddel").getByRole("button", { name: "3 maanden" }).click();
  check(await page.locator("#stappen ol > li").count() === 7, "de zeven stappen staan eronder");
  check((await brief.innerText()).includes("einddatum van 30 juni 2027"), "einddatum staat in de brief");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download als Word" }).click()]);
  check(download.suggestedFilename() === "opzegging-arbodienst.doc", `brief als Word (${download.suggestedFilename()})`);

  stap("Het formulier: een bericht komt binnen met de site erbij");
  const email = "werkgever.losse-site@test.local";
  sql(`delete from public.contact_messages where email = '${email}'`);
  const voorMails = mails().length;
  await naar(page, url("loonsanctiecheck"));
  const vraag = page.locator("#vraag form");
  await vraag.getByLabel("Naam").fill("Willem Werkgever");
  await vraag.getByLabel("Bedrijf (optioneel)").fill("Bouwbedrijf Test");
  await vraag.getByLabel("E-mailadres").fill(email);
  await vraag.getByLabel("Waar kunnen we mee helpen? (optioneel)").fill("Het plan van aanpak is niet bijgesteld.");
  await vraag.getByLabel("Hoe kwam je hier?").selectOption("google");
  await vraag.getByRole("button", { name: "Vraag een casemanager" }).click();
  check(await page.getByRole("status").filter({ hasText: "Je bericht is binnen" }).count() > 0 || (await totDat(async () => (await page.getByText("Je bericht is binnen").count()) > 0, 10000)), "bevestiging op de pagina");
  const rij = sql(`select subject || ' | ' || message from public.contact_messages where email = '${email}'`);
  check(rij.includes("via loonsanctiecheck.nl"), `onderwerp noemt de site (${rij.split(" | ")[0]})`);
  check(rij.includes("Bouwbedrijf Test") && rij.includes("plan van aanpak"), "bedrijf en bericht staan erin");
  check(await totDat(() => mails().length > voorMails, 15000), "melding gaat per mail naar het team");
  const mail = mails().slice(voorMails).find((m) => JSON.stringify(m).includes("Willem Werkgever"));
  check(Boolean(mail), "mail gaat over dit bericht");
  const conversie = Number(sql("select count(*) from public.conversions where path = '/sites/loonsanctiecheck' and kind = 'contact'") || 0);
  check(conversie > 0, "telt als contact op /sites/loonsanctiecheck");
  check(!rij.includes("meegestuurd uit het hulpmiddel"), "zonder ingevulde check gaat er geen uitkomst mee");

  stap("Het formulier: de uitkomst gaat alleen mee als de bezoeker dat aanvinkt");
  const email2 = "werkgever.uitkomst@test.local";
  sql(`delete from public.contact_messages where email = '${email2}'`);
  await naar(page, url("loonsanctiecheck"));
  const vink = page.locator("#vraag").getByRole("checkbox", { name: /Stuur mijn uitkomst mee/ });
  check((await vink.count()) === 0, "zonder ingevulde check is er niets mee te sturen");
  await beantwoord(page.locator("#hulpmiddel"), Array.from({ length: 12 }, (_, i) => (i < 4 ? "Nee" : "Ja")));
  check(await totDat(async () => (await vink.count()) === 1, 5000), "na de check staat het vinkje bij het formulier");
  check(!(await vink.isChecked()) && (await page.locator('#vraag input[name="uitkomst"]').count()) === 0, "het vinkje staat uit: er gaat niets mee");
  const samenvatting = (await page.locator("#vraag form").innerText()).replace(/\s+/g, " ");
  check(/risico, 12 van 12 vragen beantwoord/.test(samenvatting) && samenvatting.includes("Ontbreekt:"), "de bezoeker ziet precies wat er mee zou gaan");
  await vink.check({ force: true });
  check((await page.locator('#vraag input[name="uitkomst"]').count()) === 1, "aangevinkt: de samenvatting gaat mee");
  await page.locator("#vraag").screenshot({ path: path.join(SHOTS, "formulier-uitkomst-mee.png") });
  const vraag2 = page.locator("#vraag form");
  await vraag2.getByLabel("Naam").fill("Ursula Uitkomst");
  await vraag2.getByLabel("E-mailadres").fill(email2);
  await vraag2.getByLabel("Hoe kwam je hier?").selectOption("google");
  await vraag2.getByRole("button", { name: "Vraag een casemanager" }).click();
  check(await totDat(async () => (await page.getByText("Je uitkomst is meegestuurd").count()) > 0, 10000), "bevestiging zegt dat de uitkomst mee is");
  const rij2 = sql(`select message from public.contact_messages where email = '${email2}'`);
  check(rij2.includes("Door de bezoeker meegestuurd uit het hulpmiddel op de site:"), "het bericht zegt dat de bezoeker dit zelf meestuurde");
  check(/risico, 12 van 12 vragen beantwoord/.test(rij2) && /Ontbreekt: .+/.test(rij2), `met het risico en wat ontbreekt (${rij2.split("\n").slice(-3).join(" / ")})`);
  check(rij2.includes("Via: loonsanctiecheck.nl"), "en van welke site");

  stap("Herinnering per mail: aanmelden op poortwachterwijzer.nl, bevestigen via de mail");
  const hAdres = "Herinnering.Losse-Site@test.local";
  const hKlein = hAdres.toLowerCase();
  sql(`delete from public.site_herinneringen where email = '${hKlein}'`);
  const vandaag = vandaagNl();
  // Eerste ziektedag 38 dagen terug: de probleemanalyse (dag 42) valt over drie dagen, binnen de week.
  const ziek = plus(vandaag, -38);
  const aan = (m) => (m.to || []).some((t) => String(t).toLowerCase() === hKlein);
  const kop1 = () => page.getByRole("heading", { level: 1 }).innerText();
  const ronde = (q = "") => page.request.get(`${BASIS}/api/cron/herinneringen${q}`, { headers: { authorization: "Bearer e2e-cron-geheim" } });
  check((await page.request.get(`${BASIS}/api/cron/herinneringen`)).status() === 401, "de dagelijkse ronde zonder geheim: 401");

  await naar(page, url("poortwachterwijzer"));
  const blok = page.locator("#herinnering");
  check(await blok.getByRole("button", { name: "Zet aan" }).isDisabled(), "zonder ziektedag valt er niets aan te zetten");
  await naar(page, url("poortwachterwijzer", `/?datum=${ziek}`));
  check(await totDat(async () => /Er komen nog \d+ termijnen, dus \d+ korte mails/.test(await blok.innerText()), 5000), "met een ziektedag zegt het blok hoeveel mails er komen");
  check((await blok.innerText()).includes("We bewaren alleen je e-mailadres en de eerste ziektedag"), "en wat er bewaard wordt");
  await blok.screenshot({ path: path.join(SHOTS, "herinnering-blok.png") });
  let voorH = mails().length;
  await blok.getByLabel("E-mailadres").fill(hAdres);
  await blok.getByRole("button", { name: "Zet aan" }).click();
  check(await totDat(async () => (await blok.getByText("Kijk in je mail").count()) > 0, 15000), "na het aanmelden: kijk in je mail");
  await blok.screenshot({ path: path.join(SHOTS, "herinnering-blok-verstuurd.png") });
  await blok.getByRole("button", { name: "Nog een ziektedag aanmelden" }).click();
  check(await totDat(async () => (await blok.getByLabel("E-mailadres").count()) === 1 && (await blok.getByLabel("E-mailadres").inputValue()) === "", 5000), "nog een ziektedag aanmelden geeft het lege formulier terug");
  const stand = (site) => sql(`select email || '|' || datum || '|' || case when bevestigd_at is null then 'wacht' else 'aan' end || '|' || eindigt_op || '|' || array_to_string(verstuurd, ',') from public.site_herinneringen where site = '${site}' and email = '${hKlein}'`);
  check(stand("poortwachterwijzer") === `${hKlein}|${ziek}|wacht|${plus(ziek, 727)}|`, `de aanmelding wacht op de bevestiging, met het adres in kleine letters (${stand("poortwachterwijzer")})`);
  await totDat(() => mails().slice(voorH).some(aan), 15000);
  const bevestigMail = mails().slice(voorH).find(aan);
  check(bevestigMail?.subject === "Bevestig je herinnering van poortwachterwijzer.nl", `bevestigingsmail (${bevestigMail?.subject})`);
  const hLink = (bevestigMail?.html || "").match(/href="(http:\/\/poortwachterwijzer\.localhost:\d+\/herinnering\/[a-f0-9]{48})"/)?.[1];
  check(Boolean(hLink), "met een link naar de eigen site");
  check(/Zonder die klik sturen we niets/.test(bevestigMail?.html || "") && !/Stop de herinneringen/.test(bevestigMail?.html || ""), "zonder klik gebeurt er niets");
  check(bevestigMail?.reply_to === "info@test.local" || (bevestigMail?.reply_to || []).includes?.("info@test.local"), `een antwoord komt bij het team uit (${JSON.stringify(bevestigMail?.reply_to)})`);
  fs.writeFileSync(path.join(SHOTS, "mail-herinnering-bevestigen.html"), bevestigMail?.html || "");
  const hToken = (hLink || "").split("/").pop();
  // Een mailprogramma dat links vooraf opent, mag niets aanzetten.
  const vooraf = await haal("poortwachterwijzer.localhost", `/herinnering/${hToken}`);
  check(vooraf.status === 200 && stand("poortwachterwijzer").includes("|wacht|"), "de link alleen openen zet niets aan");
  const droog0 = await (await ronde("?dry=1")).json();
  check(droog0.ok && droog0.kandidaten.length === 0, "niet bevestigd: de dagelijkse ronde stuurt niets");

  await naar(page, hLink);
  check((await kop1()) === "Zet je herinnering aan", "de pagina achter de link vraagt om de klik");
  check(/noindex/.test((await page.locator('meta[name="robots"]').getAttribute("content")) || ""), "en blijft buiten de zoekmachines");
  await page.screenshot({ path: path.join(SHOTS, "herinnering-bevestigen.png"), fullPage: true });
  await page.getByRole("button", { name: "Zet de herinnering aan" }).click();
  check(await totDat(async () => (await kop1()) === "Je herinnering staat aan", 15000), "na de klik staat de herinnering aan");
  check(stand("poortwachterwijzer").includes("|aan|"), "ook in de database");
  const komt = (await page.locator("#inhoud ol").innerText()).replace(/\s+/g, " ");
  check(/Probleemanalyse, uiterlijk .+ mail de eerstvolgende ochtend/.test(komt) && /Plan van aanpak, uiterlijk .+ mail op /.test(komt), "de pagina laat zien welke mails er nog komen");
  await page.screenshot({ path: path.join(SHOTS, "herinnering-aan.png"), fullPage: true });
  await page.goto("about:blank");
  await page.setViewportSize({ width: 390, height: 844 });
  await naar(page, hLink);
  check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, "op een telefoon niet breder dan het scherm");
  await page.screenshot({ path: path.join(SHOTS, "herinnering-aan-390.png"), fullPage: true });
  await page.goto("about:blank");
  await page.setViewportSize({ width: 1440, height: 900 });

  stap("Herinnering per mail: arbodienstoverstappen.nl, en twee keer dezelfde aanmelding");
  // Einddatum zo dat de opzegdatum binnen een week valt: dan gaat er nog één mail, niet twee.
  const eindD = new Date(Date.parse(`${plus(vandaag, 5)}T12:00:00Z`));
  eindD.setUTCMonth(eindD.getUTCMonth() + 3);
  const eindIso = eindD.toISOString().slice(0, 10);
  await naar(page, url("arbodienstoverstappen"));
  const einde2 = page.locator("#hulpmiddel").getByRole("group", { name: "Einddatum van je contract" });
  await einde2.getByLabel("Dag").fill(eindIso.slice(8, 10));
  await einde2.getByLabel("Maand").fill(eindIso.slice(5, 7));
  await einde2.getByLabel("Jaar").fill(eindIso.slice(0, 4));
  const blok2 = page.locator("#herinnering");
  check(await totDat(async () => /^Mail me een maand en een week voor de opzegdatum/.test((await blok2.innerText()).trim()) && (await blok2.innerText()).includes("Eén korte mail"), 5000), `opzegdatum binnen de week: het blok belooft één mail (${(await blok2.innerText()).split("\n")[1]})`);
  await blok2.screenshot({ path: path.join(SHOTS, "herinnering-blok-overstap.png") });
  voorH = mails().length;
  await blok2.getByLabel("E-mailadres").fill(hKlein);
  await blok2.getByRole("button", { name: "Zet aan" }).click();
  check(await totDat(async () => (await blok2.getByText("Kijk in je mail").count()) > 0, 15000), "aanmelden op arbodienstoverstappen.nl");
  await totDat(() => mails().slice(voorH).some(aan), 15000);
  const mailOv = mails().slice(voorH).find(aan);
  check(mailOv?.subject === "Bevestig je herinnering van arbodienstoverstappen.nl", `bevestigingsmail van die site (${mailOv?.subject})`);
  const linkOv = (mailOv?.html || "").match(/href="(http:\/\/arbodienstoverstappen\.localhost:\d+\/herinnering\/[a-f0-9]{48})"/)?.[1];
  // Een link van de ene site werkt niet op de andere.
  await naar(page, url("poortwachterwijzer", `/herinnering/${(linkOv || "").split("/").pop()}`));
  check((await kop1()) === "Deze link werkt niet meer", "de link van de ene site werkt niet op de andere");
  await naar(page, linkOv);
  await page.getByRole("button", { name: "Zet de herinnering aan" }).click();
  check(await totDat(async () => (await kop1()) === "Je herinnering staat aan", 15000), "bevestigd");
  check(stand("arbodienstoverstappen") === `${hKlein}|${eindIso}|aan|${sql(`select eindigt_op from public.site_herinneringen where site = 'arbodienstoverstappen' and email = '${hKlein}'`)}|`, `einddatum en opzegtermijn bewaard (${stand("arbodienstoverstappen")})`);
  check(sql(`select maanden from public.site_herinneringen where site = 'arbodienstoverstappen' and email = '${hKlein}'`) === "3", "met de opzegtermijn van drie maanden");

  voorH = mails().length;
  await naar(page, url("poortwachterwijzer", `/?datum=${ziek}`));
  await blok.getByLabel("E-mailadres").fill(hAdres);
  await blok.getByRole("button", { name: "Zet aan" }).click();
  check(await totDat(async () => (await blok.getByText("Kijk in je mail").count()) > 0, 15000), "dezelfde aanmelding nog een keer geeft hetzelfde antwoord");
  await wacht(1500);
  check(mails().length === voorH && sql(`select count(*) from public.site_herinneringen where email = '${hKlein}'`) === "2", "maar geen tweede mail en geen tweede rij");

  stap("Herinnering per mail: de dagelijkse ronde");
  const droog = await (await ronde("?dry=1")).json();
  const kandidaten = (droog.kandidaten || []).map((k) => `${k.site}:${k.termijn}`).sort().join(" ");
  check(droog.ok && droog.verstuurd === 0 && kandidaten === "arbodienstoverstappen:week poortwachterwijzer:probleemanalyse", `een proefronde noemt wat er uit moet (${kandidaten})`);
  check(!JSON.stringify(droog).includes("@"), "zonder adressen");
  check(mails().length === voorH, "en stuurt zelf niets");
  const echt = await (await ronde()).json();
  check(echt.ok && echt.verstuurd === 2 && echt.mislukt === 0, `de ronde stuurt twee mails (${JSON.stringify(echt)})`);
  const rondeMails = mails().slice(voorH).filter(aan);
  const pw = rondeMails.find((m) => /Probleemanalyse$/.test(m.subject || ""));
  check(pw?.subject === "Over 3 dagen: Probleemanalyse", `poortwachterwijzer: ${pw?.subject}`);
  check(/Probleemanalyse, uiterlijk [a-z]+ \d+ [a-z]+ \d{4}/.test(pw?.html || "") && (pw?.html || "").includes("Aan zet: bedrijfsarts."), "met de termijn en wie aan zet is");
  check((pw?.html || "").includes("Hulp bij deze stap?") && (pw?.html || "").includes("Een casemanager van React2u kijkt met je mee"), "en hoe React2u bij de stap helpt");
  check((pw?.html || "").includes(`href="https://poortwachterwijzer.nl/?datum=${ziek}#termijnen"`), "de knop gaat naar de termijnen op de site");
  const stopPad = (pw?.html || "").match(/href="https:\/\/poortwachterwijzer\.nl(\/herinnering\/[a-f0-9]{48}\?stop=1)"/)?.[1];
  check(Boolean(stopPad) && /Stop de herinneringen/.test(pw?.html || ""), "onderaan staat hoe je stopt");
  fs.writeFileSync(path.join(SHOTS, "mail-herinnering-poortwachter.html"), pw?.html || "");
  const ov = rondeMails.find((m) => /zeg je arbodienst op$/.test(m.subject || ""));
  check(/^Over (\d+ dagen|een week): zeg je arbodienst op$/.test(ov?.subject || ""), `arbodienstoverstappen: ${ov?.subject}`);
  check((ov?.html || "").includes("Nog geen nieuwe arbodienst?") && (ov?.html || "").includes('href="https://arbodienstoverstappen.nl/#brief"'), "met de opzegbrief en wat React2u doet");
  fs.writeFileSync(path.join(SHOTS, "mail-herinnering-overstap.html"), ov?.html || "");
  check(stand("poortwachterwijzer").endsWith("|probleemanalyse") && stand("arbodienstoverstappen").endsWith("|maand,week"), `wat weg is, is afgevinkt; de maandmail gaat niet alsnog (${stand("arbodienstoverstappen").split("|").pop()})`);
  const nogEens = await (await ronde()).json();
  check(nogEens.ok && nogEens.verstuurd === 0 && mails().length === voorH + 2, "een tweede ronde stuurt niets dubbel");

  stap("Herinnering per mail: stoppen via de link in de mail");
  await naar(page, url("poortwachterwijzer", stopPad || "/"));
  check((await kop1()) === "De herinneringen stoppen?", "de link uit de mail vraagt eerst of je wilt stoppen");
  check(stand("poortwachterwijzer").includes("|aan|"), "de link alleen openen stopt niets");
  await page.screenshot({ path: path.join(SHOTS, "herinnering-stoppen.png"), fullPage: true });
  await page.getByRole("button", { name: "Ja, stop de herinneringen" }).click();
  check(await totDat(async () => (await kop1()) === "De herinnering staat uit", 15000), "na de klik staat hij uit");
  check(stand("poortwachterwijzer") === "", "en het adres is weg uit de database");
  await page.screenshot({ path: path.join(SHOTS, "herinnering-uit.png"), fullPage: true });
  await naar(page, url("poortwachterwijzer", (stopPad || "/").replace("?stop=1", "")));
  check((await kop1()) === "Deze link werkt niet meer", "de link werkt daarna niet meer");
  check((await (await ronde("?dry=1")).json()).kandidaten.length === 0, "en de ronde heeft niets meer te sturen");

  stap("verzuimvragen.nl: een vraag is daar verplicht");
  await naar(page, url("verzuimvragen"));
  const vv = page.locator("#vraag form");
  check((await vv.getByLabel("Je vraag").getAttribute("required")) !== null, "veld Je vraag is verplicht");
  await page.locator("#vraag").screenshot({ path: path.join(SHOTS, "verzuimvragen-formulier.png") });

  stap("Het beheer: paneel Losse sites op /admin/seo");
  sql("delete from public.page_views where visitor_hash like 'e2e-losse-sites-%'");
  sql("insert into public.page_views (path, is_company, visitor_hash) values ('/sites/verzuimvragen', false, 'e2e-losse-sites-1'), ('/sites/verzuimvragen/privacy', false, 'e2e-losse-sites-2')");
  await page.goto(`${BASIS}/admin/login`);
  await page.fill("#login-email", BEHEERDER.email);
  await page.fill("#login-wachtwoord", BEHEERDER.wachtwoord);
  await page.click("button.abtn");
  await page.waitForSelector('input[autocomplete="one-time-code"]', { timeout: 30000 });
  await page.fill('input[autocomplete="one-time-code"]', totp(geheim()));
  await page.click("button.abtn:not([disabled])");
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 30000 });
  await naar(page, `${BASIS}/admin/seo`);
  const paneel = page.locator("section", { has: page.getByRole("heading", { name: "Losse sites" }) });
  check(await paneel.count() === 1, "paneel Losse sites staat op /admin/seo");
  for (const slug of Object.keys(SITES)) check(await paneel.getByRole("link", { name: `${slug}.nl` }).count() > 0, `paneel noemt ${slug}.nl`);
  const rijTekst = async (slug) => (await paneel.locator("div.grid", { has: page.getByRole("link", { name: `${slug}.nl` }) }).first().innerText()).replace(/\s+/g, " ");
  check(/Bezoek [2-9]/.test(await rijTekst("verzuimvragen")), `bezoek van verzuimvragen.nl telt, ook op /privacy (${await rijTekst("verzuimvragen")})`);
  check(/Berichten [1-9]/.test(await rijTekst("loonsanctiecheck")), "bericht van loonsanctiecheck.nl telt");
  check(/Herinneringen 1\b/.test(await rijTekst("arbodienstoverstappen")) && /Herinneringen 0\b/.test(await rijTekst("poortwachterwijzer")), `het beheer telt de herinneringen die aan staan (${await rijTekst("arbodienstoverstappen")})`);
  check(!/Herinneringen/.test(await rijTekst("verzuimvragen")), "en alleen op de sites die een herinnering hebben");
  check(!(await page.locator("body").innerText()).includes(hKlein), "zonder adressen");
  await paneel.getByRole("button", { name: "Controleer nu" }).click();
  // De controle vraagt de echte domeinen; wat die nu antwoorden hangt af van Vercel en Theiner.
  // Hier telt alleen dat elk domein, met en zonder www, een uitslag krijgt.
  const uitslag = await totDat(async () => (await paneel.getByText("Nog niet gecontroleerd.").count()) === 0, 30000);
  check(uitslag, "Controleer nu geeft elk domein een uitslag");
  await paneel.screenshot({ path: path.join(SHOTS, "beheer-paneel.png") });
  sql(`delete from public.site_herinneringen where email = '${hKlein}'`);

  check(paginafouten.length === 0, `geen fouten in de pagina's${paginafouten.length ? `: ${paginafouten.slice(0, 3).join(" | ")}` : ""}`);
  await browser.close();
  console.log(fout.length ? `\n${fout.length} controle(s) mislukt` : "\nLosse sites: alles in orde");
  process.exit(fout.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  if (huidige) await huidige.screenshot({ path: path.join(SHOTS, "vastgelopen.png"), fullPage: true }).catch(() => {});
  process.exit(1);
});
