// De directie in de weekevaluatie (0077) van begin tot eind: de tabel met rollen en wie hem mag lezen, de super
// admin die op de directiepagina kiest wie de algemeen en wie de commercieel directeur is (niet twee keer dezelfde),
// beide directeuren die inloggen en de vragen van een directieteam krijgen (een prognose in nieuwe klanten, hoe
// zeker ze zijn van levering en omzet of van pijplijn, klantbehoud en aansluiting, bij een 5 of lager de
// maatregel, het besluit dat de directie moet nemen, het weekdoel van vorige week en een nieuw, ernaast wat het
// systeem van de week weet; geen vragen over gevoel of werkdruk en geen vraag voor de bestuurder), het bewaren met
// de set erbij, en dan de directiepagina als agenda: wat op tafel hoort, de week naast elkaar, het team volgens
// de algemeen directeur naast het team zelf, de prognose naast de startcapaciteit en wat er tekende, de
// weekdoelen, het logboek en de markt. Ook: het team zonder de directie in het kwartaaloverzicht, de export, de
// vrijdagmail en rollen wisselen. Elke collega werkt in een eigen browsercontext.
// Draaien via e2e/run.mjs (E2E_ALLEEN=directie), na weekevaluatie.cjs.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { BASIS, UIT, MAILS, BEHEERDER, mails, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "directie");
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

/** Twee directeuren met de rol beheerder (zoals op productie), en een collega uit het team. */
const AD = { id: "cccccccc-0000-4000-8000-000000000001", email: "susanne@react2u.test", wachtwoord: "Test-wachtwoord-789", naam: "Susanne Linders" };
const CD = { id: "cccccccc-0000-4000-8000-000000000002", email: "cindy@react2u.test", wachtwoord: "Test-wachtwoord-790", naam: "Cindy Faro" };
const SAM = { id: "cccccccc-0000-4000-8000-000000000003", email: "sam@react2u.test", naam: "Sam Jansen" };

