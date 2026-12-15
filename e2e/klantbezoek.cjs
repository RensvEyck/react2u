// Bezoek en route naar de offerte op de stamkaart (0071) van begin tot eind: een klant met een aanvraag via de
// site (het contactbericht draagt de bezoekershash van die dag), de offerte met haar tijdlijn en een dag waarop de
// klant zijn offertelink opende; het tabblad Bezoek met de herkenning, de kerncijfers, de heatmap, het weekdag-uurraster
// met het beste belmoment, de route in drie fasen en alle bezoeken; dan een echte anonieme bezoeker die eerst twee
// pagina's leest en daarna de offertelink opent, waarna zijn dag aan de klant hangt en de pagina's op de stamkaart
// staan; het overzicht Bezoek → Klanten; de knop Bezoek in het zijpaneel van het bord; en alles op een telefoon.
// Draaien via e2e/run.mjs (E2E_ALLEEN=klantbezoek).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { BASIS, UIT, BEHEERDER, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "klantbezoek");
fs.mkdirSync(SHOTS, { recursive: true });
const GEHEIM = geheim();
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));
const shot = (page, naam, opts = {}) => page.screenshot({ path: path.join(SHOTS, `${naam}.png`), fullPage: true, ...opts });
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function tot(q, verwacht, ms = 10000) {
  const eind = Date.now() + ms;
  let w = sql(q);
  while (w !== verwacht && Date.now() < eind) {
    await wacht(250);
    w = sql(q);
  }
  return w;
}
const teBreed = (p) => p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

