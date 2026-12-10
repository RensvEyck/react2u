// Bezette functiepagina's en de talentpool (HALO-herstelplan v2, migratie 0067, ADR 0008) van
// begin tot eind: een gesloten vacature staat op haar eigen adres als functiepagina zonder
// JobPosting en met "Laat je gegevens achter"; inschrijven zonder toestemming kan niet; een
// inschrijving komt als talentpool-sollicitatie binnen, met mails; het beheer ziet wie er wacht;
// heropenen geeft een nieuwe datePosted en laat een verlopen einddatum vallen; één knop mailt de
// talentpool en nog een keer drukken mailt niemand dubbel. Draaien via e2e/run.mjs.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { BASIS, UIT, BEHEERDER, mails, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "talentpool");
fs.mkdirSync(SHOTS, { recursive: true });
const GEHEIM = geheim();
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));
const shot = (page, naam, opts = {}) => page.screenshot({ path: path.join(SHOTS, `${naam}.png`), fullPage: true, ...opts });
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function totDat(cond, ms = 20000) {
  for (const eind = Date.now() + ms; Date.now() < eind; await wacht(250)) if (cond()) return true;
  return false;
}

const SLUG = "e2e-bedrijfspsycholoog";
const TITEL = "Bedrijfspsycholoog";
const KANDIDAAT = { naam: "Sanne Talentpool", email: "sanne.talentpool@test.local" };
let huidige = null; // de pagina, voor een screenshot als de test vastloopt
const jsonLd = (page) => page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => x.textContent || ""));

