// CM-overleg (0053) van begin tot eind: het recht overleg en de policies, het beheer plant het overleg uit het ritme
// (met de vaste punten), de kaart van Nederland met klanten per casemanager en het werkgebied (lagen aan en uit, een
// casemanager uitlichten, wie nog niet op de kaart staat), een werknemer in Mijn React2u die een punt inbrengt en
// weghaalt, het beheer dat afvinkt wat besproken is en een actiepunt maakt, de werknemer die het op het dashboard ziet
// en afvinkt, de werknemer die zichzelf notulist maakt (0065) en notuleert (elk veld bewaart zichzelf, overige
// aantekeningen), collega's die meelezen en het notuleren overnemen, sinds 0076 de aanwezigen aanklikken bij de
// check-in, Dossiers als één algemeen veld, een punt doorzetten en de notulist die afrondt (archief, het volgende
// overleg uit het ritme, alleen doorgezette punten gaan mee), de herinnering per mail de werkdag ervoor, het ritme
// aanpassen, en 390 px zonder zijwaarts scrollen.
// Verzonnen klanten en collega's. Draaien via e2e/run.mjs (E2E_ALLEEN=overleg).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { BASIS, UIT, BEHEERDER, mails, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "overleg");
fs.mkdirSync(SHOTS, { recursive: true });
const GEHEIM = geheim();
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function totDat(f, ms = 15000) {
  for (const eind = Date.now() + ms; Date.now() < eind; await wacht(300)) if (f()) return true;
  return false;
}

const LOTTE = { id: "bbbbbbbb-0000-4000-8000-000000000004", email: "lotte@react2u.test", wachtwoord: "Test-wachtwoord-321", naam: "Lotte Visser" };
const RENS_ID = "aaaaaaaa-0000-4000-8000-000000000001";
const vandaag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const DAG = 86_400_000;
const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAG).toISOString().slice(0, 10);
const weekdag = (d) => ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
const herinneringVoor = (d) => plus(d, weekdag(d) === 5 ? 3 : weekdag(d) === 6 ? 2 : 1);
// Hetzelfde als volgendeDatum in lib/overleg.ts zonder eerder overleg: de eerstvolgende dinsdag na vandaag.
const eersteDinsdag = (() => { let d = plus(vandaag, 1); while (weekdag(d) !== 2) d = plus(d, 1); return d; })();

const KLANTEN = [
  ["Bakkerij De Korenaar", "klant", "Fleur", 12, "5611 AB", "Eindhoven"],
  ["Garage Van Dijk", "klant", "Fleur", 30, "5612", null],
  ["Drukkerij Het Blad", "inrichten", "Jasper", 50, "5038", "Tilburg"],
  ["Zonder Adres BV", "klant", "Jasper", 8, null, null],
  ["Haven Logistiek", "klant", "Sanne", 80, "3011", "Rotterdam"],
  ["Kantoor Hofstad", "akkoord", "Sanne", 20, null, "Den Haag"],
  ["Nog Te Verdelen BV", "klant", null, 15, "6511", "Nijmegen"],
  ["Alleen Een Lead BV", "lead", "Fleur", 99, "5611", "Eindhoven"],
];
const lit = (v) => (v === null ? "null" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

async function stelAuthenticatorIn(email, wachtwoord) {
  const { createClient } = require("@supabase/supabase-js");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { error: e1 } = await sb.auth.signInWithPassword({ email, password: wachtwoord });
  if (e1) throw e1;
  const { data, error: e2 } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `e2e-overleg-${Date.now()}` });
  if (e2) throw e2;
  const { error: e3 } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) });
  if (e3) throw e3;
  return data.totp.secret;
}

async function inloggen(page, email, wachtwoord, secret) {
  await page.goto(`${BASIS}/admin/login`);
  await page.fill("#login-email", email);
  await page.fill("#login-wachtwoord", wachtwoord);
  await page.click("button.abtn");
  await page.waitForSelector('input[autocomplete="one-time-code"]', { timeout: 30000 });
  await page.fill('input[autocomplete="one-time-code"]', totp(secret));
  await page.click("button.abtn:not([disabled])");
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"), { timeout: 30000 });
}

function alsCollega(userId, email, q) {
  return sql(`set role authenticated; set request.jwt.claim.sub = '${userId}'; set request.jwt.claims = '{"sub":"${userId}","role":"authenticated","email":"${email}","aal":"aal2"}'; ${q}`).split("\n").pop();
}
const mag = (f) => { try { f(); return true; } catch { return false; } };
const overloop = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

