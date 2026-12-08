// Werkgevers koppelen (0066) van begin tot eind: een concern met drie bv's dat op het bord eerst als drie
// klanten telt, het voorstel boven het bord (zelfde domein) aannemen, een derde bv koppelen via het zijpaneel,
// de tellingen (kolom, cijfer Klanten, de regel naast het zoekveld) die werkgevers tellen, het filter op één
// concern, het hoofdbedrijf wisselen, loskoppelen, de regels in de database (één laag diep, niet onder
// zichzelf), de klantenlijst en de stamkaart, en het bord op een telefoon. Standaard zie je per werkgever alleen
// het hoofdbedrijf; de bv's klap je uit.
// Draaien via e2e/run.mjs (E2E_ALLEEN=koppelen).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { BASIS, UIT, BEHEERDER, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "koppelen");
fs.mkdirSync(SHOTS, { recursive: true });
const GEHEIM = geheim();
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));
const shot = (page, naam, opts = {}) => page.screenshot({ path: path.join(SHOTS, `${naam}.png`), fullPage: true, ...opts });
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function tot(q, verwacht, ms = 8000) {
  const eind = Date.now() + ms;
  let w = sql(q);
  while (w !== verwacht && Date.now() < eind) {
    await wacht(250);
    w = sql(q);
  }
  return w;
}