(async () => {
  stap("Testgegevens: een bezette functie met een verlopen einddatum");
  sql(`delete from public.applications where email = '${KANDIDAAT.email}'`);
  sql(`delete from public.vacancies where slug = '${SLUG}'`);
  const id = sql(`insert into public.vacancies (title, title_en, slug, location, employment_type, hours, salary, intro, description_md, status, vakgebied, published_at, valid_through)
    values ('${TITEL}', 'Occupational Psychologist', '${SLUG}', 'Eindhoven', 'FULL_TIME', '32-40 uur', '€ 4.200 - € 5.600 per maand',
      'Je begeleidt werknemers met psychische klachten terug naar werk.', 'Als bedrijfspsycholoog werk je samen met casemanagers en bedrijfsartsen.',
      'closed', 'Verzuimadvies', '2026-09-01T08:00:00Z', '2026-11-01') returning id`).split("\n")[0];
  check(/^[0-9a-f-]{36}$/.test(id), "vacature aangemaakt");
  const open = Number(sql(`select count(*) from public.vacancies where status = 'published'`));

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", reducedMotion: "reduce" });
  const page = await ctx.newPage();
  huidige = page;
  const paginafouten = [];
  page.on("pageerror", (e) => paginafouten.push(String(e)));
  // Vercel Analytics (/_vercel/insights) bestaat alleen op Vercel; lokaal is dat geen fout van de pagina.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|_vercel\/insights/.test(m.text()) && paginafouten.push(`console: ${m.text()}`));
  page.on("dialog", (d) => d.accept().catch(() => {}));

  stap("De functiepagina: hetzelfde adres, over de functie, zonder JobPosting");
  const r = await page.goto(`${BASIS}/vacatures/${SLUG}`);
  check(r?.status() === 200, "adres geeft 200, geen 404 of doorverwijzing");
  check(page.url() === `${BASIS}/vacatures/${SLUG}`, "geen doorverwijzing");
  const titel = await page.title();
  check(titel === `${TITEL} bij React2u • Talentpool`, `titel over de functie (${titel})`);
  check(!/vervuld/i.test(titel) && !(await page.locator("h1:has-text('vervuld')").count()), "nergens 'vervuld' in titel of kop");
  check(await page.locator("h1", { hasText: TITEL }).count() > 0, "kop is de functie");
  check(await page.locator("text=Op dit moment is deze plek bezet").count() > 0, "melding: deze plek is bezet");
  check(await page.locator("text=€ 4.200").count() > 0 && await page.locator("text=Eindhoven").count() > 0, "salaris en plaats blijven staan");
  check(await page.locator("a:has-text('Laat je gegevens achter')").count() > 0, "knop: Laat je gegevens achter");
  check(!(await jsonLd(page)).some((t) => t.includes('"JobPosting"')), "geen JobPosting");
  const robots = await page.locator('meta[name="robots"]').getAttribute("content").catch(() => null);
  check(!robots || !/noindex/.test(robots), "niet op noindex");
  await shot(page, "01-functiepagina-1440");

  stap("Inloggen in het beheer");
  await page.goto(`${BASIS}/admin/login`);
  await page.fill("#login-email", BEHEERDER.email);
  await page.fill("#login-wachtwoord", BEHEERDER.wachtwoord);
  await page.click("button.abtn");
  await page.waitForSelector('input[autocomplete="one-time-code"]', { timeout: 30000 });
  await page.fill('input[autocomplete="one-time-code"]', totp(GEHEIM));
  await page.click("button.abtn:not([disabled])");
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 30000 });

  stap("Opslaan als Bezet in het beheer ververst de site");
  // De sitemap en /vacatures zijn bij de build gemaakt, vóór deze testvacature bestond. Opslaan in
  // het beheer ververst ze (revalidateSite), zoals in het echt bij het sluiten van een vacature.
  await page.goto(`${BASIS}/admin/vacatures/${id}`);
  check((await page.locator('select[name="status"] option[value="closed"]').textContent())?.startsWith("Bezet"), "status heet Bezet in het formulier");
  await page.click("form button.abtn:has-text('Opslaan')");
  await page.waitForURL((u) => u.pathname === "/admin/vacatures", { timeout: 30000 });
  check(sql(`select published_at from public.vacancies where id = '${id}'`).startsWith("2026-09-01"), "sluiten laat de publicatiedatum staan");

  stap("Sitemap en /vacatures");
  const sitemap = await (await fetch(`${BASIS}/sitemap.xml`)).text();
  check(sitemap.includes(`/vacatures/${SLUG}</loc>`), "functiepagina staat in sitemap.xml");
  check(sitemap.includes(`/en/jobs/${SLUG}</loc>`), "Engelse functiepagina staat in sitemap.xml");
  await page.goto(`${BASIS}/vacatures`);
  check(await page.locator(`#bezet a[href="/vacatures/${SLUG}"]`).count() > 0, "onder Nu bezet op /vacatures");
  if (open === 0) check(await page.locator("text=Op dit moment zijn alle plekken bezet").count() > 0, "geen open plek: 'alle plekken bezet'");
  await shot(page, "02-vacatures");
  // De vakgebiedpagina's (dynamicParams = false) niet: na het verversen gaf `next start` daar een
  // 404 uit de catch-all (NoFallbackError, 10 dec 2026), op Vercel niet. Die staan in de visuele check.

  stap("Inschrijven zonder toestemming kan niet (ook niet buiten de browsercheck om)");
  await page.goto(`${BASIS}/vacatures/${SLUG}#solliciteren`);
  const form = page.locator("#solliciteren form");
  await form.locator('input[name="name"]').fill(KANDIDAAT.naam);
  await form.locator('input[name="email"]').fill(KANDIDAAT.email);
  check(await form.locator('input[name="retain_longer"]').evaluate((el) => el.required), "toestemming is verplicht in het formulier");
  await form.locator('input[name="retain_longer"]').evaluate((el) => (el.required = false));
  await form.locator("button.hv-btn").click();
  await page.waitForSelector("#solliciteren [role=alert]", { timeout: 20000 });
  check(sql(`select count(*) from public.applications where email = '${KANDIDAAT.email}'`) === "0", "zonder toestemming geen inschrijving");

  stap("Inschrijven voor de talentpool");
  // React 19 maakt het formulier na elke actie leeg, ook na een fout.
  await form.locator('input[name="name"]').fill(KANDIDAAT.naam);
  await form.locator('input[name="email"]').fill(KANDIDAAT.email);
  await form.locator('input[name="retain_longer"]').check();
  await form.locator('input[name="phone"]').fill("0612345678");
  await form.locator("button.hv-btn").click();
  await page.waitForSelector("#solliciteren [role=status]", { timeout: 30000 }).catch(async (e) => {
    await shot(page, "fout-inschrijven");
    console.log("  melding:", await page.locator("#solliciteren [role=alert]").textContent().catch(() => "geen"));
    throw e;
  });
  check(await page.locator("#solliciteren [role=status]", { hasText: "bedrijfspsycholoog" }).count() > 0, "bedankt-tekst noemt de functie in de zin");
  const rij = sql(`select talentpool, retain_longer, vacancy_id, vacancy_title, status from public.applications where email = '${KANDIDAAT.email}'`);
  check(rij === `t|t|${id}|${TITEL}|nieuw`, `inschrijving met talentpool en toestemming (${rij})`);
  await shot(page, "03-ingeschreven", { fullPage: false });
  check(await totDat(() => mails().some((m) => m.to?.includes(KANDIDAAT.email) && m.subject === "Je staat op de lijst voor de volgende plek")), "kandidaat krijgt een bevestiging");
  check(await totDat(() => mails().some((m) => /^Talentpool: Bedrijfspsycholoog/.test(m.subject || ""))), "React2u krijgt een melding 'Talentpool: …'");

  stap("Het beheer ziet wie er wacht");
  await page.goto(`${BASIS}/admin/vacatures`);
  const regel = page.locator(".acard", { has: page.locator(`a[href="/admin/vacatures/${id}"]`) }).first();
  check(await regel.locator("text=1 in talentpool").count() > 0, "lijst: 1 in talentpool");
  check(await regel.locator(".apill", { hasText: "Bezet" }).count() > 0, "status heet Bezet");
  await page.goto(`${BASIS}/admin/sollicitaties?fase=talentpool`);
  const kaart = page.locator(".acard", { hasText: KANDIDAAT.naam }).first();
  check(await kaart.locator("a.apill", { hasText: "Talentpool" }).count() > 0, "sollicitaties: label Talentpool");
  check(!(await kaart.locator("text=/wacht \\d+ werkdag/").count()), "geen wachttijdwaarschuwing voor de talentpool");
  await page.goto(`${BASIS}/admin/vacatures/${id}`);
  check(await page.locator("#talentpool h2", { hasText: "1 persoon wacht op deze plek" }).count() > 0, "vacature: 1 persoon wacht op deze plek");
  check(!(await page.locator("#talentpool button", { hasText: "Mail" }).count()), "zolang de plek bezet is geen mailknop");
  check(await page.locator("a:has-text('Bekijk functiepagina')").count() > 0, "link naar de functiepagina");
  await page.locator("#talentpool").screenshot({ path: path.join(SHOTS, "04-beheer-bezet.png") });

  stap("Weer open: nieuwe datePosted, verlopen einddatum vervalt");
  const voor = Date.now();
  await page.selectOption('select[name="status"]', "published");
  await page.click("form button.abtn:has-text('Opslaan')");
  await page.waitForURL(/heropend=1/, { timeout: 30000 });
  const [publ, geldig] = sql(`select published_at, coalesce(valid_through::text, '') from public.vacancies where id = '${id}'`).split("|");
  check(new Date(publ).getTime() >= voor - 5000, `published_at opnieuw gezet (${publ})`);
  check(geldig === "", "verlopen einddatum is weg");
  check(await page.locator("[role=status]", { hasText: "staat weer open" }).count() > 0, "melding: de vacature staat weer open");
  const knop = page.locator("#talentpool button", { hasText: "Mail 1 persoon dat de plek weer open is" });
  check(await knop.count() > 0, "knop: Mail 1 persoon dat de plek weer open is");
  check(await page.locator("#talentpool figure", { hasText: "Er is weer plek als Bedrijfspsycholoog bij React2u" }).count() > 0, "voorbeeld van de mail staat ernaast");
  await page.locator("#talentpool").screenshot({ path: path.join(SHOTS, "05-beheer-heropend.png") });

  stap("De talentpool mailen");
  const aantalVoor = mails().filter((m) => m.to?.includes(KANDIDAAT.email)).length;
  await knop.click();
  await page.waitForSelector("#talentpool [role=status]", { timeout: 30000 });
  check(await page.locator("#talentpool [role=status]", { hasText: "Verstuurd naar 1 persoon" }).count() > 0, "melding blijft staan: Verstuurd naar 1 persoon");
  check(await totDat(() => mails().some((m) => m.to?.includes(KANDIDAAT.email) && m.subject === "Er is weer plek als Bedrijfspsycholoog bij React2u")), "kandidaat krijgt 'Er is weer plek'");
  check(sql(`select mails->-1->>'sjabloon' from public.applications where email = '${KANDIDAAT.email}'`) === "plek_open", "mail staat in het logboek");
  await page.reload();
  check(!(await page.locator("#talentpool button", { hasText: "Mail" }).count()), "na het mailen geen knop meer: niemand dubbel");
  check(await page.locator("#talentpool p", { hasText: "Iedereen in de talentpool kreeg bericht" }).count() === 1, "na herladen: één keer 'iedereen kreeg bericht'");
  check(await page.locator("#talentpool li", { hasText: "gemaild" }).count() > 0, "lijst: gemaild op …");
  check(mails().filter((m) => m.to?.includes(KANDIDAAT.email)).length === aantalVoor + 1, "precies één mail verstuurd");
  await page.locator("#talentpool").screenshot({ path: path.join(SHOTS, "06-beheer-gemaild.png") });

  stap("De open pagina: JobPosting met de nieuwe datum en een echte einddatum");
  await page.goto(`${BASIS}/vacatures/${SLUG}`);
  const ld = (await jsonLd(page)).find((t) => t.includes('"JobPosting"'));
  check(Boolean(ld), "JobPosting is terug");
  if (ld) {
    const job = JSON.parse(ld);
    const posting = Array.isArray(job["@graph"]) ? job["@graph"].find((x) => x["@type"] === "JobPosting") : job;
    check(new Date(posting.datePosted).getTime() >= voor - 86400000, `datePosted is nieuw (${posting.datePosted})`);
    check(new Date(posting.validThrough).getTime() > Date.now(), `validThrough ligt in de toekomst (${posting.validThrough})`);
  }
  check(!(await page.locator("text=Op dit moment is deze plek bezet").count()), "geen bezet-melding meer");

  stap("Weer bezet: terug naar de functiepagina");
  await page.goto(`${BASIS}/admin/vacatures/${id}`);
  await page.selectOption('select[name="status"]', "closed");
  await page.click("form button.abtn:has-text('Opslaan')");
  // De toast haalt ?opgeslagen=1 meteen uit de adresbalk; daarom op de database wachten.
  check(await totDat(() => sql(`select status from public.vacancies where id = '${id}'`) === "closed"), "weer op Bezet gezet");
  await page.waitForURL((u) => u.pathname === "/admin/vacatures", { timeout: 30000 });
  await page.goto(`${BASIS}/vacatures/${SLUG}`);
  check(!(await jsonLd(page)).some((t) => t.includes('"JobPosting"')), "bezet: weer zonder JobPosting");
  check(await page.locator("text=Op dit moment is deze plek bezet").count() > 0, "bezet: melding terug");

  stap("Engels");
  await page.goto(`${BASIS}/en/jobs/${SLUG}`);
  const titelEn = await page.title();
  check(titelEn === "Occupational Psychologist at React2u • Talent pool", `Engelse titel (${titelEn})`);
  check(await page.locator("a:has-text('Leave your details')").count() > 0, "Engelse knop: Leave your details");

  stap("Telefoon");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASIS}/vacatures/${SLUG}`);
  const breed = await page.evaluate(() => document.documentElement.scrollWidth);
  check(breed <= 390, `geen horizontale overloop op 390 px (${breed})`);
  await shot(page, "07-functiepagina-390");

  console.log(`\nPaginafouten: ${paginafouten.length ? paginafouten.join("\n") : "geen"}`);
  check(!paginafouten.length, "geen fouten in de browser");
  sql(`delete from public.applications where email = '${KANDIDAAT.email}'`);
  sql(`delete from public.vacancies where id = '${id}'`);
  console.log(fout.length ? `\n${fout.length} MISLUKT:\n- ${fout.join("\n- ")}` : "\nALLES GESLAAGD");
  await browser.close();
  process.exit(fout.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  if (huidige) {
    console.log("  adres bij de fout:", huidige.url());
    await huidige.screenshot({ path: path.join(SHOTS, "fout.png"), fullPage: true }).catch(() => {});
  }
  process.exit(2);
});