(async () => {
  stap("Database: het recht, het ritme, de testcollega en klanten op de kaart");
  sql(`delete from public.cm_overleggen;
update public.cm_ritme set elke_weken = 2, weekdag = 2, tijd = '09:30', duur_minuten = 60, locatie = 'Kantoor Eindhoven',
  vaste_punten = array['Check in', 'Dossiers', 'Klanten', 'Punten voor het MT-overleg', 'Behoeftes', 'Vakantie en verlof'];
delete from public.klanten where bedrijf in (${KLANTEN.map((k) => lit(k[0])).join(", ")});
delete from public.medewerkers where user_id = '${LOTTE.id}';
delete from public.admins where user_id = '${LOTTE.id}'; delete from auth.identities where user_id = '${LOTTE.id}'; delete from auth.users where id = '${LOTTE.id}';
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
values ('00000000-0000-0000-0000-000000000000', '${LOTTE.id}', 'authenticated', 'authenticated', '${LOTTE.email}', extensions.crypt('${LOTTE.wachtwoord}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '${LOTTE.id}', '${LOTTE.id}', '{"sub":"${LOTTE.id}","email":"${LOTTE.email}"}', 'email', now(), now(), now());
insert into public.admins (user_id, email, role_id, invited_at) select '${LOTTE.id}', '${LOTTE.email}', id, now() from public.roles where key = 'werknemer';
insert into public.medewerkers (naam, functie, user_id) values ('${LOTTE.naam}', 'Casemanager Verzuim', '${LOTTE.id}');
insert into public.klanten (bedrijf, status, casemanager, medewerkers, bezoek_postcode, bezoek_plaats) values
${KLANTEN.map((k) => `(${k.map(lit).join(", ")})`).join(",\n")};`);
  check(sql("select permissions::text from public.roles where key = 'werknemer'") === "{weekevaluatie,overleg,ideeen,waarneming,documenten}", "de rol werknemer heeft het recht overleg (en sinds 0055 het ideeënbord, sinds 0060 de waarneming, sinds 0078 de documenten)");
  check(sql("select 'overleg' = any(permissions) from public.roles where key = 'superadmin'") === "t" && sql("select 'overleg' = any(permissions) from public.roles where key = 'beheerder'") === "t", "de super admin en de beheerder ook");
  check(sql("select coalesce('overleg' = any(permissions), false) from public.roles where key = 'redacteur'") === "f", "de redacteur niet");
  check(!mag(() => sql("set role anon; select count(*) from public.cm_overleggen")), "anon leest geen overleggen");
  check(sql("select has_function_privilege('anon', 'public.cm_kaart()', 'execute')") === "f" && sql("select has_function_privilege('authenticated', 'public.cm_kaart()', 'execute')") === "t", "anon kan de kaart niet opvragen, een ingelogde collega wel");
  check(sql("select has_function_privilege('anon', 'public.cm_notulist_kiezen(uuid,uuid,text)', 'execute')::text || has_function_privilege('anon', 'public.cm_aantekeningen_zetten(uuid,text)', 'execute')::text") === "falsefalse" && sql("select has_function_privilege('authenticated', 'public.cm_notulist_kiezen(uuid,uuid,text)', 'execute')") === "t", "notulist kiezen en aantekeningen (0065): niet voor anon, wel voor een ingelogde collega");
  const kaartTelling = alsCollega(LOTTE.id, LOTTE.email, `select count(*) from public.cm_kaart() where bedrijf in (${KLANTEN.map((k) => lit(k[0])).join(", ")})`);
  check(kaartTelling === "7", `de werknemer krijgt de zeven echte klanten voor de kaart, niet de lead (${kaartTelling})`);
  check(!mag(() => alsCollega(LOTTE.id, LOTTE.email, "insert into public.cm_overleggen (datum) values (now())")), "een werknemer plant zelf geen overleg");
  check(!mag(() => alsCollega(LOTTE.id, LOTTE.email, "select count(*) from public.klanten")) || alsCollega(LOTTE.id, LOTTE.email, "select count(*) from public.klanten") === "0", "en leest de klantenlijst zelf niet");
  const geheimLotte = await stelAuthenticatorIn(LOTTE.email, LOTTE.wachtwoord);

  const browser = await chromium.launch();
  const paginafouten = [];
  const nieuwePagina = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => paginafouten.push(String(e)));
    page.on("dialog", (d) => d.accept().catch(() => {}));
    return page;
  };
  const b = await nieuwePagina();
  const w = await nieuwePagina();

  stap("Het beheer plant het overleg uit het ritme");
  await inloggen(b, BEHEERDER.email, BEHEERDER.wachtwoord, GEHEIM);
  await b.goto(`${BASIS}/admin`);
  check(await b.locator('aside nav a[href="/admin/overleg"]').count(), "CM-overleg in het menu van het beheer");
  await b.goto(`${BASIS}/admin/overleg`);
  await b.waitForSelector("h1:has-text('CM-overleg')");
  check((await b.locator("#volgend-kop").innerText()).includes("Nog niet gepland"), "nog geen overleg gepland");
  check((await b.inputValue("#plan-datum")) === eersteDinsdag && (await b.inputValue("#plan-tijd")) === "09:30" && (await b.inputValue("#plan-eind")) === "10:30" && (await b.inputValue("#plan-locatie")) === "Kantoor Eindhoven", `het ritme stelt de eerstvolgende dinsdag van 09:30 tot 10:30 voor (${eersteDinsdag})`);
  await b.fill("#plan-eind", "10:45");
  await b.click("button:has-text('Overleg plannen')");
  await b.waitForURL(/opgeslagen=overleg-gepland/, { timeout: 20000 });
  const OVERLEG = sql("select id from public.cm_overleggen where afgerond_at is null");
  check(sql(`select to_char(datum at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI') || '-' || to_char(einde at time zone 'Europe/Amsterdam', 'HH24:MI') || '|' || locatie from public.cm_overleggen where id = '${OVERLEG}'`) === `${eersteDinsdag} 09:30-10:45|Kantoor Eindhoven`, "gepland in Nederlandse tijd, van tot, met de plek");
  check(sql(`select string_agg(titel, '|' order by sort) from public.cm_agendapunten where overleg_id = '${OVERLEG}' and vast`) === "Check in|Dossiers|Klanten|Punten voor het MT-overleg|Behoeftes|Vakantie en verlof", "met de structurele punten van het team op de agenda");
  check((await b.locator("#volgend-kop").innerText()).toLowerCase().includes("dinsdag") && (await b.locator("#volgend").innerText()).includes("09:30 tot 10:45"), "de kop noemt de dag en de tijd van tot");
  // Aanwezigen en notulist: de werknemer notuleert.
  await b.locator("#bezetting-formulier label:has(input[value='" + LOTTE.id + "'])").click();
  await b.locator("#bezetting-formulier label:has(input[value='" + RENS_ID + "'])").click();
  await b.fill("#bezet-extra", "Gast van een partner");
  check(await b.locator("#bezet-notulist").count(), "het beheer kan een notulist kiezen, maar laat dat hier aan het team");
  await b.click("#bezetting-formulier button:has-text('Bewaren')");
  await b.waitForURL(/opgeslagen=overleg-bezetting/, { timeout: 20000 });
  check(sql(`select string_agg(naam || ':' || coalesce(user_id::text, '-'), '|' order by sort) from public.cm_aanwezigen where overleg_id = '${OVERLEG}'`).split("|").length === 3, "drie aanwezigen bewaard, waarvan één zonder inlog");
  check(sql(`select coalesce(notulist::text, '-') from public.cm_overleggen where id = '${OVERLEG}'`) === "-", "nog geen notulist: die kiest het team zelf tijdens het overleg");
  check((await b.locator("#bezetting").innerText()).includes(LOTTE.naam) && (await b.locator("#bezetting").innerText()).includes("Gast van een partner") && (await b.locator("#bezetting").innerText()).includes("Nog niet gekozen"), "aanwezigen staan bij het overleg, de notulist nog niet");

  stap("De kaart van Nederland");
  const kaart = b.locator("#verdeling-kaart");
  check((await kaart.locator("path").count()) >= 342, "alle gemeenten staan op de kaart");
  const punten = await kaart.locator(".kaart-punt").evaluateAll((cs) => cs.map((c) => c.getAttribute("data-klant")).filter((n) => n !== null));
  const testPunten = punten.filter((n) => KLANTEN.some((k) => k[0] === n));
  check(testPunten.length === 6 && !testPunten.includes("Alleen Een Lead BV") && !testPunten.includes("Zonder Adres BV"), `zes klanten als stip, zonder de lead en zonder wie geen plek heeft (${testPunten.join(", ")})`);
  check(testPunten.includes("Kantoor Hofstad"), "een klant zonder postcode maar met Den Haag als plaats staat op de kaart");
  // Zonder de tekst voor schermlezers bij de vierde ("ruit op de kaart"), die apart gecontroleerd wordt.
  const legenda = (await b.locator("#kaart-legenda").innerText()).replace(/ ?\(ruit op de kaart\)/g, "").replace(/\s+/g, " ");
  check(legenda.includes("Fleur 2 klanten · 42 werknemers · 1 gemeente") && legenda.includes("Jasper 2 klanten · 58 werknemers · 1 gemeente") && legenda.includes("Sanne 2 klanten · 100 werknemers · 2 gemeenten"), `per casemanager klanten, werknemers en gemeenten (${legenda.slice(0, 200)})`);
  // Het team uit Medewerkers (0057): Lotte is casemanager maar heeft nog geen klanten, en staat er toch.
  check(/Lotte( Visser)? Nog geen klanten op de stamkaart/.test(legenda), "wie in het team zit maar nog geen klanten heeft, staat in de lijst");
  check(/Fleur 2 klanten[^]*Niet bij Medewerkers als casemanager/.test(legenda), "een naam die alleen op de stamkaart staat, krijgt een opmerking");
  const legendaNamen = await b.locator("#kaart-legenda button[data-cm-naam]").evaluateAll((bs) => bs.map((x) => x.getAttribute("data-cm-naam")));
  // Andere tests kunnen eigen casemanagers in het team achterlaten; het gaat om de volgorde team → alleen stamkaart.
  const lotte = legendaNamen.findIndex((n) => n.startsWith("Lotte"));
  check(lotte >= 0 && ["Fleur", "Jasper", "Sanne"].every((n) => legendaNamen.indexOf(n) > lotte), `het team staat bovenaan, de namen van alleen stamkaarten erna (${legendaNamen.join(", ")})`);
  const vormen = await kaart.locator(".kaart-punt").evaluateAll((ps) => ps.map((x) => `${x.getAttribute("data-cm")}:${x.getAttribute("data-vorm")}:${x.tagName}`));
  // Drie kleuren keer twee vormen: de vierde tot en met de zesde casemanager als ruit, de rest als stip.
  const isRuit = (v) => { const cm = Number(v.split(":")[0]); return cm >= 3 && cm <= 5; };
  check(vormen.every((v) => (isRuit(v) ? v.endsWith(":ruit:path") : v.includes(":stip:circle"))), `de vierde tot en met de zesde casemanager staan als ruit op de kaart, de rest als stip (${vormen.slice(0, 12).join(", ")})`);
  const vlakVormen = await kaart.locator(".kaart-vlak").evaluateAll((ps) => ps.map((x) => `${x.getAttribute("data-cm")}:${x.getAttribute("data-vlak")}`));
  check(vlakVormen.every((v) => (isRuit(v) ? v.endsWith(":gearceerd") : v.endsWith(":effen"))), "het werkgebied van een ruit is gearceerd, dat van een stip effen");
  if (legendaNamen[3] === "Sanne") {
    check(await kaart.locator(".kaart-punt[data-klant='Haven Logistiek'][data-vorm='ruit']").count() === 1, "Sanne is de vierde: haar klanten als ruit");
    check((await b.locator("#kaart-legenda button[data-cm-naam='Sanne']").innerText()).includes("ruit op de kaart"), "en dat staat er ook voor wie een schermlezer gebruikt");
    check((await b.locator("#verdeling-kaart + p").innerText()).includes("Ruit: een klant van Sanne"), "de uitleg onder de kaart noemt de ruit");
  }
  const vlakken = await kaart.locator(".laag-werkgebied path.kaart-vlak title").allTextContents();
  check(["Eindhoven: Fleur", "Tilburg: Jasper", "Rotterdam: Sanne", "'s-Gravenhage: Sanne"].every((v) => vlakken.includes(v)), `het werkgebied kleurt de gemeenten per casemanager (${vlakken.join(", ")})`);
  check((await b.locator("#zonder-plek").innerText()).includes("Zonder Adres BV") && (await b.locator("#zonder-cm").innerText()).includes("Nog Te Verdelen BV"), "wie nog geen plek of casemanager heeft, staat eronder");
  check(await b.locator('#zonder-plek a[href^="/admin/klanten/"]').count(), "het beheer klikt door naar de stamkaart");
  await b.click("label[for='laag-werkgebied']");
  check(await b.locator(".laag-werkgebied").evaluate((g) => getComputedStyle(g).display) === "none", "de laag werkgebied gaat uit");
  await b.click("label[for='laag-werkgebied']");
  await b.click("#kaart-legenda button[data-cm-naam='Sanne']");
  await wacht(500);
  const dim = await kaart.locator(".kaart-punt[data-klant='Bakkerij De Korenaar']").evaluate((c) => Number(getComputedStyle(c).opacity));
  const fel = await kaart.locator(".kaart-punt[data-klant='Haven Logistiek']").evaluate((c) => Number(getComputedStyle(c).opacity));
  check(dim < 0.5 && fel === 1, `Sanne uitlichten verbleekt de rest (${dim} tegen ${fel})`);
  await b.screenshot({ path: path.join(SHOTS, "01-overleg-beheer-1440.png"), fullPage: true });
  await b.click("#kaart-legenda button[data-cm-naam='Sanne']");

  stap("De werknemer: Mijn React2u met het CM-overleg, een punt inbrengen");
  await inloggen(w, LOTTE.email, LOTTE.wachtwoord, geheimLotte);
  await w.goto(`${BASIS}/admin`);
  const menu = await w.locator("aside nav a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  check(JSON.stringify(menu) === JSON.stringify(["/admin", "/admin/documenten", "/admin/weekevaluatie", "/admin/overleg", "/admin/ideeen", "/admin/waarneming", "/admin/weten"]), `menu: Dashboard, Documenten (0078), Weekevaluatie, CM-overleg, Ideeënbord, Waarneming, Goed om te weten (${menu.join(", ")})`);
  check((await w.locator("aside").first().innerText()).includes("Mijn React2u"), "nog steeds Mijn React2u");
  const kaartje = (await w.locator("#cm-overleg").innerText()).replace(/\s+/g, " ");
  check(kaartje.includes("6 punten op de agenda") && /dinsdag/i.test(kaartje), `het dashboard toont het volgende overleg (${kaartje.slice(0, 120)})`);
  await w.goto(`${BASIS}/admin/overleg`);
  check(!(await w.locator("#plannen, #ritme, #afronden, #bezet-notulist").count()), "geen plannen, afronden, ritme of een collega als notulist kiezen voor een werknemer");
  check(!(await w.locator("#notulen-formulier, #actie-maken").count()) && (await w.locator("#notulist-kiezen").innerText()).includes("Nog geen notulist"), "zonder notulist geen notulenformulier, wel de uitnodiging om te notuleren");
  check((await w.locator("#notulen-meelezen").innerText()).includes("Nog niets genoteerd") && (await w.locator("#bezetting").innerText()).includes("Ik notuleer"), "en meelezen: nog niets genoteerd; bovenaan de link Ik notuleer");
  check(alsCollega(LOTTE.id, LOTTE.email, `select public.cm_notulist_kiezen('${OVERLEG}', '${RENS_ID}', 'Rens')`) === "f", "een werknemer kiest geen collega als notulist (de database)");
  await w.locator("#notulen").scrollIntoViewIfNeeded();
  await w.screenshot({ path: path.join(SHOTS, "02a-ik-notuleer-1440.png") });
  await w.click("#ik-notuleer");
  await w.waitForURL(/opgeslagen=overleg-notulist-ik/, { timeout: 20000 });
  check(sql(`select notulist || '|' || notulist_naam from public.cm_overleggen where id = '${OVERLEG}'`) === `${LOTTE.id}|${LOTTE.naam}`, "de werknemer maakt zichzelf notulist (0065)");
  check((await w.locator("#bezetting").innerText()).includes(`${LOTTE.naam} (jij)`), "en staat zo bij het overleg als notulist");
  check(await w.locator("#notulen-formulier").count() && await w.locator("#actie-maken").count() && await w.locator("#bezetting-formulier").count(), "als notulist nu wel de notulen, actiepunten en aanwezigen");
  check((await w.locator("#agenda-structureel li[data-punt]").count()) === 6, "de zes structurele punten");
  check(!(await w.locator('#agenda form button:has(.sr-only)').count()), "vaste punten haalt een werknemer niet weg");
  check(!(await w.locator('#zonder-plek a').count()) && await w.locator("#verdeling-kaart .kaart-punt").count(), "de kaart staat er ook voor de werknemer, zonder links naar de stamkaart");
  await w.fill("#punt-titel", "Even weg");
  await w.click("button:has-text('Op de agenda')");
  await w.waitForURL(/opgeslagen=agendapunt/, { timeout: 20000 });
  await w.locator("li[data-punt='Even weg'] form button").click();
  await w.waitForURL(/opgeslagen=agendapunt-weg/, { timeout: 20000 });
  check(sql("select count(*) from public.cm_agendapunten where titel = 'Even weg'") === "0", "een eigen punt weer weghalen");
  await w.fill("#punt-titel", "Verdeling na de twee nieuwe klanten in Tilburg");
  await w.fill("#punt-toelichting", "Jasper heeft er nu veel in die hoek.");
  await w.click("button:has-text('Op de agenda')");
  await w.waitForURL(/opgeslagen=agendapunt/, { timeout: 20000 });
  check(sql(`select door || '|' || door_email || '|' || vast from public.cm_agendapunten where titel like 'Verdeling na de twee%'`) === `${LOTTE.id}|${LOTTE.email}|false`, "een punt ingebracht, op naam van de werknemer");
  check((await w.locator("li[data-punt^='Verdeling na de twee']").innerText()).includes("jouw punt"), "het punt staat erbij als jouw punt");
  await w.fill("#punt-titel", "Al eerder besproken onderwerp");
  await w.click("button:has-text('Op de agenda')");
  await w.waitForURL(/opgeslagen=agendapunt/, { timeout: 20000 });
  await w.fill("#punt-titel", "Wie doet de spoor 2-aanmeldingen?");
  await w.check("input[name='voor_volgend']");
  await w.click("button:has-text('Op de agenda')");
  await w.waitForURL(/opgeslagen=agendapunt-volgend/, { timeout: 20000 });
  check((await w.locator("#volgend-overleg").innerText()).includes("Wie doet de spoor 2-aanmeldingen?") && (await w.locator("#volgend-overleg").innerText()).includes("Inbrenger: jij"), "een punt voor het volgende overleg, met de inbrenger");
  const VAST = sql(`select id from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Behoeftes'`);
  check(alsCollega(LOTTE.id, LOTTE.email, `with weg as (delete from public.cm_agendapunten where id = '${VAST}' returning 1) select count(*) from weg`) === "0", "een vast punt weghalen laat de database niet toe");
  check(!mag(() => alsCollega(LOTTE.id, LOTTE.email, `insert into public.cm_agendapunten (overleg_id, titel, vast) values ('${OVERLEG}', 'Zelf vast', true)`)), "en zelf een vast punt maken ook niet");

  stap("Tijdens het overleg: de notulist vinkt af, notuleert en maakt actiepunten");
  await w.goto(`${BASIS}/admin/overleg`);
  await w.click("button[role='checkbox'][aria-label='Besproken: Check in']");
  check(await totDat(() => sql(`select besproken from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Check in'`) === "t"), "de notulist vinkt af wat besproken is");
  const formulier = w.locator("#notulen-formulier");
  check((await formulier.locator("textarea[name^='checkin:']").count()) === 3, "bij de check-in een veld per aanwezige");
  // Wie er is, klik je aan bij de check-in (0076): erbij of eraf, en het veld komt of gaat meteen.
  const kiezer = formulier.locator("#aanwezig-kiezer");
  const rensNaam = sql(`select naam from public.cm_aanwezigen where overleg_id = '${OVERLEG}' and user_id = '${RENS_ID}'`);
  check((await kiezer.locator("button[aria-pressed='true']").count()) === 2 && await kiezer.locator(`button[data-aanwezig='${LOTTE.naam}'][aria-pressed='true']`).count(), "bij de check-in staan de aanwezigen met een inlog aangeklikt");
  check(await kiezer.locator(`button[data-aanwezig='${LOTTE.naam}']`).isVisible(), "de casemanager staat vooraan");
  await kiezer.locator(`button[data-aanwezig='${rensNaam}']`).click();
  check(await totDat(() => sql(`select count(*) from public.cm_aanwezigen where overleg_id = '${OVERLEG}' and user_id = '${RENS_ID}'`) === "0"), "een collega eraf klikken");
  await w.waitForFunction(() => document.querySelectorAll("#notulen-formulier textarea[name^='checkin:']").length === 2, null, { timeout: 15000 }).catch(() => {});
  check((await formulier.locator("textarea[name^='checkin:']").count()) === 2, "en het check-in-veld gaat meteen weg");
  const rensChip = kiezer.locator(`button[data-aanwezig='${rensNaam}']`);
  if (!(await rensChip.isVisible())) await kiezer.locator("summary").click();
  await rensChip.click();
  check(await totDat(() => sql(`select count(*) from public.cm_aanwezigen where overleg_id = '${OVERLEG}' and user_id = '${RENS_ID}'`) === "1"), "en weer erbij");
  await w.waitForFunction(() => document.querySelectorAll("#notulen-formulier textarea[name^='checkin:']").length === 3, null, { timeout: 15000 }).catch(() => {});
  check((await formulier.locator("textarea[name^='checkin:']").count()) === 3 && await formulier.locator(`textarea[aria-label='Check in van ${rensNaam}']`).count(), "met meteen een veld voor de check-in");
  await kiezer.locator(`button[data-aanwezig='${LOTTE.naam}']`).click();
  await kiezer.locator("[role='alert']").waitFor({ timeout: 10000 }).catch(() => {});
  check((await kiezer.locator("[role='alert']").innerText().catch(() => "")).includes("notulist is er altijd bij"), "de notulist haal je niet van de aanwezigen");
  check(sql(`select count(*) from public.cm_aanwezigen where overleg_id = '${OVERLEG}' and user_id = '${LOTTE.id}'`) === "1", "en die staat er dus nog");
  check((await formulier.locator("[data-notulen-punt='Dossiers']").innerText()).includes("geen namen, geen diagnoses"), "bij Dossiers de regel: alleen werkwijze en afspraken");
  check((await formulier.locator("textarea[aria-label='Notulen bij Dossiers']").count()) === 1 && !(await formulier.locator("textarea[name^='dossiers:']").count()), "bij Dossiers één algemeen veld (0076: hoeft niet per persoon)");
  const volgorde = await formulier.locator("[data-notulen-punt]").evaluateAll((els) => els.map((e) => e.getAttribute("data-notulen-punt")));
  check(volgorde[0] === "Check in" && volgorde[1] === "Wat ter tafel komt" && volgorde.indexOf("Dossiers") > volgorde.indexOf("Verdeling na de twee nieuwe klanten in Tilburg"), "de volgorde van de opzet: check-in, wat ter tafel komt, dan Dossiers");
  check((await formulier.locator("[data-notulen-punt='Wat ter tafel komt']").innerText()).match(/\bnieuw\b/i), "wat ter tafel komt met de tussenkop Nieuw");
  // Elk veld bewaart zichzelf (0065): typen en het veld verlaten, of even stoppen met typen; niets klikken.
  const urlVoor = w.url();
  await formulier.locator("textarea[aria-label='Notulen bij Behoeftes']").fill("Meer tijd voor spoor 2.");
  await formulier.locator("textarea[aria-label='Notulen bij Klanten']").focus();
  check(await totDat(() => sql(`select notulen from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Behoeftes'`) === "Meer tijd voor spoor 2."), "een veld bewaart zichzelf zodra je het verlaat");
  await formulier.locator("[data-notulen-veld^='punt:'][data-stand='bewaard']").first().waitFor({ timeout: 10000 }).catch(() => {});
  check((await formulier.locator("[data-notulen-veld][data-stand='bewaard']").count()) === 1 && (await formulier.locator("[data-notulen-veld][data-stand='bewaard']").innerText()).includes("Bewaard om"), "met in de hoek wanneer het bewaard is");
  await formulier.locator("textarea[aria-label='Notulen bij Klanten']").fill("Klantevaluaties worden gepland.");
  check(await totDat(() => sql(`select notulen from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Klanten'`) === "Klantevaluaties worden gepland."), "en anderhalve seconde na de laatste toetsaanslag, terwijl je nog in het veld staat");
  check(w.url() === urlVoor, "zonder dat de pagina ververst");
  await w.screenshot({ path: path.join(SHOTS, "02c-autosave-1440.png") });
  await formulier.locator(`textarea[aria-label='Check in van ${LOTTE.naam}']`).fill("Gaat goed, twee nieuwe klanten opgestart.");
  await formulier.locator("textarea[aria-label='Check in van Gast van een partner']").fill("Even meegekeken.");
  await formulier.locator("textarea[aria-label='Notulen bij Dossiers']").fill("Bij een vraag over een vaststellingsovereenkomst verwijzen we naar een jurist.");
  await formulier.locator("#notulen-overig").fill("Prijslijst 2027 de volgende keer op de agenda.");
  await formulier.locator("button:has-text('Notulen bewaren')").click();
  await w.waitForURL(/opgeslagen=overleg-notulen/, { timeout: 20000 });
  check(sql(`select checkin from public.cm_aanwezigen where overleg_id = '${OVERLEG}' and user_id = '${LOTTE.id}'`).startsWith("Gaat goed") && sql(`select notulen from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Klanten'`) === "Klantevaluaties worden gepland.", "de check-in en de notulen per punt bewaard, door de notulist");
  check(sql(`select notulen from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Dossiers'`).startsWith("Bij een vraag over een vaststellingsovereenkomst"), "en de dossiers als één stuk bij het punt");
  // Een punt doorzetten naar het volgende overleg (0076); het andere ingebrachte punt niet.
  const doorzet = formulier.locator("[data-notulen-punt='Verdeling na de twee nieuwe klanten in Tilburg'] button[aria-pressed]");
  check((await doorzet.innerText()).includes("Doorzetten") && (await doorzet.getAttribute("aria-pressed")) === "false", "bij wat ter tafel komt een knop Doorzetten");
  await doorzet.click();
  check(await totDat(() => sql(`select doorzetten from public.cm_agendapunten where titel like 'Verdeling na de twee%'`) === "t"), "de notulist zet een punt door");
  check((await doorzet.getAttribute("aria-pressed")) === "true" && (await doorzet.innerText()).includes("Gaat door naar volgend overleg"), "en ziet dat het doorgaat");
  await w.locator("#notulen").screenshot({ path: path.join(SHOTS, "02d-checkin-doorzetten-1440.png") });
  await w.goto(`${BASIS}/admin/overleg`);
  check((await w.locator("#volgend-overleg [data-doorgezet]").innerText()).includes("Verdeling na de twee nieuwe klanten in Tilburg"), "bij de punten voor het volgende overleg, als doorgezet");
  check((await w.locator("#afronden").innerText()).includes("door jou als notulist"), "de notulist ziet Overleg afronden");
  check(sql(`select notulen from public.cm_overleggen where id = '${OVERLEG}'`) === "Prijslijst 2027 de volgende keer op de agenda.", "de overige aantekeningen horen bij het overleg");
  check((await formulier.locator("textarea").evaluateAll((els) => els.map((e) => e.value))).includes("Meer tijd voor spoor 2."), "na het bewaren staat alles er nog");
  await w.fill("#actie-wat", "Werkgever bellen over de evaluatie");
  await w.selectOption("#actie-wie", LOTTE.id);
  await w.fill("#actie-wanneer", plus(vandaag, -1));
  await w.click("button:has-text('Actiepunt maken')");
  await w.waitForURL(/opgeslagen=actiepunt/, { timeout: 20000 });
  check(sql(`select wie || '|' || wie_naam || '|' || wanneer from public.cm_actiepunten where wat = 'Werkgever bellen over de evaluatie'`) === `${LOTTE.id}|${LOTTE.naam}|${plus(vandaag, -1)}`, "de notulist maakt een actiepunt, met naam en datum");
  sql(`insert into public.cm_actiepunten (overleg_id, wat, wie, wie_naam) values ('${OVERLEG}', 'Prijslijst nalopen', '${RENS_ID}', 'Rens')`);
  // Zonder notulist mag een werknemer niet notuleren.
  sql(`update public.cm_overleggen set notulist = null where id = '${OVERLEG}'`);
  check(alsCollega(LOTTE.id, LOTTE.email, `with u as (update public.cm_agendapunten set notulen = 'stiekem' where overleg_id = '${OVERLEG}' and titel = 'Behoeftes' returning 1) select count(*) from u`) === "0", "wie geen notulist is, schrijft geen notulen");
  check(alsCollega(LOTTE.id, LOTTE.email, `select public.cm_aantekeningen_zetten('${OVERLEG}', 'stiekem')`) === "f" && sql(`select notulen from public.cm_overleggen where id = '${OVERLEG}'`).startsWith("Prijslijst 2027"), "en ook geen overige aantekeningen");
  // Wie niet notuleert, leest mee met wat er al staat, en kan het overnemen.
  sql(`update public.cm_overleggen set notulist = '${RENS_ID}', notulist_naam = 'Rens' where id = '${OVERLEG}'`);
  check(alsCollega(LOTTE.id, LOTTE.email, `select public.cm_overleg_afronden('${OVERLEG}', now() + interval '20 days', null)`) === "f" && sql(`select afgerond_at is null from public.cm_overleggen where id = '${OVERLEG}'`) === "t", "wie niet notuleert, rondt niet af (0076)");
  check(sql("select has_function_privilege('anon', 'public.cm_overleg_afronden(uuid,timestamptz,timestamptz)', 'execute')::text || has_function_privilege('anon', 'public.cm_overleg_gemaild(uuid)', 'execute')::text") === "falsefalse", "afronden en gemaild: niet voor anon");
  await w.goto(`${BASIS}/admin/overleg`);
  const meelezen = (await w.locator("#notulen-meelezen").innerText()).replace(/\s+/g, " ");
  check(!(await w.locator("#notulen-formulier").count()) && meelezen.includes("Klantevaluaties worden gepland.") && meelezen.includes("Lotte: Gaat goed, twee nieuwe klanten opgestart.") && meelezen.includes("Prijslijst 2027 de volgende keer op de agenda."), "wie niet notuleert, leest mee: de notulen per punt, de check-in per persoon en de overige aantekeningen");
  check((await w.locator("#notulist-kiezen").innerText()).includes("Rens notuleert dit overleg"), "en ziet wie er notuleert");
  await w.locator("#notulen").scrollIntoViewIfNeeded();
  await w.screenshot({ path: path.join(SHOTS, "02b-meelezen-1440.png") });
  await w.click("#notuleren-overnemen button");
  await w.waitForURL(/opgeslagen=overleg-notulist-ik/, { timeout: 20000 });
  check(sql(`select notulist || '|' || notulist_naam from public.cm_overleggen where id = '${OVERLEG}'`) === `${LOTTE.id}|${LOTTE.naam}` && sql(`select notulen from public.cm_agendapunten where overleg_id = '${OVERLEG}' and titel = 'Klanten'`) === "Klantevaluaties worden gepland.", "het notuleren overgenomen; wat er stond, blijft staan");

  await w.goto(`${BASIS}/admin`);
  const dash = (await w.locator("#cm-overleg").innerText()).replace(/\s+/g, " ");
  check(dash.includes("Werkgever bellen over de evaluatie") && /te laat/i.test(dash), "de werknemer ziet het actiepunt op het dashboard, als te laat");
  await w.goto(`${BASIS}/admin/overleg`);
  check(!(await w.locator("button[role='checkbox'][aria-label='Gedaan: Prijslijst nalopen']").count()), "het actiepunt van een ander vinkt de werknemer niet af");
  const ANDER = sql("select id from public.cm_actiepunten where wat = 'Prijslijst nalopen'");
  check(alsCollega(LOTTE.id, LOTTE.email, `select public.cm_actiepunt_zetten('${ANDER}', true)`) === "f", "ook niet via de database");
  await w.click("button[role='checkbox'][aria-label='Gedaan: Werkgever bellen over de evaluatie']");
  check(await totDat(() => sql(`select gedaan_door from public.cm_actiepunten where wat = 'Werkgever bellen over de evaluatie'`) === LOTTE.email), "het eigen actiepunt afgevinkt, door de werknemer zelf");
  await w.screenshot({ path: path.join(SHOTS, "02-overleg-werknemer-1440.png"), fullPage: true });

  stap("Afronden door de notulist: archief, volgend overleg en de notulen per mail");
  await w.goto(`${BASIS}/admin/overleg`);
  const voorAfronden = mails().length;
  await w.click("#afronden button:has-text('Overleg afronden')");
  await w.waitForURL(/opgeslagen=overleg-afgerond/, { timeout: 30000 });
  check(new URL(w.url()).searchParams.get("opgeslagen") === "overleg-afgerond", "de notulist rondt af, met mail (0076)");
  check(sql(`select (afgerond_at is not null) || '|' || (gemaild_at is not null) from public.cm_overleggen where id = '${OVERLEG}'`) === "true|true", "het overleg is afgerond en de notulen zijn gemaild");
  const VOLGEND = sql("select id from public.cm_overleggen where afgerond_at is null");
  check(VOLGEND && sql(`select to_char(datum at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI') || '-' || to_char(einde at time zone 'Europe/Amsterdam', 'HH24:MI') from public.cm_overleggen where id = '${VOLGEND}'`) === `${plus(eersteDinsdag, 14)} 09:30-10:30`, "het volgende staat twee weken later klaar, van 09:30 tot 10:30");
  check(sql(`select count(*) from public.cm_agendapunten where overleg_id = '${VOLGEND}' and vast`) === "6", "met de structurele punten");
  check(sql(`select string_agg(user_id::text, '|' order by user_id) from public.cm_aanwezigen where overleg_id = '${VOLGEND}'`) === [LOTTE.id, RENS_ID].sort().join("|"), "de aanwezigen met een inlog staan bij het volgende overleg klaar, de gast niet");
  check(sql(`select count(*) from public.cm_aanwezigen where overleg_id = '${VOLGEND}' and (checkin is not null or dossiers is not null)`) === "0" && sql(`select notulist is null from public.cm_overleggen where id = '${VOLGEND}'`) === "t", "zonder check-in, dossiers of notulist");
  // Wie zichzelf notulist maakt zonder al bij de aanwezigen te staan, komt erbij (de notulist moet aanwezig zijn).
  sql(`delete from public.cm_aanwezigen where overleg_id = '${VOLGEND}' and user_id = '${LOTTE.id}'`);
  const achteraan = sql(`select coalesce(max(sort), 0) + 1 from public.cm_aanwezigen where overleg_id = '${VOLGEND}'`);
  check(alsCollega(LOTTE.id, LOTTE.email, `select public.cm_notulist_kiezen('${VOLGEND}', '${LOTTE.id}', '${LOTTE.naam}')`) === "t" && sql(`select naam || '|' || sort from public.cm_aanwezigen where overleg_id = '${VOLGEND}' and user_id = '${LOTTE.id}'`) === `${LOTTE.naam}|${achteraan}`, "wie notulist wordt, staat meteen bij de aanwezigen, achteraan");
  check(alsCollega(LOTTE.id, LOTTE.email, `select public.cm_notulist_kiezen('${OVERLEG}', '${LOTTE.id}', '${LOTTE.naam}')`) === "f", "bij een afgerond overleg kiest niemand meer een notulist");
  sql(`update public.cm_overleggen set notulist = null, notulist_naam = null where id = '${VOLGEND}'`);
  check(sql(`select string_agg(overleg_id || '|' || doorgeschoven, ' ' order by doorgeschoven) from public.cm_agendapunten where titel like 'Verdeling na de twee%'`) === `${OVERLEG}|false ${VOLGEND}|true`, "het doorgezette punt staat als kopie op de nieuwe agenda, uit vorig overleg");
  check(sql(`select string_agg(overleg_id::text, ' ') from public.cm_agendapunten where titel = 'Al eerder besproken onderwerp'`) === OVERLEG, "een punt dat niet is doorgezet, komt niet vanzelf terug");
  check(sql(`select string_agg(overleg_id || '|' || voor_volgend || '|' || doorgeschoven, ' ' order by voor_volgend desc) from public.cm_agendapunten where titel = 'Wie doet de spoor 2-aanmeldingen?'`) === `${OVERLEG}|true|false ${VOLGEND}|false|true`, "het punt voor het volgende overleg blijft bij de notulen en staat als kopie op de nieuwe agenda");
  check(sql(`select overleg_id from public.cm_agendapunten where titel = 'Klanten' and notulen is not null`) === OVERLEG, "wat genotuleerd is, blijft bij het oude overleg");
  check(await totDat(() => mails().slice(voorAfronden).filter((m) => (m.subject || "").startsWith("Notulen CM-overleg")).length === 2), "de notulen gaan naar de twee aanwezigen met een inlog");
  const notulenMail = mails().slice(voorAfronden).find((m) => m.to.includes(LOTTE.email) && (m.subject || "").startsWith("Notulen CM-overleg"));
  check(notulenMail && notulenMail.html.includes("Wie doet de spoor 2-aanmeldingen?"), "de mail noemt de punten voor het volgende overleg");
  check(notulenMail && notulenMail.html.includes("Gaat goed, twee nieuwe klanten opgestart.") && notulenMail.html.includes("Klantevaluaties worden gepland.") && notulenMail.html.includes("Gast van een partner") && notulenMail.html.includes(`/admin/overleg/${OVERLEG}`), "met de check-in, de notulen per punt en de aanwezigen");
  check(Boolean(notulenMail && notulenMail.html.includes("Bij een vraag over een vaststellingsovereenkomst") && !/Lotte:<\/strong> Bij een vraag/.test(notulenMail.html)), "de dossiers als één stuk in de mail");
  check(Boolean(notulenMail && notulenMail.html.includes("Overige aantekeningen") && notulenMail.html.includes("Prijslijst 2027 de volgende keer op de agenda.")), "en de overige aantekeningen");
  const rensMail = mails().slice(voorAfronden).find((m) => m.to.includes(BEHEERDER.email) && (m.subject || "").startsWith("Notulen CM-overleg"));
  check(rensMail && rensMail.html.includes("Jouw actiepunten") && rensMail.html.includes("Prijslijst nalopen"), "wie nog een actiepunt open heeft, ziet dat bovenaan");
  fs.writeFileSync(path.join(SHOTS, "mail-notulen.html"), notulenMail?.html || "");
  await b.goto(`${BASIS}/admin/overleg`);
  check((await b.locator("#agenda-vorig").innerText()).includes("Verdeling na de twee nieuwe klanten in Tilburg"), "op de nieuwe agenda onder uit vorig overleg");
  check((await b.locator("#notulen-formulier [data-notulen-punt='Wat ter tafel komt']").innerText()).match(/punten uit vorig overleg/i) && (await b.locator("#notulen-formulier textarea[aria-label='Notulen bij Dossiers']").count()) === 1, "in het nieuwe overleg: punten uit vorig overleg, en Dossiers als één veld");
  check(!(await b.locator("#agenda").innerText()).includes("Al eerder besproken onderwerp"), "zonder het punt dat niet is doorgezet");
  check((await b.locator("#archief").innerText()).includes("gemaild"), "het oude overleg staat in het archief, gemaild");

  stap("Het archief, in de vorm van het team");
  await w.goto(`${BASIS}/admin/overleg/${OVERLEG}`);
  const archief = (await w.locator("main").innerText()).replace(/\s+/g, " ");
  check(archief.includes(`Notulist ${LOTTE.naam}`) && archief.includes("Gast van een partner") && archief.includes("09:30 tot 10:45"), "gegevens: tijd van tot, aanwezigen en notulist");
  check(archief.includes("Lotte: Gaat goed, twee nieuwe klanten opgestart.") && archief.includes("Gast van een partner: Even meegekeken."), "de check-in per persoon, de collega met de voornaam en de gast zoals getypt");
  check(archief.includes("Dossiers Bij een vraag over een vaststellingsovereenkomst"), "de dossiers als één stuk");
  const doorgezetDeel = await w.locator("#notulen-weergave [data-deel='Verdeling na de twee nieuwe klanten in Tilburg']").innerText();
  const blijftDeel = await w.locator("#notulen-weergave [data-deel='Al eerder besproken onderwerp']").innerText();
  check(doorgezetDeel.includes("gaat door naar het volgende overleg") && !blijftDeel.includes("gaat door"), "het doorgezette punt staat in de notulen als doorgezet; het andere blijft bij dit overleg");
  check(archief.includes("Bij een vraag over een vaststellingsovereenkomst verwijzen we naar een jurist.") && archief.includes("Werkgever bellen over de evaluatie"), "de notulen per punt en de actiepunten");
  check(archief.includes("Overige aantekeningen Prijslijst 2027 de volgende keer op de agenda."), "de overige aantekeningen van het overleg");
  check(/Actie en gemaakte afspraken/i.test(archief) && /Gedaan|Lopend/.test(archief), "actie en gemaakte afspraken met de status");
  check(archief.includes("Wie doet de spoor 2-aanmeldingen?"), "en de punten voor het volgende overleg, met de inbrenger");
  check(!(await w.locator("textarea").count()), "zonder de notulen te kunnen wijzigen");
  await w.screenshot({ path: path.join(SHOTS, "03-archief-1440.png"), fullPage: true });
  await b.goto(`${BASIS}/admin/overleg/${OVERLEG}`);
  check(await b.locator("summary:has-text('Notulen aanvullen')").count(), "het beheer kan de notulen achteraf aanvullen");

  stap("De herinnering per mail, de werkdag ervoor");
  const doel = herinneringVoor(vandaag);
  sql(`update public.cm_overleggen set datum = ('${doel} 09:30'::timestamp at time zone 'Europe/Amsterdam'), herinnerd_at = null where id = '${VOLGEND}'`);
  const cron = (q = "") => b.request.get(`${BASIS}/api/cron/overleg${q}`, { headers: { authorization: "Bearer e2e-cron-geheim" } });
  check((await b.request.get(`${BASIS}/api/cron/overleg`)).status() === 401, "zonder geheim: 401");
  let cr = await (await cron("?dry=1")).json();
  const aanLotte = (cr.plannen || []).find((p) => p.aan === LOTTE.email);
  check(cr.ok && aanLotte && aanLotte.onderwerp.startsWith("CM-overleg ") && aanLotte.onderwerp.endsWith("om 09:30") && (cr.plannen || []).some((p) => p.aan === BEHEERDER.email), `droog: een herinnering voor de werknemer en het beheer (${aanLotte?.onderwerp})`);
  const voor = mails().length;
  cr = await (await cron()).json();
  check(cr.verstuurd >= 2 && cr.mislukt.length === 0, `verstuurd: ${cr.verstuurd}`);
  check(await totDat(() => mails().slice(voor).some((m) => m.to.includes(LOTTE.email))), "de mail is onderschept");
  const mail = mails().slice(voor).find((m) => m.to.includes(LOTTE.email));
  check(mail && mail.html.includes("Verdeling na de twee nieuwe klanten in Tilburg") && mail.html.includes("Vakantie en verlof") && mail.html.includes("/admin/overleg") && mail.html.includes("Hoi Lotte"), "met de agenda, de aanhef en een knop naar het overleg");
  fs.writeFileSync(path.join(SHOTS, "mail-herinnering.html"), mail?.html || "");
  check(sql(`select herinnerd_at is not null from public.cm_overleggen where id = '${VOLGEND}'`) === "t", "de database onthoudt dat er herinnerd is");
  cr = await (await cron("?dry=1")).json();
  check(String(cr.reden || "").startsWith("geen overleg"), "een tweede keer gaat er niets uit");

  stap("Het ritme aanpassen");
  await b.goto(`${BASIS}/admin/overleg#ritme`);
  await b.selectOption("#ritme-weken", "1");
  await b.selectOption("#ritme-dag", "4");
  await b.fill("#ritme-tijd", "14:00");
  await b.click("button:has-text('Ritme bewaren')");
  await b.waitForURL(/opgeslagen=overleg-ritme/, { timeout: 20000 });
  check(sql("select elke_weken || '|' || weekdag || '|' || to_char(tijd, 'HH24:MI') from public.cm_ritme") === "1|4|14:00", "elke week op donderdag om 14:00");

  stap("Wisselen tussen Beheer en Mijn React2u");
  await w.goto(`${BASIS}/admin`);
  check(!(await w.locator("#weergave-wisselen").count()), "een werknemer heeft geen wisselknop: die zit altijd in Mijn React2u");
  await b.goto(`${BASIS}/admin`);
  check((await b.locator("#weergave-wisselen").innerText()).includes("Naar Mijn React2u"), "het beheer heeft onderaan een knop naar Mijn React2u");
  await b.click("#weergave-wisselen");
  await b.waitForSelector("#weergave-wisselen:has-text('Naar Beheer')", { timeout: 20000 });
  check((await b.locator("aside").first().innerText()).includes("Mijn React2u") && !(await b.locator("aside").first().innerText()).includes("SYSTEEMBEHEER"), "de zijbalk zegt Mijn React2u");
  check(await b.locator("aside svg[viewBox='0 0 125 76.303']").first().isVisible(), "met het logo boven Mijn React2u");
  const menuMijn = await b.locator("aside nav a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  check(JSON.stringify(menuMijn) === JSON.stringify(["/admin", "/admin/documenten", "/admin/weekevaluatie", "/admin/overleg", "/admin/ideeen", "/admin/waarneming", "/admin/weten"]), `in Mijn React2u het menu van een werknemer, met Goed om te weten (${menuMijn.join(", ")})`);
  check(!(await b.locator('button[aria-label="Zoeken (⌘K)"]').count()) && await b.locator("#cm-overleg").count(), "zonder zoekveld, met het overleg op het dashboard");
  check(!(await b.locator('main a[href="/admin/postvak-in"], main a[href="/admin/bellijst"]').count()), "zonder de beheeronderdelen op het dashboard");
  await b.goto(`${BASIS}/admin/overleg`);
  check(!(await b.locator("#plannen, #notulen-formulier, #ritme, #actie-maken, #afronden").count()) && await b.locator("#inbrengen").count() && await b.locator("#ik-notuleer").count(), "het overleg zoals een casemanager het ziet: inbrengen wel, plannen niet, en notuleren via Ik notuleer");
  await b.goto(`${BASIS}/admin/weekevaluatie`);
  check(!(await b.locator('a[href="/admin/weekevaluatie/team"]').count()), "geen link naar het kwartaaloverzicht");
  await b.screenshot({ path: path.join(SHOTS, "05-beheer-in-mijn-react2u-1440.png"), fullPage: true });
  check((await b.locator("#weergave-wisselen").innerText()).includes("Naar Beheer"), "de knop gaat nu terug naar Beheer");
  await b.click("#weergave-wisselen");
  await b.waitForSelector("#weergave-wisselen:has-text('Naar Mijn React2u')", { timeout: 20000 });
  check(await b.locator('aside nav a[href="/admin/klantenbord"]').count(), "terug in Beheer, met het volledige menu");
  await b.goto(`${BASIS}/admin/overleg`);
  check(await b.locator("#notulen-formulier").count() && await b.locator("#afronden").count(), "en weer de notulen en het afronden");

  for (const [page, url, naam] of [[w, "/admin", "dashboard"], [w, "/admin/overleg", "overleg-werknemer"], [b, "/admin/overleg", "overleg-beheer"], [w, `/admin/overleg/${OVERLEG}`, "archief"]]) {
    stap(`Telefoon: ${naam}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASIS}${url}`);
    await page.waitForSelector("h1");
    const o = await overloop(page);
    check(o <= 0, `${naam}: geen horizontale scroll op 390 px (${o})`);
    await page.addStyleTag({ content: ".sticky { position: static !important; }" });
    await page.screenshot({ path: path.join(SHOTS, `04-${naam}-390.png`), fullPage: true });
  }

  stap("Telefoon: het menu van Mijn React2u");
  await w.goto(`${BASIS}/admin`);
  await w.click('button[aria-label="Menu"]');
  const lade = w.locator("div.fixed.inset-0.z-50");
  await lade.waitFor({ timeout: 10000 });
  check(await lade.locator("svg[viewBox='0 0 125 76.303']").isVisible() && (await lade.innerText()).includes("Mijn React2u"), "het logo staat ook boven Mijn React2u in het menu op de telefoon");
  await w.screenshot({ path: path.join(SHOTS, "04-menu-390.png") });

  sql(`delete from public.cm_overleggen;
update public.cm_ritme set elke_weken = 2, weekdag = 2, tijd = '09:30', locatie = null;
delete from public.klanten where bedrijf in (${KLANTEN.map((k) => lit(k[0])).join(", ")});
delete from public.medewerkers where user_id = '${LOTTE.id}';`);
  console.log(`\nPaginafouten: ${paginafouten.length ? paginafouten.join("\n") : "geen"}`);
  check(!paginafouten.length, "geen fouten in de browser");
  console.log(fout.length ? `\n${fout.length} MISLUKT:\n- ${fout.join("\n- ")}` : "\nALLES GESLAAGD");
  await browser.close();
  process.exit(fout.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
