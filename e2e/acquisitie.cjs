// Koude acquisitie (0068) van begin tot eind: de testleads uit supabase/seed, dan de Sellbird-webhook op de
// echte server (handtekening goed en fout, een positief antwoord met melding, hetzelfde event nog eens, een
// afmelding, een tweede persoon bij hetzelfde bedrijf op dezelfde kaart), en de schermen: het bord met oppakken
// en slepen, de leadpagina met contactpersonen, notitie en wissen per persoon, de feed, de cijfers en de lijsten
// met import en export. Draaien via e2e/run.mjs (E2E_ALLEEN=acquisitie).
const { chromium } = require("playwright");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { BASIS, UIT, MAILS, DB, BEHEERDER, mails, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "acquisitie");
fs.mkdirSync(SHOTS, { recursive: true });
const GEHEIM = geheim();
const SB_GEHEIM = process.env.SELLBIRD_WEBHOOK_SECRET;
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));
const shot = (page, naam, opts = {}) => page.screenshot({ path: path.join(SHOTS, `${naam}.png`), fullPage: true, ...opts });
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function tot(q, verwacht, ms = 8000) {
  const eind = Date.now() + ms;
  let w = sql(q);
  while (w !== verwacht && Date.now() < eind) { await wacht(250); w = sql(q); }
  return w;
}