// Dezelfde weekregels als lib/weekevaluatie.ts.
const DAG = 86_400_000;
const vandaag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const utc = (d) => new Date(`${d}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const maandag = (d) => iso(new Date(utc(d).getTime() - ((utc(d).getUTCDay() + 6) % 7) * DAG));
const plusWeken = (m, n) => iso(new Date(utc(m).getTime() + n * 7 * DAG));
const donderdag = (m) => new Date(utc(m).getTime() + 3 * DAG);
const weeknr = (m) => {
  const don = donderdag(m);
  const v = new Date(Date.UTC(don.getUTCFullYear(), 0, 4));
  const start = new Date(v.getTime() - ((v.getUTCDay() + 6) % 7) * DAG);
  return 1 + Math.round((utc(m).getTime() - start.getTime()) / (7 * DAG));
};
const kwartaalVan = (m) => ({ jaar: donderdag(m).getUTCFullYear(), kwartaal: Math.floor(donderdag(m).getUTCMonth() / 3) + 1 });
const maandVan = (m) => iso(donderdag(m)).slice(0, 7);
const isMaandEinde = (m) => maandVan(m) !== maandVan(plusWeken(m, 1));
const isKwartaalEinde = (m) => JSON.stringify(kwartaalVan(m)) !== JSON.stringify(kwartaalVan(plusWeken(m, 1)));
const dezeWeek = maandag(vandaag);
const vorigeWeek = plusWeken(dezeWeek, -1);
const tweeTerug = plusWeken(dezeWeek, -2);
// Een schatting is te toetsen als de vier weken erna om zijn: vijf weken terug is de jongste.
const vijfTerug = plusWeken(dezeWeek, -5);
const kwartaal = kwartaalVan(dezeWeek);
const kwartaalSleutel = `${kwartaal.jaar}-Q${kwartaal.kwartaal}`;
const inKwartaal = (wk) => JSON.stringify(kwartaalVan(wk)) === JSON.stringify(kwartaal);
const json = (o) => JSON.stringify(o).replace(/'/g, "''");
/** De tekst van de pagina zonder de keuzelijsten (die noemen iedereen die meedoet, ook de super admin zelf). */
const zonderKeuzes = (page) => page.evaluate(() => { const k = document.body.cloneNode(true); k.querySelectorAll("select").forEach((s) => s.remove()); document.body.appendChild(k); const t = k.innerText; k.remove(); return t; });

async function stelAuthenticatorIn(email, wachtwoord) {
  const { createClient } = require("@supabase/supabase-js");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { error: e1 } = await sb.auth.signInWithPassword({ email, password: wachtwoord });
  if (e1) throw e1;
  const { data, error: e2 } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `e2e-directie-${Date.now()}` });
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

function alsCollega(userId, q) {
  return sql(`set role authenticated; set request.jwt.claim.sub = '${userId}'; set request.jwt.claims = '{"sub":"${userId}","role":"authenticated"}'; ${q}`).split("\n").pop();
}

const gebruiker = (u, rol, sinds) => `
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
values ('00000000-0000-0000-0000-000000000000', '${u.id}', 'authenticated', 'authenticated', '${u.email}', extensions.crypt('${u.wachtwoord || "Niet-inloggen-000"}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '${u.id}', '${u.id}', '{"sub":"${u.id}","email":"${u.email}"}', 'email', now(), now(), now());
insert into public.admins (user_id, email, role_id, invited_at) select '${u.id}', '${u.email}', id, '${sinds}' from public.roles where key = '${rol}';
insert into public.medewerkers (naam, functie, user_id) values ('${u.naam}', '${rol === "werknemer" ? "Casemanager" : "Directie"}', '${u.id}');`;

const schaal = (page, naam, waarde) => page.click(`label:has(input[name="${naam}"][value="${waarde}"])`);
const keuze = (page, veld, sleutel) => page.click(`label:has(input[name="${veld}"][value="${sleutel}"])`);
const antwoord = (u, week, q) => sql(`select ${q} from public.weekevaluaties where user_id = '${u.id}' and week = '${week}'`);
const ingevuld = (u, week, a) => sql(`insert into public.weekevaluaties (user_id, week, antwoorden, door) values ('${u.id}', '${week}', '${json(a)}', '${u.email}')
  on conflict (user_id, week) do update set antwoorden = excluded.antwoorden`);

/** Vult de lagen die deze week extra gevraagd worden, voor een directeur. */
async function vulExtra(page, rol, week) {
  if (isMaandEinde(week)) {
    for (const [naam, waarde] of Object.entries({ eenlijn: rol === "ad" ? 8 : 4, openheid: 7, mandaat: 7, onderbouwd: 7, aanhetbedrijf: 6, afspraken: 7 })) await schaal(page, naam, waarde);
    await schaal(page, rol === "ad" ? "borging" : "onderscheid", rol === "ad" ? 5 : 8);
    await page.fill(rol === "ad" ? "#we-verspilling" : "#we-winverlies", rol === "ad" ? "Intakes worden twee keer ingevoerd." : "Verloren: de zorginstelling, op prijs.");
  }
  if (isKwartaalEinde(week)) {
    await schaal(page, "koers", rol === "ad" ? 6 : 8);
    await keuze(page, "risico_themas", "bezetting");
    await page.fill("#we-risico", "Te veel nieuwe klanten tegelijk.");
    await page.fill("#we-doelen_terug", "Inrichting binnen drie weken: gehaald.");
  }
}

// Wat het systeem deze week weet, met dezelfde regels als lib/weekevaluatieDirectie.ts (Nederlandse tijd).
const inDezeWeek = (kol) => `(${kol} at time zone 'Europe/Amsterdam')::date >= '${dezeWeek}' and (${kol} at time zone 'Europe/Amsterdam')::date < '${plusWeken(dezeWeek, 1)}'`;

(async () => {
  if (fs.existsSync(MAILS)) fs.unlinkSync(MAILS);
  const ids = [AD, CD, SAM].map((u) => `'${u.id}'`).join(", ");

  stap("Database: de tabel met rollen, twee directeuren en een collega uit het team");
  const sinds = inKwartaal(vijfTerug) ? vijfTerug : inKwartaal(tweeTerug) ? tweeTerug : dezeWeek;
  sql(`delete from public.weekevaluatie_rollen; delete from public.weekevaluaties where user_id in (${ids}); delete from public.medewerkers where user_id in (${ids});
delete from public.admins where user_id in (${ids}); delete from auth.identities where user_id in (${ids}); delete from auth.users where id in (${ids});
${gebruiker(AD, "beheerder", sinds)}
${gebruiker(CD, "beheerder", sinds)}
${gebruiker(SAM, "werknemer", sinds)}`);
  check(sql("select count(*) from public.admins a join public.roles r on r.id = a.role_id where r.key = 'beheerder' and a.user_id in (" + ids + ")") === "2", "twee directeuren met de rol beheerder, zonder het recht omzet");
  let anonLeest = true;
  try { sql("set role anon; select count(*) from public.weekevaluatie_rollen"); } catch { anonLeest = false; }
  check(!anonLeest, "anon kan de rollen niet lezen");
  let dubbel = true;
  try { sql(`insert into public.weekevaluatie_rollen (user_id, rol) values ('${AD.id}', 'algemeen_directeur'), ('${CD.id}', 'algemeen_directeur')`); } catch { dubbel = false; }
  check(!dubbel && sql("select count(*) from public.weekevaluatie_rollen") === "0", "per rol hooguit één collega");
  let onzin = true;
  try { sql(`insert into public.weekevaluatie_rollen (user_id, rol) values ('${AD.id}', 'koning')`); } catch { onzin = false; }
  check(!onzin, "alleen de twee directierollen");
  let zelf = true;
  try { alsCollega(AD.id, `insert into public.weekevaluatie_rollen (user_id, rol) values ('${AD.id}', 'algemeen_directeur')`); } catch { zelf = false; }
  check(!zelf, "een directeur kan zichzelf geen rol geven");

  // Een collega uit het team: deze week een 5, en zijn eerdere weken.
  ingevuld(SAM, dezeWeek, { energie: 5, plezier: 5, tijd: 4, emotie: 5, herstel: 5, kennis: 7, cijfer: 5 });
  if (inKwartaal(vorigeWeek)) ingevuld(SAM, vorigeWeek, { energie: 6, plezier: 6, tijd: 6, emotie: 6, herstel: 6, kennis: 7, cijfer: 6 });
  // De eerdere weken van de directeuren. Vijf weken terug een schatting die nu te toetsen is; twee weken terug en
  // vorige week een weekdoel, dat bij de algemeen directeur niet gehaald werd en bij de commercieel directeur wel.
  // Vorige week was de omzet bij de algemeen directeur al krap (een 5), deze week nog steeds.
  const DOEL_AD = "Intake-rooster januari klaar";
  const DOEL_CD = "De bouwgroep uit Venlo tekent";
  for (const [wk, a, c] of [
    [vijfTerug, { levering: 7, omzet: 7, teambeeld: 7, capaciteit: 3 }, { pijplijn: 7, klantbehoud: 7, aansluiting: 7, prognose: 4 }],
    [tweeTerug, { levering: 7, omzet: 7, teambeeld: 7, capaciteit: 3, weekdoel: "Planning januari rond" }, { pijplijn: 7, klantbehoud: 7, aansluiting: 7, prognose: 5, weekdoel: "Drie offertes nabellen" }],
    [vorigeWeek,
      { levering: 6, omzet: 5, omzet_wat: "Facturatie november nog niet de deur uit.", teambeeld: 7, capaciteit: 3, weekdoel_was: "Planning januari rond", weekdoel_stand: ["niet"], weekdoel: DOEL_AD },
      { pijplijn: 6, klantbehoud: 7, aansluiting: 7, prognose: 5, weekdoel_was: "Drie offertes nabellen", weekdoel_stand: ["gehaald"], weekdoel_terug: "Alle drie gebeld.", weekdoel: DOEL_CD }],
  ]) {
    if (!inKwartaal(wk)) continue;
    const basis = { cijfer: 7 };
    ingevuld(AD, wk, { vragenset: "algemeen_directeur", ...basis, ...a, besluit: `Besluit van week ${weeknr(wk)}` });
    ingevuld(CD, wk, { vragenset: "commercieel_directeur", ...basis, ...c, markt: "Ze zitten nog vast aan hun arbodienst.", markt_themas: ["contract"] });
  }

  // Wat het systeem deze week weet: offertes, contracten, klanten (met een bv onder een hoofdbedrijf) en een open actiepunt.
  // Triggers uit (replica): die bewaken de statusovergangen van het beheer; hier zetten we de eindstand neer.
  sql(`set session_replication_role = replica;
delete from public.offertes where bedrijf like 'Directie e2e%'; delete from public.contracten where bedrijf like 'Directie e2e%';
delete from public.klanten where bedrijf like 'Directie e2e%'; delete from public.cm_overleggen where locatie = 'Directie e2e';
insert into public.offertes (bedrijf, status, verstuurd_at, geldig_tot) values ('Directie e2e Verstuurd', 'verstuurd', now(), (now() at time zone 'Europe/Amsterdam')::date + 20);
insert into public.offertes (bedrijf, status, verstuurd_at, getekend_at) values ('Directie e2e Getekend', 'getekend', now(), now());
insert into public.contracten (bedrijf, tekst, status, ingangsdatum, einddatum, getekend_at) values ('Directie e2e Basis', repeat('x', 120), 'getekend', current_date, current_date + 365, now());
insert into public.contracten (bedrijf, tekst, status, soort, getekend_at) values ('Directie e2e Reseller', repeat('x', 120), 'getekend', 'reseller', now());
insert into public.contracten (bedrijf, tekst, status, ingangsdatum, einddatum, getekend_at) values ('Directie e2e Drie weken terug', repeat('x', 120), 'getekend', current_date, current_date + 365, now() - interval '21 days');
insert into public.klanten (bedrijf, status) values ('Directie e2e Inrichten', 'inrichten'), ('Directie e2e Concern', 'klant');
insert into public.klanten (bedrijf, status, hoofd_id) select 'Directie e2e Bv', 'klant', id from public.klanten where bedrijf = 'Directie e2e Concern';
with o as (insert into public.cm_overleggen (datum, locatie, afgerond_at) values (current_date - 3650, 'Directie e2e', now()) returning id)
insert into public.cm_actiepunten (overleg_id, wat, wie_naam) select id, 'Bezetting januari rond', 'Susanne' from o;`);

  const AD_GEHEIM = await stelAuthenticatorIn(AD.email, AD.wachtwoord);
  const CD_GEHEIM = await stelAuthenticatorIn(CD.email, CD.wachtwoord);

  const browser = await chromium.launch();
  const paginafouten = [];
  const nieuwePagina = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => paginafouten.push(String(e)));
    page.on("dialog", (d) => d.accept().catch(() => {}));
    return page;
  };
  const b = await nieuwePagina(); // de super admin
  const a = await nieuwePagina(); // de algemeen directeur
  const c = await nieuwePagina(); // de commercieel directeur

  stap("De super admin kiest wie de directie is");
  await inloggen(b, BEHEERDER.email, BEHEERDER.wachtwoord, GEHEIM);
  await b.goto(`${BASIS}/admin/weekevaluatie/team`);
  check(!(await b.locator("#naar-directie").count()), "zonder rollen geen kaart naar de directie in het kwartaaloverzicht");
  await b.goto(`${BASIS}/admin/weekevaluatie/directie`);
  await b.waitForSelector("h1:has-text('De directie')");
  let tekst = await b.locator("body").innerText();
  check(tekst.includes("Wie is de directie?") && tekst.includes("een prognose in nieuwe klanten") && tekst.includes("het besluit dat de directie moet nemen"), "zonder rollen: uitleg en de keuze wie wie is");
  check(!/\bRens\b/.test(await zonderKeuzes(b)), "geen naam van de bestuurder op de pagina");
  await b.screenshot({ path: path.join(SHOTS, "01-leeg-1440.png"), fullPage: true });
  await b.selectOption('select[name="algemeen_directeur"]', AD.id);
  await b.selectOption('select[name="commercieel_directeur"]', AD.id);
  await b.click("button.abtn:has-text('Bewaren')");
  await b.waitForURL(/fout=rol-dubbel/, { timeout: 20000 });
  check(sql("select count(*) from public.weekevaluatie_rollen") === "0", "één persoon kan niet allebei de rollen hebben");
  await b.selectOption('select[name="algemeen_directeur"]', AD.id);
  await b.selectOption('select[name="commercieel_directeur"]', CD.id);
  await b.click("button.abtn:has-text('Bewaren')");
  await b.waitForURL(/opgeslagen=rollen/, { timeout: 20000 });
  check(sql("select string_agg(rol || ':' || user_id || ':' || door, ',' order by rol) from public.weekevaluatie_rollen") === `algemeen_directeur:${AD.id}:${BEHEERDER.email},commercieel_directeur:${CD.id}:${BEHEERDER.email}`, "de rollen staan in de database, met wie ze vastlegde");
  check(alsCollega(AD.id, "select string_agg(rol, ',') from public.weekevaluatie_rollen") === "algemeen_directeur", "een directeur leest alleen zijn eigen rol");
  check(alsCollega(SAM.id, "select count(*) from public.weekevaluatie_rollen") === "0", "een collega uit het team leest geen rollen");

  stap("De algemeen directeur vult in");
  await inloggen(a, AD.email, AD.wachtwoord, AD_GEHEIM);
  await a.goto(`${BASIS}/admin`);
  const kaartA = await a.locator("#weekevaluatie-open").innerText().catch(() => "");
  if (kaartA) check(kaartA.includes("Vier cijfers, een schatting en een paar zinnen"), "dashboard: vier cijfers en een schatting voor de algemeen directeur");
  await a.goto(`${BASIS}/admin/weekevaluatie/directie`);
  check(new URL(a.url()).pathname === "/admin", "de directiepagina is niet voor de directeuren zelf (recht omzet)");
  await a.goto(`${BASIS}/admin/weekevaluatie`);
  await a.waitForSelector("h1:has-text('Mijn weekevaluatie')");
  tekst = await a.locator("body").innerText();
  check(tekst.includes("Vier cijfers, een schatting en zoveel woorden als je wilt") && tekst.toLowerCase().includes("vragen voor de algemeen directeur"), "de kop zegt wat er gevraagd wordt en voor welke rol");
  const schalenA = 4 + (isMaandEinde(dezeWeek) ? 7 : 0) + (isKwartaalEinde(dezeWeek) ? 1 : 0);
  check((await a.locator('input[type="radio"]:not([name="melding_soort"]):not([name="weekdoel_stand"])').count()) === schalenA * 10, `${schalenA} vragen met cijfers`);
  for (const naam of ["levering", "omzet", "teambeeld"]) check(await a.locator(`input[name="${naam}"]`).count(), `vraag ${naam} staat erin`);
  for (const naam of ["energie", "plezier", "tijd", "herstel", "emotie", "kennis", "pijplijn", "klantbehoud", "aansluiting", "trots", "blijven"]) check(!(await a.locator(`input[name="${naam}"]`).count()), `vraag ${naam} niet`);
  const kopjesA = await a.locator("p.uppercase").allTextContents();
  check(kopjesA.includes("Sturing") && !kopjesA.includes("Werkgeluk") && !kopjesA.includes("Druk"), `geen kopjes over werkgeluk of druk in het formulier (${kopjesA.join(", ")})`);
  const getalA = a.locator("#we-capaciteit");
  check(await getalA.count() && (await getalA.getAttribute("type")) === "number" && (await getalA.getAttribute("min")) === "0" && (await getalA.getAttribute("required")) !== null && !(await a.locator("#we-prognose").count()), "de startcapaciteit: hoeveel nieuwe klanten de uitvoering verantwoord kan starten, verplicht, vanaf 0");
  check(await a.locator("#we-besluit").count() && await a.locator("#we-organisatie").count(), "open vragen: het besluit dat de directie moet nemen en wat er speelt in de organisatie");
  check(tekst.includes("Welk besluit moet de directie nemen, en wat stel je voor?") && tekst.includes("Hoe zeker ben je dat de omzet deze maand op koers ligt?"), "de vragen van een directieteam");
  check(!(await a.locator("#we-bestuurder").count()) && !(await a.locator("form").first().innerText()).includes("bestuurder"), "geen vraag voor de bestuurder");
  check(!(await a.locator("#we-hoogtepunt").count()) && !(await a.locator("#we-nodig").count()) && !(await a.locator("#we-markt").count()), "niet de open vragen van het team of de verkoop");
  check(tekst.includes("Wettelijke termijnen, terugkoppelingen") && tekst.includes("Declarabele uren, gefactureerd werk"), "de uitleg bij levering en omzet");
  check(tekst.includes("De week van React2u, alles bij elkaar"), "het weekcijfer gaat voor de directie over de week van React2u");
  check(tekst.includes("Geen namen van zieke werknemers"), "bij wat er speelt in de organisatie: geen medische details");
  // Het weekdoel van vorige week komt terug, met de vraag of het gehaald is.
  if (inKwartaal(vorigeWeek)) {
    check((await a.locator("#we-weekdoel-vorig").innerText()).includes(DOEL_AD), "het weekdoel van vorige week staat erboven");
    check((await a.locator('input[name="weekdoel_stand"][required]').count()) > 0 && (await a.locator('input[name="weekdoel_stand"]').count()) === 3, "gehaald, deels of niet, verplicht");
  }
  check(await a.locator("#we-weekdoel").count(), "en een nieuw weekdoel");
  const feitenA = await a.locator("#we-feiten").innerText();
  const verwachtA = {
    nieuw: sql(`select count(*) from public.contracten where status = 'getekend' and coalesce(soort, 'basiscontract') <> 'reseller' and ${inDezeWeek("getekend_at")}`),
    inrichten: sql("select count(*) from public.klanten where status = 'inrichten' and hoofd_id is null"),
    live: sql("select count(*) from public.klanten where status = 'klant' and hoofd_id is null"),
    acties: sql("select count(*) from public.cm_actiepunten where gedaan_at is null"),
  };
  check(feitenA.includes("Uit het systeem") && feitenA.includes(`Week ${weeknr(dezeWeek)}:`), "uit het systeem, voor deze week");
  check(Number(verwachtA.nieuw) >= 1 && Number(verwachtA.inrichten) >= 1 && Number(verwachtA.live) >= 1 && Number(verwachtA.acties) >= 1, `de testgegevens geven echte aantallen (${JSON.stringify(verwachtA)})`);
  check(Number(sql("select count(*) from public.klanten where status = 'klant'")) > Number(verwachtA.live), "een bv onder een hoofdbedrijf telt niet als eigen klant");
  check(new RegExp(`${verwachtA.inrichten}\\s+klant(en)? in inrichting`).test(feitenA) && new RegExp(`${verwachtA.live}\\s+klant(en)? live`).test(feitenA) && new RegExp(`${verwachtA.acties}\\s+open actiepunt`).test(feitenA) && new RegExp(`${verwachtA.nieuw}\\s+nieuwe klant`).test(feitenA), `de feiten kloppen met de database (${feitenA.replace(/\n/g, " | ")})`);
  // De doorvraag verschijnt bij een 5 of lager, en verdwijnt weer bij een hoger cijfer.
  check(!(await a.locator("#we-levering_wat").count()) && !(await a.locator("#we-omzet_wat").count()), "zonder cijfer nog geen doorvraag");
  await schaal(a, "levering", 4);
  check(await a.locator("#we-levering_wat").isVisible() && (await a.locator("body").innerText()).includes("Wat dreigt er mis te gaan, wat is de maatregel en wie is eigenaar?"), "levering een 4: de vraag naar de maatregel en de eigenaar verschijnt");
  await schaal(a, "levering", 7);
  check(!(await a.locator("#we-levering_wat").count()), "levering een 7: de doorvraag verdwijnt");
  for (const [naam, waarde] of [["levering", 4], ["omzet", 5], ["teambeeld", 8], ["cijfer", 6]]) await schaal(a, naam, waarde);
  await a.fill("#we-capaciteit", "2");
  await a.fill("#we-levering_wat", "Twee probleemanalyses lopen tegen de termijn; de casemanager rondt ze maandag af.");
  await a.fill("#we-omzet_wat", "De facturatie van november gaat pas deze week de deur uit.");
  await vulExtra(a, "ad", dezeWeek);
  if (inKwartaal(vorigeWeek)) {
    await keuze(a, "weekdoel_stand", "niet");
    await a.fill("#we-weekdoel_terug", "Twee collega's afwezig; het rooster schoof door.");
  }
  await a.fill("#we-weekdoel", "Vacaturetekst voor de tweede casemanager staat online.");
  await a.fill("#we-besluit", "Een vierde casemanager. Voorstel: de vacature in januari openzetten.");
  await a.fill("#we-organisatie", "De intakes lopen op dinsdag vast door het CM-overleg; de rek is eruit.");
  await a.screenshot({ path: path.join(SHOTS, "02-formulier-ad-1440.png"), fullPage: true });
  await a.click("button.abtn:has-text('Weekevaluatie bewaren')");
  await a.waitForURL(/opgeslagen=weekevaluatie/, { timeout: 20000 });
  check(antwoord(AD, dezeWeek, "(antwoorden->>'vragenset') || '/' || (antwoorden->>'levering') || '/' || (antwoorden->>'omzet') || '/' || (antwoorden->>'teambeeld') || '/' || (antwoorden->>'capaciteit')") === "algemeen_directeur/4/5/8/2", "bewaard met de set: levering 4, omzet 5, het team volgens haar een 8, startcapaciteit 2");
  check(antwoord(AD, dezeWeek, "(antwoorden ? 'levering_wat') and (antwoorden ? 'omzet_wat') and (antwoorden ? 'organisatie') and not (antwoorden ? 'bestuurder')") === "t", "de maatregelen bewaard, niets voor de bestuurder");
  if (inKwartaal(vorigeWeek)) check(antwoord(AD, dezeWeek, "(antwoorden->>'weekdoel_was') || '/' || (antwoorden->'weekdoel_stand')::text") === `${DOEL_AD}/["niet"]`, "het weekdoel van vorige week en dat het niet gehaald is");
  check(antwoord(AD, dezeWeek, "not antwoorden ? 'emotie' and not antwoorden ? 'energie' and not antwoorden ? 'tijd' and not antwoorden ? 'prognose'") === "t", "zonder de vragen van een andere set en zonder energie of werkdruk");

  stap("De commercieel directeur vult in");
  await inloggen(c, CD.email, CD.wachtwoord, CD_GEHEIM);
  await c.goto(`${BASIS}/admin/weekevaluatie`);
  await c.waitForSelector("h1:has-text('Mijn weekevaluatie')");
  tekst = await c.locator("body").innerText();
  check(tekst.toLowerCase().includes("vragen voor de commercieel directeur") && tekst.includes("Gesprekken, open offertes en partners"), "de vragen en de uitleg van de commercieel directeur");
  for (const naam of ["pijplijn", "klantbehoud", "aansluiting"]) check(await c.locator(`input[name="${naam}"]`).count(), `vraag ${naam} staat erin`);
  for (const naam of ["energie", "plezier", "tijd", "herstel"]) check(!(await c.locator(`input[name="${naam}"]`).count()), `vraag ${naam} niet`);
  check(await c.locator("#we-prognose").count() && !(await c.locator("#we-capaciteit").count()), "de prognose: hoeveel nieuwe klanten er tekenen");
  check(!(await c.locator('input[name="levering"]').count()) && !(await c.locator('input[name="omzet"]').count()) && await c.locator("#we-markt").count() && !(await c.locator("#we-bestuurder").count()), "geen levering of omzet en geen vraag voor de bestuurder, wel de markt");
  check((await c.locator('input[name="markt_themas"]').count()) === 7, "zeven marktthema's om aan te kruisen");
  if (inKwartaal(vorigeWeek)) check((await c.locator("#we-weekdoel-vorig").innerText()).includes(DOEL_CD), "haar weekdoel van vorige week staat erboven");
  const feitenC = await c.locator("#we-feiten").innerText();
  const verwachtC = {
    verstuurd: sql(`select count(*) from public.offertes where status <> 'concept' and ${inDezeWeek("verstuurd_at")}`),
    getekend: sql(`select count(*) from public.offertes where status = 'getekend' and ${inDezeWeek("getekend_at")}`),
    open: sql(`select count(*) from public.offertes where status = 'verstuurd' and (geldig_tot is null or geldig_tot >= '${vandaag}')`),
  };
  check(Number(verwachtC.verstuurd) >= 2 && Number(verwachtC.getekend) >= 1 && Number(verwachtC.open) >= 1, `de testgegevens geven echte aantallen (${JSON.stringify(verwachtC)})`);
  const basis = sql(`select count(*) from public.contracten where status = 'getekend' and coalesce(soort, 'basiscontract') <> 'reseller' and ${inDezeWeek("getekend_at")}`);
  const metReseller = sql(`select count(*) from public.contracten where status = 'getekend' and ${inDezeWeek("getekend_at")}`);
  check(Number(metReseller) > Number(basis) && new RegExp(`${basis}\\s+basiscontract(en)? getekend`).test(feitenC), `de resellerovereenkomst telt niet als basiscontract (${basis} van ${metReseller})`);
  check(new RegExp(`${verwachtC.verstuurd}\\s+offertes? verstuurd`).test(feitenC) && new RegExp(`${verwachtC.getekend}\\s+offertes? getekend`).test(feitenC) && new RegExp(`${verwachtC.open}\\s+offertes? sta(at|an) open`).test(feitenC), `de verkoop van de week klopt met de database (${feitenC.replace(/\n/g, " | ")})`);
  for (const [naam, waarde] of [["pijplijn", 8], ["klantbehoud", 4], ["aansluiting", 4], ["cijfer", 7]]) await schaal(c, naam, waarde);
  check(!(await c.locator("#we-pijplijn_wat").count()) && await c.locator("#we-klantbehoud_wat").isVisible() && await c.locator("#we-aansluiting_wat").isVisible(), "pijplijn een 8: geen doorvraag; klantbehoud en aansluiting een 4: welke klant, en waar het botst");
  await c.fill("#we-prognose", "6");
  await c.fill("#we-klantbehoud_wat", "De transportgroep twijfelt over verlengen per 1 maart; ik plan een evaluatie.");
  await c.fill("#we-aansluiting_wat", "Verkocht met een start binnen een week; dat redt het team in januari niet.");
  await vulExtra(c, "cd", dezeWeek);
  if (inKwartaal(vorigeWeek)) {
    await keuze(c, "weekdoel_stand", "gehaald");
    await c.fill("#we-weekdoel_terug", "Getekend op donderdag, na de rekenhulp.");
  }
  await c.fill("#we-weekdoel", "Twee kennismakingen bij werkgevers in Limburg.");
  await c.fill("#we-besluit", "De prijs voor de bouwgroep. Voorstel: drie maanden vastzetten.");
  await keuze(c, "markt_themas", "prijs");
  await keuze(c, "markt_themas", "concurrent");
  await c.fill("#we-markt", "Twee werkgevers vergelijken ons met de prijs van hun huidige arbodienst.");
  await c.click("button.abtn:has-text('Weekevaluatie bewaren')");
  await c.waitForURL(/opgeslagen=weekevaluatie/, { timeout: 20000 });
  check(antwoord(CD, dezeWeek, "(antwoorden->>'vragenset') || '/' || (antwoorden->>'prognose') || '/' || (antwoorden->>'klantbehoud') || '/' || (antwoorden->'markt_themas')::text") === 'commercieel_directeur/6/4/["prijs", "concurrent"]', "bewaard: de set, de prognose, klantbehoud en de marktthema's");
  await c.screenshot({ path: path.join(SHOTS, "02-formulier-cd-1440.png"), fullPage: true });

  stap("De directiepagina");
  await b.goto(`${BASIS}/admin/weekevaluatie/directie`);
  await b.waitForSelector("#op-tafel");
  const tafel = await b.locator("#op-tafel").innerText();
  const punten = await b.locator("#op-tafel li").allInnerTexts();
  check(!tafel.includes("bestuurder") && !punten.some((p) => p.startsWith("Voor de bestuurder")), "geen punten voor de bestuurder op tafel");
  check(/\d+ punten vragen aandacht in/.test(tafel), "de kop telt de punten die aandacht vragen");
  check(tafel.includes("Beeld van het team wijkt af") && tafel.includes(`Susanne schatte het team in wk ${weeknr(dezeWeek)} op een 8`) && tafel.includes("gemiddeld een 5"), "op tafel: het beeld van het team wijkt af");
  check(tafel.includes("De prognose ligt boven de startcapaciteit") && tafel.includes(`Cindy verwacht in de vier weken na wk ${weeknr(dezeWeek)} 6 nieuwe klanten; volgens Susanne kan de uitvoering er 2 verantwoord starten.`), "op tafel: de prognose ligt boven de startcapaciteit");
  check(tafel.includes("Afspraken met klanten in gevaar") && tafel.includes(`Susanne gaf in wk ${weeknr(dezeWeek)} een 4 voor "afspraken met klanten nagekomen".`) && tafel.includes("de casemanager rondt ze maandag af"), "op tafel: afspraken met klanten in gevaar, met de maatregel");
  check(tafel.includes("Omzet niet op koers") && tafel.includes("De facturatie van november gaat pas deze week de deur uit."), "op tafel: de omzet niet op koers, met wat hem drukt");
  check(tafel.includes("Een klant staat op het spel") && tafel.includes("De transportgroep twijfelt"), "op tafel: een klant op het spel, met het plan");
  check(tafel.includes("Verkoop en uitvoering lopen uit de pas") && tafel.includes("start binnen een week"), "op tafel: verkoop en uitvoering lopen uit de pas, met waar het botst");
  check(!tafel.includes("Te weinig in de pijplijn"), "een 8 voor de pijplijn komt niet op tafel");
  if (inKwartaal(vorigeWeek) && inKwartaal(tweeTerug)) check(tafel.includes("Twee weekdoelen op rij niet gehaald") && tafel.includes("Planning januari rond") && tafel.includes(DOEL_AD), "op tafel: twee weekdoelen op rij niet gehaald");
  check(tafel.includes("Susanne vraagt een besluit") && tafel.includes("Voorstel: de vacature in januari openzetten.") && tafel.includes("Cindy vraagt een besluit"), "op tafel: de besluiten die de directie moet nemen, met het voorstel");
  let getekendNa = null;
  if (inKwartaal(vijfTerug)) {
    const na = [1, 2, 3, 4].map((i) => plusWeken(vijfTerug, i));
    getekendNa = sql(`select count(*) from public.contracten where status = 'getekend' and coalesce(soort, 'basiscontract') = 'basiscontract'
      and (getekend_at at time zone 'Europe/Amsterdam')::date >= '${na[0]}' and (getekend_at at time zone 'Europe/Amsterdam')::date < '${plusWeken(na[3], 1)}'`);
    check(Number(getekendNa) >= 1, `de testgegevens hebben een nieuwe klant in de vier weken na wk ${weeknr(vijfTerug)} (${getekendNa})`);
    check(tafel.includes(`Cindy verwachtte in wk ${weeknr(vijfTerug)} 4 nieuwe klanten, er tekenden er ${getekendNa}`), "op tafel: de schatting van vijf weken terug naast wat er tekende");
  }
  // Eerst de aandachtspunten, dan ter info (zoals een gemiste week).
  const plek = (t) => punten.findIndex((p) => p.startsWith(t));
  const gemist = punten.findIndex((p) => /^Susanne miste/.test(p));
  check(plek("Beeld van het team wijkt af") === 0 && plek("Afspraken met klanten in gevaar") > 0 && plek("Susanne vraagt een besluit") > plek("Afspraken met klanten in gevaar") && (gemist === -1 || gemist > plek("Afspraken met klanten in gevaar")), `de aandachtspunten bovenaan en vóór wat ter info is (${punten.map((p) => p.split("\n")[0]).join(" | ")})`);
  // De kopjes in de kaart staan in hoofdletters (CSS); innerText geeft ze zo terug, dus vergelijken zonder hoofdletters.
  const adKaart = await b.locator("#lid-algemeen_directeur").innerText();
  const cdKaart = await b.locator("#lid-commercieel_directeur").innerText();
  const heeft = (kaart, ...woorden) => woorden.every((w) => kaart.toLowerCase().includes(w.toLowerCase()));
  check(heeft(adKaart, AD.naam, "Afspraken met klanten nagekomen", "Omzet op koers", "Startcapaciteit", "Besluit gevraagd", "Voorstel: de vacature", "Achterstand en maatregel", "Wat de omzet drukt", "Uit de organisatie"), "de week van de algemeen directeur: cijfers, de startcapaciteit, het gevraagde besluit en de maatregel");
  check(adKaart.includes("Volgende week:") && adKaart.includes("Vacaturetekst voor de tweede casemanager"), "en haar weekdoel");
  if (inKwartaal(vorigeWeek)) check(adKaart.includes("Vorig weekdoel:") && adKaart.includes("Niet gehaald") && adKaart.includes(DOEL_AD), "met het vorige weekdoel en dat het niet gehaald is");
  check(heeft(cdKaart, CD.naam, "Prognose", "Pijplijn volgend kwartaal", "Klanten blijven", "Verkoop past bij uitvoering", "prijs voor de bouwgroep", "Klant op het spel", "Uit de markt") && cdKaart.includes("Prijs"), "de week van de commercieel directeur: cijfers, de prognose, het besluit, de klant op het spel en de markt");
  if (inKwartaal(vorigeWeek)) check(cdKaart.includes("Gehaald") && cdKaart.includes(DOEL_CD), "met haar vorige weekdoel, gehaald");
  check(await b.locator('#spiegel-team [role="img"]').count() && (await b.locator("#spiegel-team").innerText()).includes("Het team zelf"), "het team volgens Susanne naast het team zelf");
  const prog = await b.locator("#spiegel-prognose").innerText();
  check(await b.locator('#spiegel-prognose [role="img"]').count() && prog.includes("prognose (Cindy)") && prog.includes("startcapaciteit (Susanne)") && prog.includes("tot nu, nog niet om"), "de prognose naast de startcapaciteit en wat er tekende");
  if (getekendNa !== null) check((await b.locator("#prognose-getoetst").innerText()).includes(`Getoetst over 1 week: 4 verwacht, ${getekendNa} getekend.`), "onder de grafiek: de getoetste weken opgeteld");
  if (inKwartaal(tweeTerug) && inKwartaal(vorigeWeek)) {
    const dAd = await b.locator("#weekdoelen-algemeen_directeur").innerText();
    const dCd = await b.locator("#weekdoelen-commercieel_directeur").innerText();
    check(dAd.includes("2 niet") && dAd.includes("Planning januari rond") && dAd.includes("nog open") && dAd.includes("Twee collega's afwezig"), `de weekdoelen van Susanne: 2 niet gehaald, het nieuwe nog open (${dAd.split("\n").slice(0, 2).join(" | ")})`);
    check(dCd.includes("2 gehaald") && dCd.includes("Alle drie gebeld.") && dCd.includes("Getekend op donderdag"), "de weekdoelen van Cindy: 2 gehaald, met wat hielp");
  }
  const log = await b.locator("#logboek").innerText();
  check(log.includes("de rek is eruit") && log.includes("prijs voor de bouwgroep") && log.includes("Voorstel: de vacature") && log.includes("De transportgroep twijfelt"), "het logboek met beider teksten");
  if (inKwartaal(vorigeWeek)) check(log.includes("Facturatie november nog niet de deur uit."), "met de maatregel van vorige week");
  if (inKwartaal(vorigeWeek)) check(log.includes(`Besluit van week ${weeknr(vorigeWeek)}`), "en die van eerdere weken");
  tekst = await b.locator("body").innerText();
  check(tekst.includes("Uit de markt") && /Prijs\s*\d+×/.test(tekst), "de markt geteld");
  check(!/\bRens\b/.test(await zonderKeuzes(b)), "geen naam van de bestuurder op de pagina");
  check(await b.locator('select[name="algemeen_directeur"]').inputValue() === AD.id, "de keuze staat onderaan nog goed");
  await b.addStyleTag({ content: ".sticky { position: static !important; }" });
  await b.screenshot({ path: path.join(SHOTS, "03-directie-1440.png"), fullPage: true });

  stap("Het kwartaaloverzicht van het team");
  await b.goto(`${BASIS}/admin/weekevaluatie/team`);
  check(await b.locator("#naar-directie").count(), "een kaart naar de directie");
  check((await b.locator(`#collega-${AD.id}`).innerText()).includes("Algemeen directeur"), "de algemeen directeur heeft een label bij haar naam");
  check((await b.locator(`#collega-${CD.id}`).innerText()).includes("Pijplijn volgend kwartaal"), "de kaart van de commercieel directeur toont haar eigen cijfers");
  tekst = await b.locator("body").innerText();
  check(tekst.includes("zonder de directie"), "de cijfers van het team gaan zonder de directie");

  stap("Export");
  const exp = await b.request.get(`${BASIS}/admin/weekevaluatie/team/export?kwartaal=${kwartaalSleutel}`);
  const xlsx = (await exp.body()).toString("utf8");
  check(exp.status() === 200 && xlsx.includes("Algemeen directeur") && xlsx.includes("Commercieel directeur") && !xlsx.includes("Voor de bestuurder") && xlsx.includes("Startcapaciteit") && xlsx.includes("Klant op het spel") && xlsx.includes("Weekdoel gehaald") && xlsx.includes("prijs voor de bouwgroep") && xlsx.includes("Voorstel: de vacature"), "de export met de set en de antwoorden van de directie");

  stap("De vrijdagmail aan een directeur");
  sql(`delete from public.weekevaluaties where user_id = '${CD.id}' and week = '${dezeWeek}'`);
  const cron = (q = "") => b.request.get(`${BASIS}/api/cron/weekevaluatie${q}`, { headers: { authorization: "Bearer e2e-cron-geheim" } });
  const cr = await (await cron("?altijd=1")).json();
  check(cr.ok && cr.plannen.some((p) => p.aan === CD.email) && !cr.plannen.some((p) => p.aan === AD.email), "de commercieel directeur, die deze week nog niet invulde, krijgt een mail");
  check(await totDat(() => mails().some((m) => m.to.includes(CD.email))), "de mail is onderschept");
  const mail = mails().find((m) => m.to.includes(CD.email));
  check(mail && mail.html.includes("Hoi Cindy,") && mail.html.includes("Vier cijfers, een schatting en een paar zinnen"), "met vier cijfers en een schatting");
  const teamMails = mails().filter((m) => !m.to.includes(CD.email) && /^Hoe was je week/.test(m.subject || ""));
  check(teamMails.every((m) => m.html.includes("Zeven cijfers")), `wie geen directeur is, houdt zeven (${teamMails.length} mail(s))`);

  stap("Rollen wisselen");
  await b.goto(`${BASIS}/admin/weekevaluatie/directie`);
  await b.selectOption('select[name="algemeen_directeur"]', CD.id);
  await b.selectOption('select[name="commercieel_directeur"]', AD.id);
  await b.click("button.abtn:has-text('Bewaren')");
  await b.waitForURL(/opgeslagen=rollen/, { timeout: 20000 });
  check(sql("select string_agg(rol || ':' || user_id, ',' order by rol) from public.weekevaluatie_rollen") === `algemeen_directeur:${CD.id},commercieel_directeur:${AD.id}`, "twee mensen ruilen van rol zonder fout");
  check(antwoord(AD, dezeWeek, "antwoorden->>'vragenset'") === "algemeen_directeur", "een ingevulde week houdt zijn eigen set");
  await a.goto(`${BASIS}/admin/weekevaluatie`);
  check(await a.locator("#we-prognose").count() && !(await a.locator('input[name="levering"]').count()), "een open week krijgt de vragen van de nieuwe rol");
  await b.selectOption('select[name="algemeen_directeur"]', AD.id);
  await b.selectOption('select[name="commercieel_directeur"]', CD.id);
  await b.click("button.abtn:has-text('Bewaren')");
  await b.waitForURL(/opgeslagen=rollen/, { timeout: 20000 });

  for (const [page, url, naam] of [[b, "/admin/weekevaluatie/directie", "directie"], [a, "/admin/weekevaluatie", "formulier-ad"], [c, "/admin/weekevaluatie", "formulier-cd"]]) {
    stap(`Telefoon: ${naam}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASIS}${url}`);
    await page.waitForSelector("h1");
    const overloop = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overloop <= 0, `${naam}: geen horizontale scroll op 390 px (${overloop})`);
    await page.addStyleTag({ content: ".sticky { position: static !important; }" });
    await page.screenshot({ path: path.join(SHOTS, `04-${naam}-390.png`), fullPage: true });
  }

  stap("Opruimen: de rollen en de testgegevens weg, zodat andere tests het team zien zoals het was");
  sql(`set session_replication_role = replica;
delete from public.offertes where bedrijf like 'Directie e2e%'; delete from public.contracten where bedrijf like 'Directie e2e%';
delete from public.klanten where bedrijf like 'Directie e2e%'; delete from public.cm_overleggen where locatie = 'Directie e2e';
delete from public.weekevaluatie_rollen; delete from public.weekevaluaties where user_id in (${ids}); delete from public.medewerkers where user_id in (${ids});
delete from public.admins where user_id in (${ids}); delete from auth.identities where user_id in (${ids}); delete from auth.users where id in (${ids});`);

  console.log(`\nPaginafouten: ${paginafouten.length ? paginafouten.join("\n") : "geen"}`);
  check(!paginafouten.length, "geen fouten in de browser");
  console.log(fout.length ? `\n${fout.length} MISLUKT:\n- ${fout.join("\n- ")}` : "\nALLES GESLAAGD");
  await browser.close();
  process.exit(fout.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