const GROEP = "Koppeltest Vermeulen Groep";
const TRANSPORT = "Koppeltest Vermeulen Transport B.V.";
const VASTGOED = "Koppeltest Vermeulen Vastgoed B.V.";
const BAKKER = "Koppeltest Bakkerij Het Stoepje";
const hoofdVan = (id) => sql(`select coalesce(hoofd_id::text, '') from public.klanten where id = '${id}'`);
const werkgevers = (waar = "true") => sql(`select count(distinct coalesce(hoofd_id, id)) from public.klanten where ${waar}`);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL" });
  const page = await ctx.newPage();
  const paginafouten = [];
  page.on("pageerror", (e) => paginafouten.push(String(e)));
  page.on("dialog", (d) => d.accept().catch(() => {}));

  stap("Inloggen met tweestaps");
  await page.goto(`${BASIS}/admin/login`);
  await page.fill("#login-email", BEHEERDER.email);
  await page.fill("#login-wachtwoord", BEHEERDER.wachtwoord);
  await page.click("button.abtn");
  await page.waitForSelector('input[autocomplete="one-time-code"]', { timeout: 30000 });
  await page.fill('input[autocomplete="one-time-code"]', totp(GEHEIM));
  await page.click("button.abtn:not([disabled])");
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 30000 });

  stap("Een werkgever met drie bv's, nog los: het bord telt er drie");
  sql("delete from public.klanten where bedrijf like 'Koppeltest %'");
  const maak = (bedrijf, status, extra = "") =>
    sql(`insert into public.klanten (bedrijf, status, herkomst, startdatum${extra ? ", email" : ""}) values ('${bedrijf}', '${status}', 'verwijzing', '2026-01-01'${extra ? `, '${extra}'` : ""}) returning id`).split("\n")[0];
  const groep = maak(GROEP, "klant", "info@vermeulengroep.test");
  const transport = maak(TRANSPORT, "klant", "planning@vermeulengroep.test");
  const vastgoed = maak(VASTGOED, "offerte");
  const bakker = maak(BAKKER, "klant", "info@stoepje.test");
  const klantenVoor = Number(werkgevers("status = 'klant'"));
  await page.goto(`${BASIS}/admin/klantenbord`);
  await page.waitForSelector(`#klant-${groep}`);
  const kolomAantal = () => page.locator('section[data-kolom="klant"] [data-kolom-aantal]').innerText();
  check(Number(await kolomAantal()) === klantenVoor, `kolom Klant telt ${klantenVoor} werkgevers (los is elke kaart er één)`);
  check((await page.locator(`#klant-${groep} [data-concern-chip]`).count()) === 0, "nog geen concern op de testkaarten");

  stap("Het voorstel boven het bord: zelfde domein");
  const strook = page.locator("[data-koppel-voorstellen]");
  await strook.waitFor();
  const rij = strook.locator("li", { hasText: GROEP }).filter({ hasText: TRANSPORT });
  check((await rij.count()) === 1, "Groep en Transport worden samen voorgesteld");
  check((await rij.innerText()).includes("zelfde domein (vermeulengroep.test)"), "met de reden: zelfde domein");
  check((await strook.locator("li", { hasText: BAKKER }).count()) === 0, "de bakker (ander domein) niet");
  await shot(page, "01-voorstel", { fullPage: false });
  await rij.locator("button:has-text('Koppelen')").click();
  check((await tot(`select coalesce(hoofd_id::text, '') from public.klanten where id = '${transport}'`, groep)) === groep, "Transport hangt onder de Groep (de naam zegt wie het hoofdbedrijf is)");
  await page.waitForSelector(`[data-bvs-toggle="${groep}"]`);
  check((await page.locator(`#klant-${transport}`).count()) === 0, "de bv is ingeklapt: alleen het hoofdbedrijf staat in de kolom");
  check((await page.locator(`[data-bvs-toggle="${groep}"]`).innerText()).includes("1 bv in deze kolom"), "met een regel eronder: 1 bv in deze kolom");
  await shot(page, "01b-ingeklapt", { fullPage: false });
  await page.click(`[data-bvs-toggle="${groep}"]`);
  await page.waitForSelector(`#klant-${transport} [data-concern-chip]`);
  check((await page.locator(`#klant-${transport} [data-concern-chip]`).innerText()).includes(`bv van ${GROEP}`), "chip op de bv: bv van de Groep");
  check((await page.locator(`#klant-${groep} [data-concern-chip]`).innerText()).includes("hoofdbedrijf · 1 bv eronder"), "chip op het hoofdbedrijf: 1 bv eronder");
  check(Number(await kolomAantal()) === klantenVoor - 1, `kolom Klant telt nu ${klantenVoor - 1}: het concern één keer`);
  check((await page.locator('section[data-kolom="klant"] header').innerText()).includes("bv's"), "en noemt het aantal bv's ernaast");
  check(sql(`select count(*) from public.klant_gesprekken where klant_id = '${transport}' and tekst = 'Gekoppeld aan ${GROEP}: dezelfde werkgever' and contact = false`) === "1", "tijdlijn van de bv: gekoppeld, geen contact");
  check(sql(`select count(*) from public.klant_gesprekken where klant_id = '${groep}' and tekst like '${TRANSPORT} gekoppeld als bv%'`) === "1", "tijdlijn van het hoofdbedrijf");
  // De twee staan onder elkaar in de kolom, het hoofdbedrijf eerst.
  const volgorde = await page.locator('section[data-kolom="klant"] article').evaluateAll((els) => els.map((e) => e.id));
  check(volgorde.indexOf(`klant-${transport}`) === volgorde.indexOf(`klant-${groep}`) + 1, "uitgeklapt staat de bv direct onder het hoofdbedrijf");
  await page.click(`[data-bvs-toggle="${groep}"]`);
  await page.waitForSelector(`#klant-${transport}`, { state: "detached" });
  check(Number(await kolomAantal()) === klantenVoor - 1, "ingeklapt telt de kolom hetzelfde");

  stap("Een derde bv koppelen via het zijpaneel");
  await page.click(`#klant-${vastgoed}`);
  const blok = page.locator("aside[role=dialog] [data-concern-blok]");
  await blok.waitFor();
  check((await blok.innerText()).includes("Eén kaart lijkt erbij te horen") || (await blok.innerText()).includes("kaarten lijken erbij te horen"), "het paneel zegt dat er kaarten bij lijken te horen");
  await blok.locator("button:has-text('Koppelen')").click();
  await blok.locator(`[data-kandidaat="${groep}"]`).waitFor();
  check((await blok.locator(`[data-kandidaat="${groep}"]`).innerText()).includes('naam begint ook met "koppeltest"') || (await blok.locator(`[data-kandidaat="${groep}"]`).innerText()).includes("naam begint"), "de Groep staat bij wat erbij lijkt te horen");
  await blok.locator('input[aria-label="Zoek een kaart om te koppelen"]').fill("vermeulen transport");
  await blok.locator(`[data-kandidaat="${transport}"]`).click();
  // Gekozen is de bv Transport; die hangt al onder de Groep, dus Vastgoed komt onder de Groep.
  check((await blok.innerText()).includes(`komt als bv onder ${GROEP}`), "plan: Vastgoed komt onder de Groep, ook al koos je een bv");
  check((await blok.locator('input[name="kb-hoofd"]').count()) === 0, "geen keuze wie het hoofdbedrijf is: dat is er al");
  await shot(page, "02-paneel-plan", { fullPage: false });
  await blok.locator("button.abtn:has-text('Koppelen')").click();
  check((await tot(`select coalesce(hoofd_id::text, '') from public.klanten where id = '${vastgoed}'`, groep)) === groep, "Vastgoed hangt onder de Groep");
  await blok.locator(`[data-concern-lid="${groep}"]`).waitFor();
  check((await blok.locator("[data-concern-lid]").count()) === 3, "het paneel toont de drie kaarten van het concern");
  check((await blok.innerText()).includes("Deze 3 kaarten tellen samen als één werkgever"), "en zegt dat ze samen één werkgever zijn");
  await shot(page, "03-paneel-concern", { fullPage: false });
  await page.keyboard.press("Escape");
  await page.waitForSelector("aside[role=dialog]", { state: "detached" });

  stap("De tellingen: werkgevers, geen kaarten");
  const totaal = await page.locator("[data-bord-aantal]").innerText();
  check(totaal.startsWith(`${werkgevers()} werkgevers`) && totaal.includes(`${sql("select count(*) from public.klanten")} bv's`), `naast het zoekveld: ${totaal}`);
  const kpi = await page.locator(".kb-kpis").innerText();
  check(new RegExp(`KLANTEN\\s+${werkgevers("status = 'klant'")}\\b`, "i").test(kpi), `cijfer Klanten: ${werkgevers("status = 'klant'")}`);
  check(kpi.includes(`${sql("select count(*) from public.klanten where status = 'klant'")} bv's`), "met het aantal bv's eronder");

  stap("Filter op één concern, en zoeken op het hoofdbedrijf vindt de bv's");
  await page.click(`#klant-${groep} [data-concern-chip]`);
  await page.waitForSelector("[data-concern-filter]");
  check((await page.locator(".kb-bord article").count()) === 3, "alleen de drie kaarten van het concern, de bv's uitgeklapt");
  check((await page.locator("aside[role=dialog]").count()) === 0, "de chip opent het paneel niet");
  await shot(page, "04-filter", { fullPage: false });
  await page.click("[data-concern-filter]");
  await page.waitForSelector("[data-concern-filter]", { state: "detached" });
  await page.fill('input[aria-label="Zoek op het klantenbord"]', "vermeulen groep");
  await wacht(200);
  check((await page.locator(".kb-bord article").count()) === 3, "zoeken op de naam van het hoofdbedrijf toont ook de bv's");
  await page.fill('input[aria-label="Zoek op het klantenbord"]', "");
  await page.click('button[role=tab]:has-text("Lijst")');
  await page.waitForSelector("table");
  check((await page.locator("tr", { hasText: VASTGOED }).locator("[data-concern-chip]").count()) === 1, "de lijstweergave toont de chip");
  await page.click('button[role=tab]:has-text("Bord")');

  stap("Het hoofdbedrijf wisselen en loskoppelen");
  await page.click(`#klant-${groep}`);
  await blok.locator(`[data-concern-lid="${transport}"]`).waitFor();
  await blok.locator(`[data-concern-lid="${transport}"] button:has-text("Hoofdbedrijf")`).click();
  check((await tot(`select coalesce(hoofd_id::text, '') from public.klanten where id = '${groep}'`, transport)) === transport, "de Groep hangt nu onder Transport");
  check(hoofdVan(transport) === "" && hoofdVan(vastgoed) === transport, "Transport is hoofdbedrijf, Vastgoed is meeverhuisd");
  await blok.locator(`[data-concern-lid="${vastgoed}"] button[aria-label="${VASTGOED} loskoppelen"]`).click();
  check((await tot(`select coalesce(hoofd_id::text, '') from public.klanten where id = '${vastgoed}'`, "")) === "", "Vastgoed staat weer los");
  await page.waitForFunction((id) => !document.querySelector(`[data-concern-lid="${id}"]`), vastgoed);
  check((await blok.locator("[data-concern-lid]").count()) === 2, "het paneel toont nog twee kaarten");
  check(sql(`select count(*) from public.klant_gesprekken where klant_id = '${vastgoed}' and tekst = 'Losgekoppeld van ${TRANSPORT}'`) === "1", "tijdlijn: losgekoppeld");
  await page.keyboard.press("Escape");

  stap("De regels in de database");
  let geweigerd = false;
  try { sql(`update public.klanten set hoofd_id = id where id = '${bakker}'`); } catch { geweigerd = true; }
  check(geweigerd, "een kaart kan niet onder zichzelf");
  // Vastgoed onder de Groep (zelf een bv van Transport): komt onder Transport.
  sql(`update public.klanten set hoofd_id = '${groep}' where id = '${vastgoed}'`);
  check(hoofdVan(vastgoed) === transport, "koppelen aan een bv: onder diens hoofdbedrijf (één laag diep)");
  // Transport (hoofdbedrijf met twee bv's) onder de bakker: de bv's verhuizen mee.
  sql(`update public.klanten set hoofd_id = '${bakker}' where id = '${transport}'`);
  check(hoofdVan(groep) === bakker && hoofdVan(vastgoed) === bakker, "een hoofdbedrijf koppelen: zijn bv's verhuizen mee");
  geweigerd = false;
  try { sql(`update public.klanten set hoofd_id = '${groep}' where id = '${bakker}'`); } catch { geweigerd = true; }
  check(geweigerd, "een hoofdbedrijf kan niet onder zijn eigen bv");
  // Het hoofdbedrijf van het bord: de bv's staan weer los.
  sql(`delete from public.klanten where id = '${bakker}'`);
  check(hoofdVan(groep) === "" && hoofdVan(transport) === "" && hoofdVan(vastgoed) === "", "hoofdbedrijf weg: de bv's staan los");

  stap("De klantenlijst en de stamkaart");
  sql(`update public.klanten set hoofd_id = '${groep}' where id in ('${transport}', '${vastgoed}')`);
  sql(`update public.klanten set status = 'klant' where id = '${vastgoed}'`);
  await page.goto(`${BASIS}/admin/klanten`);
  await page.waitForSelector(`tr[data-klant="${groep}"]`);
  const lijstAantal = await page.locator("[data-klanten-aantal]").innerText();
  check((await page.locator(`tr[data-klant="${transport}"]`).count()) === 0, "klantenlijst: de bv's zijn ingeklapt");
  check(lijstAantal.includes("bv's") && Number(lijstAantal.split(" ")[0]) === Number(await page.locator("tbody tr").count()), `klantenlijst: ${lijstAantal}, één rij per werkgever`);
  await shot(page, "05a-klantenlijst-ingeklapt", { fullPage: false });
  await page.click(`tr[data-klant="${groep}"] [data-bvs-toggle]`);
  await page.waitForSelector(`tr[data-klant="${transport}"]`);
  check(new URL(page.url()).pathname === "/admin/klanten", "uitklappen opent de stamkaart niet");
  check((await page.locator(`tr[data-klant="${vastgoed}"]`).count()) === 1, "uitgeklapt: beide bv's eronder");
  check((await page.locator(`tr[data-klant="${transport}"]`).innerText()).includes(`bv van ${GROEP}`), "rij van de bv noemt het hoofdbedrijf");
  check((await page.locator(`tr[data-klant="${groep}"]`).innerText()).includes("hoofdbedrijf · 2 bv's eronder"), "rij van het hoofdbedrijf noemt de bv's");
  await shot(page, "05-klantenlijst", { fullPage: false });
  await page.goto(`${BASIS}/admin/klanten/${transport}`);
  await page.waitForSelector("[data-concern]");
  const kopTekst = await page.locator("[data-concern]").innerText();
  check(kopTekst.includes("bv van") && kopTekst.includes(GROEP) && kopTekst.includes(VASTGOED), "stamkaart van de bv: het hoofdbedrijf en de zuster-bv");
  check((await page.locator(`[data-concern] a[href="/admin/klanten/${groep}"]`).count()) === 1, "met een link naar de stamkaart van het hoofdbedrijf");
  await shot(page, "06-stamkaart", { fullPage: false });

  stap("Op een telefoon");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASIS}/admin/klantenbord`);
  await page.waitForSelector(`#klant-${groep}`);
  check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, "het bord is niet breder dan het scherm");
  await page.locator(`#klant-${groep}`).scrollIntoViewIfNeeded();
  await page.click(`#klant-${groep} h3`);
  await blok.waitFor();
  await blok.scrollIntoViewIfNeeded();
  check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, "ook met het paneel open");
  await shot(page, "07-telefoon", { fullPage: false });

  sql("delete from public.klanten where bedrijf like 'Koppeltest %'");
  check(paginafouten.length === 0, `geen fouten in de browser${paginafouten.length ? `: ${paginafouten.join(" | ")}` : ""}`);

  await browser.close();
  fs.writeFileSync(path.join(SHOTS, "resultaat.json"), JSON.stringify({ fout }, null, 2));
  console.log(fout.length ? `\n${fout.length} controle(s) mislukt:\n- ${fout.join("\n- ")}` : "\nWerkgevers koppelen: alles in orde.");
  process.exit(fout.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