// Vaste dagen in het verleden, zodat weekdag en uur niet van de testdag afhangen: dinsdag 1 december 2026 om
// 10:12 Nederlandse tijd (09:12Z) komt de aanvrager binnen via Google, woensdag opent hij de offertelink, donderdag tekent hij.
const H1 = "a1b2c3d4e5f60718a1b2c3d4e5f60718";
const H2 = "b2c3d4e5f60718a1b2c3d4e5f60718a1";
// Een lead op de bellijst die het formulier en de prijzen bekeek en een terugbelverzoek stuurde.
const H3 = "c3d4e5f60718a1b2c3d4e5f60718a1b2";
const RECOVER = `{"id":"a","sectie":"Aansluiting","label":"React2u Recover","kleur":"#E61674","naam":"Verzuimbegeleiding compleet","prijs":38.5,"eenheid":"medewerker_jaar","soort":"vast"}`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const paginafouten = [];
  page.on("pageerror", (e) => paginafouten.push(String(e)));

  stap("Een klant met een aanvraag via de site, een getekende offerte en een dag met de offertelink");
  sql("delete from public.offertes where bedrijf = 'Bakkerij Van Dijk' and status <> 'getekend'");
  sql("delete from public.klanten where sleutel = 'bakkerij van dijk'");
  sql(`delete from public.page_views where visitor_hash in ('${H1}', '${H2}', '${H3}')`);
  sql(`delete from public.sectie_weergaven where visitor_hash in ('${H1}', '${H2}', '${H3}') or path = '/werkgevers' or path like '/e2e-zo-start-je%'`);
  sql("delete from public.blocks where page_id in (select id from public.pages where slug like 'e2e-zo-start-je%'); delete from public.pages where slug like 'e2e-zo-start-je%'");
  sql("delete from public.contact_messages where email = 'piet@pieters.test'; delete from public.leads where email = 'piet@pieters.test'");
  sql("delete from public.contact_messages where email = 'anne@vandijk.test'");
  sql(`delete from public.conversions where visitor_hash = '${H1}'`);
  const [offerteId, nummer, token] = sql(`insert into public.offertes (vorm, bedrijf, contactpersoon, email, telefoon, medewerkers, regels, keuze, status, created_at, verstuurd_at, bekeken_at, aantal_bekeken, keuze_at, getekend_at, getekend_naam, getekend_functie, getekend_email, afzender_naam, afzender_email)
    values ('verzuimbegeleiding', 'Bakkerij Van Dijk', 'Anne van Dijk', 'anne@vandijk.test', '040 765 43 21', 9, '[${RECOVER}]', '["a"]', 'getekend', '2026-12-01T13:02:00Z', '2026-12-01T13:05:00Z', '2026-12-01T15:40:00Z', 2, '2026-12-03T09:14:00Z', '2026-12-03T09:15:00Z', 'Anne van Dijk', 'Eigenaar', 'anne@vandijk.test', 'Rens van Eyck', 'sales@react2u.nl')
    returning id || ' ' || nummer || ' ' || token`).split("\n")[0].split(" ");
  check(/^[a-f0-9]{48,}$/.test(token || ""), `offerte ${nummer} met een token`);
  sql(`delete from public.offerte_gebeurtenissen where offerte_id = '${offerteId}'`);
  sql(`insert into public.offerte_gebeurtenissen (offerte_id, soort, door, at) values
    ('${offerteId}', 'aangemaakt', 'rens@react2u.nl', '2026-12-01T13:02:00Z'),
    ('${offerteId}', 'verstuurd', 'rens@react2u.nl', '2026-12-01T13:05:00Z'),
    ('${offerteId}', 'bekeken', null, '2026-12-01T15:40:00Z'),
    ('${offerteId}', 'bekeken', null, '2026-12-02T09:10:00Z'),
    ('${offerteId}', 'getekend', 'Anne van Dijk', '2026-12-03T09:15:00Z')`);
  // De kaart op het bord: de offerte maakt hem meestal zelf; anders hier.
  let klant = sql("select id from public.klanten where sleutel = 'bakkerij van dijk'").trim();
  if (klant.length !== 36) {
    sql("insert into public.klanten (bedrijf, status, contactpersoon, eigenaar) values ('Bakkerij Van Dijk', 'klant', 'Anne van Dijk', 'Cindy')");
    klant = sql("select id from public.klanten where sleutel = 'bakkerij van dijk'").trim();
  }
  check(klant.length === 36, "één kaart voor Bakkerij Van Dijk");
  sql(`update public.klanten set status = 'klant', email = 'anne@vandijk.test', contactpersoon = 'Anne van Dijk', eigenaar = 'Cindy' where id = '${klant}'`);
  // Dinsdag: via Google op de plaatspagina, dan Recover, de tarieven, bellen geklikt, contact en de aanvraag.
  sql(`insert into public.page_views (path, referrer_host, visitor_hash, created_at) values
    ('/arbodienst-eindhoven', 'www.google.com', '${H1}', '2026-12-01T09:12:00Z'),
    ('/recover', null, '${H1}', '2026-12-01T09:14:00Z'),
    ('/verzuimabonnementen', null, '${H1}', '2026-12-01T09:17:00Z'),
    ('/contact', null, '${H1}', '2026-12-01T09:20:00Z'),
    ('/verzuimabonnementen', null, '${H2}', '2026-12-02T09:05:00Z'),
    ('/recover', null, '${H2}', '2026-12-02T09:08:00Z')`);
  // Op /werkgevers was het blok "Zo start je" (overstappen) die dag echt in beeld: een gemeten sectie (0075).
  sql(`insert into public.sectie_weergaven (path, sectie, visitor_hash, created_at) values ('/werkgevers', 'starten', '${H2}', '2026-12-02T09:06:00Z')`);
  // De lead: vanochtend het contactformulier en de prijzen bekeken, toen een terugbelverzoek gestuurd; staat niet op het bord, wel op de bellijst (beloofd voor vandaag).
  sql(`insert into public.leads (name, company, email, phone, status, follow_up_on, source) values ('Piet Pieters', 'Slagerij Pieters (e2e)', 'piet@pieters.test', '040-7654321', 'terugbellen', (now() at time zone 'Europe/Amsterdam')::date, 'website')`);
  sql(`insert into public.page_views (path, referrer_host, visitor_hash, created_at) values ('/contact', null, '${H3}', now() - interval '3 hours'), ('/verzuimabonnementen', null, '${H3}', now() - interval '178 minutes')`);
  sql(`insert into public.contact_messages (name, email, subject, message, visitor_hash, created_at) values ('Piet Pieters', 'piet@pieters.test', 'Terugbelverzoek', 'Bedrijf: Slagerij Pieters (e2e). Graag vanmiddag terugbellen.', '${H3}', now() - interval '177 minutes')`);
  sql(`insert into public.conversions (kind, path, visitor_hash, created_at) values ('bel', '/verzuimabonnementen', '${H1}', '2026-12-01T09:19:00Z')`);
  sql(`insert into public.contact_messages (name, email, subject, message, visitor_hash, created_at) values ('Anne van Dijk', 'anne@vandijk.test', 'Offerteaanvraag: React2u Recover', 'Graag een offerte voor 9 medewerkers.', '${H1}', '2026-12-01T09:21:00Z')`);
  check(sql("select count(*) from public.contact_messages where email = 'anne@vandijk.test' and visitor_hash is not null") === "1", "het contactbericht draagt de bezoekershash (0071)");
  // Woensdag opende iemand van de bakkerij de offertelink: dat legde de dag vast.
  sql(`insert into public.klant_bezoekers (klant_id, visitor_hash, bron, bron_id, eerste_at, laatste_at, aantal) values ('${klant}', '${H2}', 'offerte', '${offerteId}', '2026-12-02T09:10:00Z', '2026-12-02T09:10:00Z', 1)`);

  stap("Inloggen met tweestaps");
  await page.goto(`${BASIS}/admin/login`);
  await page.fill("#login-email", BEHEERDER.email);
  await page.fill("#login-wachtwoord", BEHEERDER.wachtwoord);
  await page.click("button.abtn");
  await page.waitForSelector('input[autocomplete="one-time-code"]', { timeout: 30000 });
  await page.fill('input[autocomplete="one-time-code"]', totp(GEHEIM));
  await page.click("button.abtn:not([disabled])");
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 30000 });

  stap("Het tabblad Bezoek op de stamkaart");
  await page.goto(`${BASIS}/admin/klanten/${klant}?tab=bezoek`);
  await page.waitForSelector("[data-bezoektab]");
  check(await page.locator("h1:has-text('Bakkerij Van Dijk')").count(), "de stamkaart van de bakkerij");
  const badge = (await page.locator('a[href$="?tab=bezoek"]').innerText()).replace(/\s+/g, " ").trim();
  check(badge === "Bezoek 2", `tab Bezoek met het aantal bezoeken als badge (${badge})`);
  check(await page.locator("text=opende de offertelink").count() && (await page.locator("text=stuurde een aanvraag").count()), "herkenning: opende de offertelink, stuurde een aanvraag");
  const cellen = await page.locator("[data-heat]").count();
  const warm = await page.locator("[data-heat]:not([data-heat='0'])").count();
  check(cellen >= 12 && warm >= 4, `heatmap: ${cellen} cellen, ${warm} bezocht`);
  const recover = await page.locator("[data-heat][data-path='/recover']").getAttribute("data-heat");
  const tarieven = await page.locator("[data-heat][data-path='/verzuimabonnementen']").getAttribute("data-heat");
  check(Number(recover) >= 1 && Number(tarieven) >= Number(recover), `Recover en de tarieven zijn de warmste cellen (${recover}, ${tarieven})`);
  check((await page.locator("[data-heat='0'][data-path='/']").count()) === 1, "de startpagina staat er als nooit bezocht (stippellijn)");
  const belmoment = (await page.locator("[data-belmoment]").innerText()).replace(/\s+/g, " ");
  check(/dinsdag tussen 10 en 12 uur/.test(belmoment), `beste belmoment: ${belmoment.slice(0, 70)}…`);
  const stappen = await page.locator(`[data-route="${offerteId}"] [data-stap]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-stap")));
  check(stappen.join(",") === "binnenkomst,pagina,pagina,klik,pagina,aanvraag,aangemaakt,verstuurd,bekeken,sessie,gekozen,getekend", `de route in volgorde: ${stappen.join(" → ")}`);
  const route = await page.locator(`[data-route="${offerteId}"]`).innerText();
  check(/via Google/i.test(route) || /google/i.test(route), "de binnenkomst noemt Google");
  check(/bleef 2 min/.test(route) && /bleef 3 min/.test(route), "verblijfsduur per pagina");
  check(/Keek ook naar/.test(route), "de sessie tussen verstuurd en getekend: keek ook naar…");
  check(/getekend/.test(route) && /Anne van Dijk/.test(route), "getekend door Anne van Dijk");
  check(/doorlooptijd/.test(route) && /2 dagen/.test(route), "doorlooptijd van aanvraag tot handtekening: 2 dagen");
  check(await page.locator("details summary:has-text('pagina')").count() >= 2, "alle bezoeken, open te klappen");
  const tegel = async (key) => ((await page.locator(`[data-interesse-blok] [data-interesse="${key}"]`).innerText()) || "").replace(/\s+/g, " ");
  const bekeken = async (key) => page.locator(`[data-interesse-blok] [data-interesse="${key}"]`).getAttribute("data-bekeken");
  check((await bekeken("contact")) === "ja" && (await bekeken("prijzen")) === "ja" && (await bekeken("overstappen")) === "ja", "interesse: contactformulier, prijzen en overstappen alle drie bekeken");
  check(/2× bekeken/.test(await tegel("prijzen")) && /Eén keer bekeken/.test(await tegel("overstappen")), `interesse: prijzen twee keer, overstappen één keer (${(await tegel("prijzen")).slice(0, 40)})`);
  await shot(page, "01-bezoek-tab");
  await page.locator(`[data-route="${offerteId}"]`).screenshot({ path: path.join(SHOTS, "02-route.png") });

  stap("Een echte bezoeker: leest twee pagina's en opent dan de offertelink");
  // Een ander IP (via x-forwarded-for, zoals Vercel het meestuurt) en een gewone browser: géén collega, géén bot.
  const bezoeker = await browser.newContext({
    viewport: { width: 1280, height: 800 }, locale: "nl-NL",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    extraHTTPHeaders: { "x-forwarded-for": "203.0.113.45" },
  });
  const bp = await bezoeker.newPage();

  // Het blok "Zo start je" (#starten) telt pas als het echt in beeld was. Een eigen testpagina (unieke slug: de
  // site bewaart een gerenderde pagina een dag) met twee blokken erboven, zodat het onder de vouw begint.
  const slug = `e2e-zo-start-je-${Date.now().toString(36)}`;
  const pagina = sql(`insert into public.pages (slug, title, published, sort) values ('${slug}', 'Zo start je (e2e)', true, 990) returning id`).trim().split("\n")[0];
  const punten = JSON.stringify({ eyebrow: "Waarom", heading: "Zes redenen", text: "Een blok om ruimte te maken boven het blok dat we meten.", bg: "#ffffff", items: Array.from({ length: 6 }, (_, i) => ({ titel: `Reden ${i + 1}`, tekst: "Een vaste casemanager, een open prijslijst en een bedrijfsarts die je kent. ".repeat(3) })) });
  const vragen = JSON.stringify({ eyebrow: "Vragen", heading: "Veelgestelde vragen", text: "Nog een blok erboven.", phone: "085 620 58 00", items: Array.from({ length: 6 }, (_, i) => ({ question: `Vraag ${i + 1}?`, answer: "Een antwoord." })) });
  const starten = JSON.stringify({ anchor: "starten", eyebrow: "Zo start je", heading: "Overstappen in vier stappen", text: "Al een arbodienst? Overstappen is minder werk dan je denkt.", steps: [1, 2, 3, 4].map((i) => ({ title: `Stap ${i}`, text: "Wat er in deze stap gebeurt." })) });
  sql(`insert into public.blocks (page_id, type, label, sort, data) values
    ('${pagina}', 'bcPunten', 'Ruimte', 0, $j$${punten}$j$::jsonb),
    ('${pagina}', 'dgVragen', 'Ruimte', 1, $j$${vragen}$j$::jsonb),
    ('${pagina}', 'dgStarten', 'Zo start je', 2, $j$${starten}$j$::jsonb)`);
  const sectieMeldingen = [];
  bp.on("request", (r) => {
    if (r.url().endsWith("/api/track") && r.method() === "POST" && /"sectie"/.test(r.postData() || "")) sectieMeldingen.push(JSON.parse(r.postData()));
  });
  await bp.goto(`${BASIS}/${slug}`);
  await bp.waitForSelector("#starten");
  const onderVouw = await bp.evaluate(() => document.getElementById("starten").getBoundingClientRect().top > window.innerHeight);
  check(onderVouw, "het blok Zo start je begint onder de vouw");
  // Er voorbij scrollen: even in beeld en weer weg. Dat telt niet.
  await bp.evaluate(() => document.getElementById("starten").scrollIntoView({ block: "center", behavior: "instant" }));
  await bp.waitForTimeout(400);
  await bp.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await bp.waitForTimeout(2600);
  check(sectieMeldingen.length === 0, `voorbijscrollen telt niet (${sectieMeldingen.length} meldingen)`);
  // Blijven kijken: na twee seconden één melding, en daarna niet nog een.
  await bp.evaluate(() => document.getElementById("starten").scrollIntoView({ block: "center", behavior: "instant" }));
  const t0 = Date.now();
  while (!sectieMeldingen.length && Date.now() - t0 < 8000) await bp.waitForTimeout(200);
  const wachttijd = Date.now() - t0;
  check(sectieMeldingen.length === 1 && sectieMeldingen[0].sectie === "starten" && sectieMeldingen[0].path === `/${slug}`, `in beeld: de tracker meldt #starten op /${slug}`);
  check(wachttijd >= 1800, `pas na twee seconden in beeld (${wachttijd} ms)`);
  await bp.waitForTimeout(2500);
  check(sectieMeldingen.length === 1, "één melding per paginabezoek");
  // De server: dezelfde daghash als het bezoek; een sectie die niet op de lijst staat, gaat er niet in.
  for (const [sectie, p] of [["starten", `/${slug}`], ["starten", "/werkgevers"], ["onbekend", "/werkgevers"]]) {
    const antw = await bezoeker.request.post(`${BASIS}/api/track`, { data: { sectie, path: p, consent: null } });
    check(antw.status() === 204, `/api/track sectie ${sectie} op ${p}: ${antw.status()}`);
  }
  check((await tot(`select count(*) from public.sectie_weergaven where path = '/werkgevers' and sectie = 'starten' and created_at > now() - interval '5 minutes'`, "1")) === "1", "de sectie op /werkgevers staat in sectie_weergaven");
  check(sql(`select count(*) from public.sectie_weergaven where sectie <> 'starten'`) === "0", "een sectie buiten de lijst wordt niet opgeslagen");
  check(sql(`select count(*) from public.page_views where path like '%#%'`) === "0", "een sectie is geen paginaweergave");

  const vooraf = Number(sql("select count(*) from public.page_views where created_at > now() - interval '5 minutes'"));
  await bp.goto(`${BASIS}/recover`);
  await bp.waitForLoadState("networkidle");
  await bp.goto(`${BASIS}/verzuimabonnementen`);
  await bp.waitForLoadState("networkidle");
  // De VisitTracker meldt elke pagina met een keepalive-fetch; in headless Chromium komt die niet altijd met de
  // nagemaakte user-agent aan (en een "headless" user-agent is voor /api/track een bot). Daarom melden we de twee
  // weergaven hier ook zelf, precies zoals de tracker dat doet, met dezelfde headers als de browser van deze bezoeker.
  for (const p of ["/recover", "/verzuimabonnementen"]) {
    const antw = await bezoeker.request.post(`${BASIS}/api/track`, { data: { path: p, referrer: null, missing: false, consent: null } });
    check(antw.status() === 204, `/api/track ${p}: ${antw.status()}`);
  }
  const na = Number(await tot("select count(*) from public.page_views where created_at > now() - interval '5 minutes'", String(vooraf + 2)).then((w) => (Number(w) >= vooraf + 2 ? w : sql("select count(*) from public.page_views where created_at > now() - interval '5 minutes'"))));
  check(na >= vooraf + 2, `weergaven geregistreerd met de daghash (${na - vooraf})`);
  await bp.goto(`${BASIS}/offerte/${token}`);
  await bp.waitForSelector(`text=${nummer}`, { timeout: 30000 });
  check((await tot(`select count(*) from public.klant_bezoekers where klant_id = '${klant}' and bron = 'offerte'`, "2")) === "2", "de offertelink koppelde de dag van de bezoeker aan de klant");
  const echteHash = sql(`select visitor_hash from public.klant_bezoekers where klant_id = '${klant}' and visitor_hash <> '${H2}'`).trim();
  const metHash = Number(sql(`select count(*) from public.page_views where visitor_hash = '${echteHash}'`));
  check(/^[a-f0-9]{32}$/.test(echteHash) && metHash >= 2, `dezelfde hash als de weergaven (${metHash}): de pagina's van vandaag horen nu bij de klant`);
  check(sql(`select count(*) from public.sectie_weergaven where visitor_hash = '${echteHash}' and path = '/werkgevers'`) === "1", "de sectie draagt dezelfde daghash als het bezoek");
  check(sql(`select count(*) from public.page_views where visitor_hash = '${echteHash}' and company is not null`) === "0" && sql(`select count(*) from public.klant_bezoekers where visitor_hash like '%203.0.113%'`) === "0", "nergens een IP-adres opgeslagen");
  // Nog een keer openen: hetzelfde record, de teller loopt op.
  await bp.reload();
  await bp.waitForSelector(`text=${nummer}`);
  check((await tot(`select aantal from public.klant_bezoekers where visitor_hash = '${echteHash}'`, "2")) === "2", "een tweede keer openen telt op in hetzelfde record");
  await bezoeker.close();

  stap("De stamkaart toont nu ook het bezoek van vandaag");
  await page.reload();
  await page.waitForSelector("[data-bezoektab]");
  const badge2 = (await page.locator('a[href$="?tab=bezoek"]').innerText()).replace(/\s+/g, " ").trim();
  check(badge2 === "Bezoek 3", `drie bezoeken (${badge2})`);
  check((await page.locator("[data-bezoektab] details").count()) === 3, "drie bezoeken in de lijst, het bezoek van vandaag erbij");
  check(/3× bekeken/.test(await tegel("prijzen")), "interesse: de prijzen nu drie keer bekeken");
  check(/2× bekeken/.test(await tegel("overstappen")) && /\/werkgevers#starten/.test(await tegel("overstappen")), `interesse: overstappen nu twee keer, het blok op /werkgevers (${(await tegel("overstappen")).slice(0, 60)})`);
  await page.locator("[data-interesse-blok]").screenshot({ path: path.join(SHOTS, "10-tegels-overstappen.png") });
  const recover2 = await page.locator("[data-heat][data-path='/recover']").getAttribute("data-heat");
  check(Number(recover2) >= Number(recover), `Recover is warmer geworden (${recover} → ${recover2})`);
  await shot(page, "03-bezoek-tab-na-link");

  stap("Een collega die zijn eigen link opent telt niet mee");
  const voorCollega = sql(`select count(*) from public.klant_bezoekers where klant_id = '${klant}'`);
  await page.goto(`${BASIS}/offerte/${token}`, { referer: undefined });
  await page.waitForSelector(`text=${nummer}`);
  await wacht(1500);
  check(sql(`select count(*) from public.klant_bezoekers where klant_id = '${klant}'`) === voorCollega, "geen koppeling voor de ingelogde collega");

  stap("Bezoek → Klanten");
  await page.goto(`${BASIS}/admin/bezoek/klanten`);
  await page.waitForSelector("h1:has-text('Bezoek')");
  check(await page.locator(`tr[data-klant-bezoek="${klant}"]`).count(), "de bakkerij staat in de lijst per klant");
  check(await page.locator(`tr[data-klant-bezoek="${klant}"] a[href="/admin/klanten/${klant}?tab=bezoek"]`).count(), "met een link naar het tabblad Bezoek");
  check((await page.locator("[data-heat]:not([data-heat='0'])").count()) >= 3, "heatmap over alle klanten");
  check(await page.locator("text=Routes met aanvraag").count() && (await page.locator("text=1 getekend").count()), "routes met aanvraag: 1, getekend 1");
  check(await page.locator("text=Waar routes beginnen").count() && (await page.locator("text=Laatste pagina vóór de aanvraag").count()), "ranglijsten: waar routes beginnen en de laatste pagina vóór de aanvraag");
  const aanvragers = Number(await page.locator('[data-trechter-groep="aanvragers"]').getAttribute("data-totaal"));
  const trechterTekst = (await page.locator("[data-trechter]").innerText()).replace(/\s+/g, " ");
  // Piet (vanochtend) stuurde een aanvraag en bekeek de prijzen; de bakkerij (1 december) valt buiten of binnen de negentig dagen, dus minstens één.
  check(aanvragers >= 1 && /Bekeek de prijzen/.test(trechterTekst) && /Stuurde een aanvraag/.test(trechterTekst), `trechter: ${aanvragers} aanvrager(s), met de prijzen en overstappen erbij`);
  check(await page.locator(`tr[data-klant-bezoek="${klant}"] [data-interesse="prijzen"]`).count(), "per klant: de interessechips in de tabel");
  await shot(page, "04-bezoek-klanten");

  stap("De knop Bezoek in het zijpaneel van het bord");
  await page.goto(`${BASIS}/admin/klantenbord`);
  await page.waitForSelector(`#klant-${klant}`);
  check(await page.locator(`#klant-${klant} [data-interesse="prijzen"]`).count() && (await page.locator(`#klant-${klant} [data-interesse="overstappen"]`).count()), "op de kaart: chips prijzen en overstappen");
  await page.locator(`#klant-${klant}`).screenshot({ path: path.join(SHOTS, "06-kaart-interesse.png") });
  await page.click(`#klant-${klant}[role="button"], #klant-${klant}`);
  await page.waitForSelector("aside[role=dialog] h2:has-text('Bakkerij Van Dijk')", { timeout: 15000 });
  const knop = await page.waitForSelector(`aside[role=dialog] a[href="/admin/klanten/${klant}?tab=bezoek"]`, { timeout: 10000 }).catch(() => null);
  check(Boolean(knop), "het zijpaneel heeft naast Stamkaart een knop Bezoek");
  check(await page.locator('aside[role=dialog] [data-paneel-interesse] [data-interesse="contact"]').count(), "in het zijpaneel: de interesse met het contactformulier");
  await page.locator("aside[role=dialog] header").first().screenshot({ path: path.join(SHOTS, "08-paneel-interesse.png") });

  stap("De bellijst in de werkrij: de lead die de prijzen bekeek");
  await page.goto(`${BASIS}/admin/klantenbord/vandaag`);
  await page.waitForSelector('ol[aria-label="Bellijst"]', { timeout: 20000 });
  const pietRij = page.locator('ol[aria-label="Bellijst"] li:has-text("Slagerij Pieters (e2e)")');
  check(await pietRij.count(), "Slagerij Pieters staat op de bellijst van vandaag");
  check((await pietRij.locator('[data-interesse="contact"]').count()) && (await pietRij.locator('[data-interesse="prijzen"]').count()) && !(await pietRij.locator('[data-interesse="overstappen"]').count()), "bij de lead: chips contactformulier en prijzen, niet overstappen");
  await pietRij.screenshot({ path: path.join(SHOTS, "07-bellijst-interesse.png") });

  stap("Het Postvak IN: wat de afzender die dag nog meer bekeek");
  await page.goto(`${BASIS}/admin/postvak-in`);
  await page.waitForSelector("h1");
  const pietBericht = page.locator('div.acard:has-text("piet@pieters.test")').first();
  check(await pietBericht.locator("[data-bericht-interesse]").count() && /Bekeek ook de prijzen/.test((await pietBericht.innerText()).replace(/\s+/g, " ")), "bij het terugbelverzoek: bekeek ook de prijzen");
  await pietBericht.screenshot({ path: path.join(SHOTS, "09-postvak-interesse.png") });

  stap("Op een telefoon");
  const tel = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "nl-NL", reducedMotion: "reduce", storageState: await ctx.storageState() });
  const tp = await tel.newPage();
  await tp.goto(`${BASIS}/admin/klanten/${klant}?tab=bezoek`);
  await tp.waitForSelector("[data-bezoektab]");
  check(!(await teBreed(tp)), "het tabblad Bezoek scrolt niet opzij op een telefoon");
  await shot(tp, "05-telefoon");
  await tp.goto(`${BASIS}/admin/bezoek/klanten`);
  await tp.waitForSelector("h1:has-text('Bezoek')");
  check(!(await teBreed(tp)), "Bezoek → Klanten scrolt niet opzij op een telefoon");
  await tel.close();

  sql(`delete from public.blocks where page_id = '${pagina}'; delete from public.pages where id = '${pagina}'`);

  check(paginafouten.length === 0, paginafouten.length ? `paginafouten: ${paginafouten.join(" | ")}` : "geen fouten in de browserconsole");

  await browser.close();
  if (fout.length) {
    console.log(`\n${fout.length} controle(s) mislukt:\n - ${fout.join("\n - ")}`);
    process.exit(1);
  }
  console.log("\nAlles goed.");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