/** Een event zoals Sellbird het stuurt (docs/events.md), getekend met het geheim. */
async function stuur(event, { teken = SB_GEHEIM, t = Math.floor(Date.now() / 1000) } = {}) {
  const body = JSON.stringify(event);
  const v1 = crypto.createHmac("sha256", teken).update(`${t}.${body}`).digest("hex");
  const r = await fetch(`${BASIS}/api/sellbird/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "sellbird-signature": `t=${t},v1=${v1}`, "sellbird-delivery": event.id },
    body,
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const nu = () => new Date().toISOString().replace("Z", "").slice(0, 19);
const persoon = (id, email, extra = {}) => ({ id, email, name: "Ruben Smit", title: "Directeur", company: "Hoveniers Smit (e2e)", stage: "talking", source: "import", ...extra });
const event = (id, type, data) => ({ id, type, created_at: nu(), api_version: "2026-11-22", data });

(async () => {
  if (!SB_GEHEIM) throw new Error("SELLBIRD_WEBHOOK_SECRET ontbreekt in de omgeving");
  if (fs.existsSync(MAILS)) fs.unlinkSync(MAILS);

  stap("Testleads laden (supabase/seed/acquisitie_testleads.sql)");
  sql("delete from public.acquisitie_bedrijven; delete from public.sellbird_events; delete from public.acquisitie_blokkades;");
  execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], {
    input: fs.readFileSync(path.join(__dirname, "..", "supabase", "seed", "acquisitie_testleads.sql")),
  });
  check(sql("select count(*) from public.acquisitie_leads") === "5", "vijf testleads");
  check(sql("select count(*) from public.acquisitie_bedrijven") === "6", "zes testbedrijven");
  execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], {
    input: fs.readFileSync(path.join(__dirname, "..", "supabase", "seed", "acquisitie_testleads.sql")),
  });
  check(sql("select count(*) from public.acquisitie_leads") === "5", "seed nog eens draaien geeft geen dubbelen");

  stap("Webhook: handtekening");
  const ping = await stuur(event("evt_e2e_ping", "test.ping", {}));
  check(ping.status === 200 && ping.json.uitkomst === "test", `test.ping met geldige handtekening: 200 (${ping.status})`);
  const vals = await stuur(event("evt_e2e_vals", "reply.received", { person: persoon("p_e2e_1", "ruben@smit-e2e.test"), intent: "interested", text: "Ja graag" }), { teken: "verkeerd-geheim" });
  check(vals.status === 401, `verkeerde handtekening: 401 (${vals.status})`);
  check(sql("select count(*) from public.sellbird_events where id = 'evt_e2e_vals'") === "0", "event met verkeerde handtekening niet opgeslagen");
  const oud = await stuur(event("evt_e2e_oud", "test.ping", {}), { t: Math.floor(Date.now() / 1000) - 3600 });
  check(oud.status === 401, `handtekening van een uur oud: 401 (${oud.status})`);
  const zonder = await fetch(`${BASIS}/api/sellbird/webhook`, { method: "POST", body: "{}" });
  check(zonder.status === 401, `zonder handtekening: 401 (${zonder.status})`);

  stap("Webhook: positief antwoord, melding, dubbel event");
  const nieuw = await stuur(event("evt_e2e_lead", "lead.created", { person: persoon("p_e2e_1", "ruben@smit-e2e.test", { stage: "new" }), found_via: "e2e" }));
  check(nieuw.status === 200 && nieuw.json.uitkomst === "verwerkt", `lead.created verwerkt (${JSON.stringify(nieuw.json)})`);
  const antwoord = event("evt_e2e_reply", "reply.received", { person: persoon("p_e2e_1", "ruben@smit-e2e.test"), intent: "interested", text: "Klinkt goed, bel me maar.", campaign_id: "Hoveniers e2e", needs_you: true });
  const r1 = await stuur(antwoord);
  check(r1.status === 200 && r1.json.uitkomst === "verwerkt", `reply.received verwerkt (${JSON.stringify(r1.json)})`);
  check(sql("select fase from public.acquisitie_leads where sellbird_person_id = 'p_e2e_1'") === "gereageerd", "lead staat op Gereageerd");
  check(sql("select positief_at is not null and eigenaar is null from public.acquisitie_leads where sellbird_person_id = 'p_e2e_1'") === "t", "klaar om toe te wijzen");
  await wacht(1000);
  const meldingen = mails().filter((m) => /Hoveniers Smit/.test(m.subject || "") || /Hoveniers Smit/.test(m.html || ""));
  check(meldingen.length === 1, `het team kreeg één melding (${meldingen.length})`);
  const r2 = await stuur(antwoord);
  check(r2.status === 200 && r2.json.uitkomst === "dubbel", `hetzelfde event nog eens: dubbel (${JSON.stringify(r2.json)})`);
  check(sql("select count(*) from public.acquisitie_activiteiten a join public.acquisitie_leads l on l.id = a.lead_id where l.sellbird_person_id = 'p_e2e_1' and a.soort = 'antwoord'") === "1", "één antwoord in de tijdlijn");
  await wacht(500);
  check(mails().filter((m) => /Hoveniers Smit/.test(`${m.subject} ${m.html}`)).length === 1, "geen tweede melding");

  stap("Webhook: afmelding");
  const af = await stuur(event("evt_e2e_af", "reply.received", { person: persoon("p_e2e_2", "lotte@afmelden-e2e.test", { name: "Lotte Vos", company: "Afmelders BV (e2e)", stage: "new" }), intent: "unsubscribe", text: "Haal me van de lijst." }));
  check(af.status === 200, `afmelding verwerkt (${af.status})`);
  check(sql("select opt_out from public.acquisitie_contacten where email = 'lotte@afmelden-e2e.test'") === "t", "contact staat op afgemeld");
  check(sql("select count(*) from public.acquisitie_activiteiten where soort = 'afmelding' and sellbird_event_id = 'evt_e2e_af'") === "1", "afmelding in de tijdlijn");

  stap("Bestaande relaties worden nooit benaderd (0069)");
  sql("delete from public.klanten where bedrijf = 'Hoveniers Groen (e2e)'; delete from public.acquisitie_beschermd_gezien;");
  sql("insert into public.klanten (bedrijf, status, email, website) values ('Hoveniers Groen (e2e)', 'inactief', 'info@groen-e2e.test', 'https://www.groen-e2e.test')");
  const klantEvent = await stuur(event("evt_e2e_klant", "lead.created", { person: persoon("p_e2e_k", "bas@groen-e2e.test", { name: "Bas Groen", company: "Hoveniers Groen (e2e)", stage: "new" }) }));
  check(klantEvent.status === 200 && klantEvent.json.uitkomst === "beschermd", `event over een klant (ook Inactief): beschermd (${JSON.stringify(klantEvent.json)})`);
  check(sql("select count(*) from public.acquisitie_contacten where email = 'bas@groen-e2e.test'") === "0", "geen koud contact aangemaakt voor de klant");
  check(sql("select payload is null from public.sellbird_events where id = 'evt_e2e_klant'") === "t", "inhoud van het event niet bewaard");
  check(sql("select bron from public.acquisitie_beschermd_gezien where email = 'bas@groen-e2e.test'") === "klantenbord", "vastgelegd als gezien");
  await wacht(800);
  check(mails().filter((m) => /bestaande relatie/i.test(m.subject || "")).length === 1, "team kreeg één waarschuwing");
  await stuur(event("evt_e2e_klant2", "reply.received", { person: persoon("p_e2e_k", "bas@groen-e2e.test", { company: "Hoveniers Groen (e2e)" }), intent: "interested", text: "Ja" }));
  await wacht(500);
  check(mails().filter((m) => /bestaande relatie/i.test(m.subject || "")).length === 1, "geen tweede waarschuwing");
  // 0070: wie alleen op de bellijst staat, mag Sellbird wel mailen (Rens, 14 dec 2026).
  sql("delete from public.leads where email = 'kim@bellen-e2e.test'; insert into public.leads (name, company, email) values ('Kim Bel (e2e)', 'Bellers BV (e2e)', 'kim@bellen-e2e.test')");
  const sync = await fetch(`${BASIS}/api/sellbird/nooit-benaderen`, { headers: { authorization: `Bearer ${process.env.SELLBIRD_SYNC_TOKEN}` } });
  const syncTekst = await sync.text();
  check(sync.status === 200 && syncTekst.split("\n").includes("groen-e2e.test"), "nooit-benaderen-lijst bevat het domein van de klant");
  check(!syncTekst.split("\n").includes("bellen-e2e.test"), "nooit-benaderen-lijst bevat het domein van een bellijst-lead niet (0070)");
  const belEvent = await stuur(event("evt_e2e_bel", "lead.created", { person: persoon("p_e2e_b", "kim@bellen-e2e.test", { name: "Kim Bel", company: "Bellers BV (e2e)", stage: "new" }) }));
  check(belEvent.status === 200 && belEvent.json.uitkomst === "verwerkt", `event over een bellijst-lead: gewoon verwerkt (${JSON.stringify(belEvent.json)})`);
  check((await fetch(`${BASIS}/api/sellbird/nooit-benaderen`)).status === 401, "nooit-benaderen-lijst zonder token: 401");

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", acceptDownloads: true });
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

  stap("Het bord");
  await page.goto(`${BASIS}/admin/acquisitie`);
  // De kop van het bord heet Pipeline; "Koude acquisitie · per e-mail" staat erboven als kicker.
  await page.waitForSelector("h1:has-text('Pipeline')");
  check(await page.locator("text=Koude acquisitie · per e-mail").count(), "kicker Koude acquisitie");
  check(await page.locator('nav a[href="/admin/acquisitie"]').count(), "Koude acquisitie staat in het menu");
  check(await page.locator("text=Klaar om toe te wijzen").count(), "strook Klaar om toe te wijzen");
  for (const f of ["Benaderd", "Gereageerd", "Afspraak", "Offerte", "Klant", "Afgewezen"]) check(await page.locator(`text=${f}`).count(), `kolom ${f}`);
  await shot(page, "01-bord");
  await page.locator("button:has-text('Ik pak hem op')").first().click();
  check(await tot("select eigenaar_email from public.acquisitie_leads where sellbird_person_id = 'p_e2e_1'", BEHEERDER.email) === BEHEERDER.email, "lead opgepakt: eigenaar is de testbeheerder");
  check(await tot("select count(*) from public.acquisitie_activiteiten a join public.acquisitie_leads l on l.id = a.lead_id where l.sellbird_person_id = 'p_e2e_1' and a.soort = 'toegewezen'", "1") === "1", "toewijzing in de tijdlijn");

  stap("Eén kaart per bedrijf (0073)");
  const tweede = await stuur(event("evt_e2e_lead2", "lead.created", { person: persoon("p_e2e_1b", "fatima@smit-e2e.test", { name: "Fatima Smit", title: "HR-manager", stage: "new" }) }));
  check(tweede.status === 200 && tweede.json.uitkomst === "verwerkt", `tweede persoon bij Hoveniers Smit verwerkt (${JSON.stringify(tweede.json)})`);
  check(sql("select count(*) from public.acquisitie_leads l join public.acquisitie_bedrijven b on b.id = l.bedrijf_id where b.naam = 'Hoveniers Smit (e2e)'") === "1", "nog steeds één lead voor Hoveniers Smit");
  check(sql("select count(*) from public.acquisitie_contacten c join public.acquisitie_bedrijven b on b.id = c.bedrijf_id where b.naam = 'Hoveniers Smit (e2e)'") === "2", "twee contacten bij Hoveniers Smit");
  check(sql("select count(*) from public.acquisitie_activiteiten a join public.acquisitie_contacten c on c.id = a.contact_id where c.email = 'fatima@smit-e2e.test' and a.soort = 'aangemaakt'") === "1", "tijdlijn weet dat Fatima erbij kwam");
  await page.goto(`${BASIS}/admin/acquisitie`);
  await page.waitForSelector("h1:has-text('Pipeline')");
  check((await page.locator('[draggable="true"]:has-text("Hoveniers Smit")').count()) === 1, "Hoveniers Smit staat één keer op het bord");
  check(await page.locator('[draggable="true"]:has-text("Hoveniers Smit"):has-text("Ruben Smit"):has-text("Fatima Smit")').count(), "beide contactpersonen op de kaart");
  await shot(page, "01b-kaart-twee-contacten");

  stap("Slepen naar Afspraak");
  const kaart = page.locator('[draggable="true"]:has-text("Hoveniers Smit")').first();
  const doel = page.locator('[data-fase="afspraak"]').first();
  if ((await kaart.count()) && (await doel.count())) {
    // Eerst de doelkolom in beeld: dragTo scrolt anders tussen het indrukken van de muis en de eerste
    // beweging, en Chromium kiest het sleepbron-element pas bij die beweging, op de oude muispositie.
    // Sinds de bordtegels (0072) is die scroll groot genoeg om op de kaart eronder uit te komen.
    await doel.scrollIntoViewIfNeeded();
    await kaart.dragTo(doel);
    check(await tot("select fase from public.acquisitie_leads where sellbird_person_id = 'p_e2e_1'", "afspraak") === "afspraak", "gesleept naar Afspraak");
    check(await tot("select count(*) from public.acquisitie_activiteiten a join public.acquisitie_leads l on l.id = a.lead_id where l.sellbird_person_id = 'p_e2e_1' and a.soort = 'fasewijziging' and a.bron = 'admin'", "1") === "1", "verslepen gelogd in de tijdlijn");
  } else check(false, "kaart en kolom om te slepen gevonden");

  stap("De leadpagina");
  const leadId = sql("select id from public.acquisitie_leads where sellbird_person_id = 'p_e2e_1'");
  await page.goto(`${BASIS}/admin/acquisitie/${leadId}`);
  await page.waitForSelector("text=Hoveniers Smit (e2e)");
  check(await page.locator("text=Klinkt goed, bel me maar.").count(), "antwoord in de tijdlijn");
  check(await page.locator("h2:has-text('Contactpersonen (2)')").count(), "leadpagina toont twee contactpersonen");
  check(await page.locator("article[aria-label='Fatima Smit']:has-text('HR-manager'):has-text('fatima@smit-e2e.test')").count(), "Fatima met functie en adres bij elkaar");
  // Rens, 14 dec 2026: "niet 5 keer dezelfde naam, max 1 keer met alle info". Buiten de tijdlijn staat een naam dus één keer.
  const keerBuitenTijdlijn = (naam) => page.evaluate((n) => {
    const alles = document.body.innerText.split(n).length - 1;
    const tijdlijn = (document.querySelector('section[aria-labelledby="tijdlijn-kop"]')?.innerText || "").split(n).length - 1;
    return alles - tijdlijn;
  }, naam);
  check((await keerBuitenTijdlijn("Fatima Smit")) === 1, `Fatima staat buiten de tijdlijn precies één keer op de pagina (${await keerBuitenTijdlijn("Fatima Smit")})`);
  check((await keerBuitenTijdlijn("Ruben Smit")) === 1, `Ruben staat buiten de tijdlijn precies één keer op de pagina (${await keerBuitenTijdlijn("Ruben Smit")})`);
  check(await page.locator("li:has-text('Acquisitieprogramma · Ruben Smit'):has-text('Klinkt goed')").count(), "tijdlijnregel zegt dat het antwoord van Ruben kwam");
  await page.click("summary:has-text('Contactpersoon toevoegen')");
  await page.fill('form[aria-label="Nieuwe contactpersoon"] input[name="naam"]', "Joris Smit");
  await page.fill('form[aria-label="Nieuwe contactpersoon"] input[name="functie"]', "Planner");
  await page.fill('form[aria-label="Nieuwe contactpersoon"] input[name="email"]', "joris@smit-e2e.test");
  await page.click('form[aria-label="Nieuwe contactpersoon"] button:has-text("Toevoegen")');
  await page.waitForSelector("h2:has-text('Contactpersonen (3)')", { timeout: 10000 });
  check(true, "contactpersoon met de hand toegevoegd");
  check(sql("select count(*) from public.acquisitie_activiteiten where lead_id = '" + leadId + "' and soort = 'aangemaakt' and inhoud like 'Contactpersoon toegevoegd: Joris Smit%'") === "1", "toevoeging in de tijdlijn");
  check(await page.locator(`a[href="/admin/offertes/nieuw?acquisitie=${leadId}"]`).count(), "knop Offerte maken");
  await page.fill('textarea[name="notitie"]', "Gebeld, afspraak volgende week dinsdag.");
  await page.click("button:has-text('Toevoegen')");
  await page.waitForSelector("text=Gebeld, afspraak volgende week dinsdag.", { timeout: 10000 });
  check(true, "notitie in de tijdlijn");
  await shot(page, "02-lead");

  stap("Offerte maken vanuit de lead");
  await page.goto(`${BASIS}/admin/offertes/nieuw?acquisitie=${leadId}`);
  await page.waitForLoadState("networkidle");
  check(await page.locator("text=Koude acquisitie").count(), "offerte-scherm weet dat het uit koude acquisitie komt");
  await shot(page, "03-offerte-nieuw");

  stap("Activiteit, cijfers, lijsten");
  await page.goto(`${BASIS}/admin/acquisitie/activiteit`);
  await page.waitForSelector("h1:has-text('Activiteit')");
  check(await page.locator("text=Gebeld, afspraak volgende week dinsdag.").count(), "notitie in de feed");
  check(await page.locator("text=Live").count(), "feed ververst zichzelf");
  await shot(page, "04-activiteit");
  await page.goto(`${BASIS}/admin/acquisitie/activiteit?wie=${encodeURIComponent("niemand@test.local")}`);
  check(await page.locator("text=Nog niets gebeurd").count(), "filter op teamlid zonder activiteit: leeg");

  await page.goto(`${BASIS}/admin/acquisitie/cijfers`);
  await page.waitForSelector("h2:has-text('Per week')");
  check(await page.locator("text=Per campagne").count(), "cijfers per campagne");
  check(await page.locator("td:has-text('Bouw Brabant Q4')").count(), "campagne uit de testleads");
  await shot(page, "05-cijfers");

  await page.goto(`${BASIS}/admin/acquisitie/lijsten`);
  await page.waitForSelector("h2:has-text('Lijst importeren')");
  const csv = path.join(UIT, "lijst.csv");
  fs.writeFileSync(csv, "Bedrijfsnaam;Plaats;Branche;Naam;E-mail\nGarage Hendriks (e2e);Venlo;Automotive;Kees Hendriks;kees@hendriks-e2e.test\nBakkerij Mol (e2e);Venlo;Food;;\nHoveniers Groen (e2e);Venlo;Groen;Bas;bas@groen-e2e.test\n");
  await page.setInputFiles('input[type="file"]', csv);
  await page.click("button:has-text('Importeren')");
  await page.waitForSelector("text=2 nieuwe bedrijven", { timeout: 15000 });
  check(true, "lijst geïmporteerd: 2 bedrijven");
  check(sql("select bron from public.acquisitie_bedrijven where naam = 'Garage Hendriks (e2e)'") === "import", "bron is import");
  check(sql("select count(*) from public.acquisitie_bedrijven where naam = 'Hoveniers Groen (e2e)'") === "0", "klant uit de lijst niet geïmporteerd");
  check(await page.locator("text=al bij React2u staan").count(), "import meldt de overgeslagen klant");
  await page.selectOption('select[aria-label="Plaats"]', "Venlo");
  await page.click('input[aria-label="Alles kiezen"]');
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("button:has-text('voor het acquisitieprogramma')")]);
  const uit = fs.readFileSync(await download.path(), "utf8").replace(/^﻿/, "");
  check(uit.split(/\r?\n/)[0].startsWith("email,first_name,last_name"), `export heeft de kolommen van sellbird import (${uit.split(/\r?\n/)[0]})`);
  check(uit.includes("kees@hendriks-e2e.test"), "export bevat het contact");
  await page.waitForSelector("text=1 bedrijven hebben nog geen contactpersoon");
  check(true, "bedrijf zonder contact gemeld");
  // Afgemelde contacten gaan nooit mee.
  await page.selectOption('select[aria-label="Plaats"]', "");
  await page.click("button:has-text('Selectie wissen')").catch(() => {});
  await page.fill('input[aria-label="Zoek op naam"]', "Zonnetje");
  await page.click('input[aria-label="Alles kiezen"]');
  await page.click("button:has-text('voor het acquisitieprogramma')");
  await page.waitForSelector("text=Geen bruikbare contacten", { timeout: 10000 });
  check(true, "afgemeld contact gaat niet mee in de export");
  await shot(page, "06-lijsten");

  stap("Persoonsgegevens wissen (alleen van die persoon)");
  await page.goto(`${BASIS}/admin/acquisitie/${leadId}`);
  await page.click("article[aria-label='Ruben Smit'] button:has-text('Bewerken')");
  await page.click("article[aria-label='Ruben Smit'] button:has-text('Gegevens wissen')");
  await page.waitForURL(/opgeslagen=acquisitie-gewist/, { timeout: 15000 });
  check(sql("select coalesce(naam, '') || coalesce(email, '') || ':' || (gewist_at is not null) from public.acquisitie_contacten where sellbird_id = 'p_e2e_1'") === ":true", "naam en e-mail van Ruben gewist");
  check(sql("select naam from public.acquisitie_contacten where email = 'fatima@smit-e2e.test'") === "Fatima Smit", "Fatima staat er nog gewoon");
  check(sql("select count(*) from public.acquisitie_activiteiten where lead_id = '" + leadId + "' and inhoud like '%bel me maar%'") === "0", "antwoordtekst van Ruben gewist");
  check(sql("select count(*) from public.acquisitie_activiteiten where lead_id = '" + leadId + "' and inhoud like 'Contactpersoon toegevoegd: Joris Smit%'") === "1", "regels over anderen blijven staan");
  check(sql("select count(*) from public.acquisitie_leads where id = '" + leadId + "'") === "1", "de kaart zelf blijft");
  check(sql("select count(*) from public.sellbird_events where payload::text like '%ruben@smit-e2e.test%'") === "0", "ruwe events zonder het adres");
  check(sql(`select count(*) from public.acquisitie_blokkades where email_hash = encode(sha256('ruben@smit-e2e.test'), 'hex')`) === "1", "adres op de blokkadelijst (als hash)");
  await shot(page, "07-gewist");
  const terug = await stuur(event("evt_e2e_terug", "reply.received", { person: persoon("p_e2e_1", "ruben@smit-e2e.test"), intent: "question", text: "Nog een vraag" }));
  check(terug.status === 200 && terug.json.uitkomst === "geblokkeerd", `nieuw event voor een gewist adres: geblokkeerd (${JSON.stringify(terug.json)})`);
  check(sql("select count(*) from public.acquisitie_contacten where email = 'ruben@smit-e2e.test'") === "0", "gewist contact komt niet terug");

  stap("Kaart verwijderen");
  await page.click("button:has-text('Kaart verwijderen')");
  await page.waitForURL(/opgeslagen=acquisitie-verwijderd/, { timeout: 15000 });
  check(sql(`select count(*) from public.acquisitie_leads where id = '${leadId}'`) === "0", "lead weg");

  stap("Meer dan 1000 leads: het bord toont ze allemaal (max_rows)");
  // Supabase geeft per verzoek hooguit 1000 rijen (e2e/supabase/config.toml, net als productie).
  // Op 15 december 2026 toonde het bord daardoor 1000 van de 2137 leads (lib/alleRijen.ts).
  sql(`with b as (
         insert into public.acquisitie_bedrijven (naam, sleutel, plaats, bron, segment)
         select 'Massabedrijf ' || g || ' (e2e)', 'massabedrijf ' || g || ' e2e', 'Zwolle', 'import', 'mkb' from generate_series(1, 1100) g
         returning id)
       insert into public.acquisitie_leads (bedrijf_id, bron) select id, 'e2e-massa' from b`);
  const totaalMkb = Number(sql("select count(*) from public.acquisitie_leads l join public.acquisitie_bedrijven b on b.id = l.bedrijf_id where b.segment = 'mkb'"));
  check(totaalMkb > 1100, `meer dan 1100 MKB-leads in de database (${totaalMkb})`);
  await page.goto(`${BASIS}/admin/acquisitie`);
  await page.waitForSelector("h1:has-text('Pipeline')");
  const getoond = await page.locator('nav[aria-label="Bord"] a[aria-current="page"]').innerText();
  check(getoond.includes(String(totaalMkb)), `bord MKB telt alle ${totaalMkb} leads (toont: ${getoond.replace(/\s+/g, " ")})`);
  await page.goto(`${BASIS}/admin/acquisitie/lijsten`);
  await page.waitForSelector("h2:has-text('Lijst importeren')");
  const totaalBedrijven = sql("select count(*) from public.acquisitie_bedrijven");
  const kop = await page.locator("#kop-bedrijven").innerText();
  check(kop.includes(`(${totaalBedrijven})`), `lijsten tellen alle ${totaalBedrijven} bedrijven (kop: ${kop})`);
  check(await page.locator("text=De eerste 1000 van").count(), "lijsten melden dat ze de eerste 1000 tonen");
  sql("delete from public.acquisitie_bedrijven where naam like 'Massabedrijf % (e2e)'");

  check(paginafouten.length === 0, `geen fouten in de browser${paginafouten.length ? `: ${paginafouten.join(" | ")}` : ""}`);
  await browser.close();
  console.log(fout.length ? `\n${fout.length} controle(s) mislukt:\n- ${fout.join("\n- ")}` : "\nKoude acquisitie: alles in orde.");
  process.exit(fout.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
