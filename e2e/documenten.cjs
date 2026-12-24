// Documenten als eigen recht (0078): een casemanager (rol werknemer) kan bij de vijf documentsoorten, maakt een
// klantevaluatie aan en ziet niets van sales (bellijst, klantenbord, klanten, partners); wie alleen de bellijst
// heeft houdt de documenten, een redacteur krijgt ze niet, en het beheer ziet alles zoals voorheen. Policies via
// SQL als de collega zelf, de schermen in de browser, en 390 px zonder zijwaarts scrollen. Verzonnen collega's.
// Draaien via e2e/run.mjs (E2E_ALLEEN=documenten).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { BASIS, UIT, BEHEERDER, totp, geheim, sql } = require("./hulp.cjs");

const SHOTS = path.join(UIT, "documenten");
fs.mkdirSync(SHOTS, { recursive: true });
const GEHEIM = geheim();
const stap = (s) => console.log(`\n▶ ${s}`);
const fout = [];
const check = (cond, s) => (cond ? console.log(`  ✓ ${s}`) : (fout.push(s), console.log(`  ✗ ${s}`)));

const NORA = { id: "bbbbbbbb-0000-4000-8000-000000000021", email: "nora@react2u.test", wachtwoord: "Test-wachtwoord-211", rol: "werknemer" };
const SALES = { id: "bbbbbbbb-0000-4000-8000-000000000022", email: "sales-test@react2u.test", wachtwoord: "Test-wachtwoord-222", rol: "commercieel" };
const REDACTEUR = { id: "bbbbbbbb-0000-4000-8000-000000000023", email: "redactie@react2u.test", wachtwoord: "Test-wachtwoord-233", rol: "redacteur" };
const BEDRIJF = "Fysio De Linde (documententest)";
const DOCTABELLEN = ["offertes", "contracten", "onboardings", "brochures", "evaluaties", "offerte_sjablonen", "offerte_gebeurtenissen", "contract_gebeurtenissen", "onboarding_gebeurtenissen", "brochure_gebeurtenissen", "evaluatie_gebeurtenissen", "contract_checklists", "onboarding_machtigingen"];

async function stelAuthenticatorIn(email, wachtwoord) {
  const { createClient } = require("@supabase/supabase-js");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { error: e1 } = await sb.auth.signInWithPassword({ email, password: wachtwoord });
  if (e1) throw e1;
  const { data, error: e2 } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `e2e-documenten-${Date.now()}` });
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

/** Als de collega zelf: SQL met de rechten van de ingelogde gebruiker (RLS geldt, met tweestaps). Alleen de laatste regel is het antwoord. */
function alsCollega(c, q) {
  return sql(`set role authenticated; set request.jwt.claim.sub = '${c.id}'; set request.jwt.claims = '{"sub":"${c.id}","role":"authenticated","email":"${c.email}","aal":"aal2"}'; ${q}`).split("\n").pop();
}
const mag = (f) => { try { f(); return true; } catch { return false; } };
const overloop = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

function maakCollega(c) {
  sql(`delete from public.admins where user_id = '${c.id}'; delete from auth.identities where user_id = '${c.id}'; delete from auth.users where id = '${c.id}';
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
values ('00000000-0000-0000-0000-000000000000', '${c.id}', 'authenticated', 'authenticated', '${c.email}', extensions.crypt('${c.wachtwoord}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), '${c.id}', '${c.id}', '{"sub":"${c.id}","email":"${c.email}"}', 'email', now(), now(), now());
insert into public.admins (user_id, email, role_id, invited_at) select '${c.id}', '${c.email}', id, now() - interval '30 days' from public.roles where key = '${c.rol}';`);
}

(async () => {
  stap("Database: het recht bij de rollen");
  check(sql("select 'documenten' = any(permissions) from public.roles where key = 'werknemer'") === "t", "de rol werknemer heeft het recht documenten");
  check(sql("select coalesce('bellijst' = any(permissions), false) from public.roles where key = 'werknemer'") === "f", "en niet de bellijst");
  check(sql("select count(*) from public.roles where 'bellijst' = any(permissions) and not ('documenten' = any(permissions))") === "0", "elke rol met de bellijst heeft het vinkje documenten erbij");
  check(sql("select coalesce('documenten' = any(permissions), false) from public.roles where key = 'redacteur'") === "f", "de redacteur niet");
  for (const c of [NORA, SALES, REDACTEUR]) maakCollega(c);
  // Een rol waar alleen de bellijst staat aangevinkt: de documenten volgen eruit.
  sql("update public.roles set permissions = array_remove(permissions, 'documenten') where key = 'commercieel'");
  sql(`delete from public.evaluaties where bedrijf = '${BEDRIJF}'; delete from public.leads where name = 'Documententest lead';
insert into public.leads (name, status) values ('Documententest lead', 'te_bellen');`);

  stap("Policies: wat een casemanager wel en niet kan");
  check(alsCollega(NORA, "select public.mag_documenten()") === "t", "mag_documenten() is waar voor de casemanager");
  for (const t of DOCTABELLEN) check(mag(() => alsCollega(NORA, `select count(*) from public.${t}`)), `leest ${t}`);
  check(sql("select count(*) from public.leads where name = 'Documententest lead'") === "1" && alsCollega(NORA, "select count(*) from public.leads") === "0", "ziet geen leads");
  for (const t of ["klanten", "partners", "klant_tarieven", "klant_bestanden", "acquisitie_leads"]) check(alsCollega(NORA, `select count(*) from public.${t}`) === "0", `ziet niets in ${t}`);
  check(!mag(() => alsCollega(NORA, "insert into public.leads (name, status) values ('Smokkel', 'te_bellen')")), "kan geen lead aanmaken");
  check(alsCollega(SALES, "select public.mag_documenten()") === "t" && alsCollega(SALES, "select public.has_perm('documenten')") === "f", "wie alleen de bellijst heeft, houdt de documenten");
  check(alsCollega(REDACTEUR, "select public.mag_documenten()") === "f", "een redacteur niet");
  // Via het recht zelf en niet door de functie als anon aan te roepen: dat laat de lokale Postgres (17.6) vallen met een segmentation fault.
  check(sql("select has_function_privilege('anon', 'public.mag_documenten()', 'execute')") === "f", "anon mag de functie niet aanroepen");
  const geheimNora = await stelAuthenticatorIn(NORA.email, NORA.wachtwoord);
  const geheimSales = await stelAuthenticatorIn(SALES.email, SALES.wachtwoord);
  const geheimRedacteur = await stelAuthenticatorIn(REDACTEUR.email, REDACTEUR.wachtwoord);

  const browser = await chromium.launch();
  const paginafouten = [];
  const nieuwePagina = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "nl-NL", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => paginafouten.push(String(e)));
    return page;
  };
  const n = await nieuwePagina(); // Nora, casemanager
  const s = await nieuwePagina(); // sales met alleen de bellijst
  const d = await nieuwePagina(); // de redacteur
  const r = await nieuwePagina(); // het beheer (super admin)

  stap("Nora: Documenten in Mijn React2u");
  await inloggen(n, NORA.email, NORA.wachtwoord, geheimNora);
  await n.goto(`${BASIS}/admin`);
  const menu = await n.locator("aside nav a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  check(menu.includes("/admin/documenten") && (await n.locator("aside").first().innerText()).includes("Mijn React2u"), `Documenten in het menu van Mijn React2u (${menu.join(", ")})`);
  check(!["/admin/bellijst", "/admin/klantenbord", "/admin/acquisitie", "/admin/partners", "/admin/verkoop"].some((h) => menu.includes(h)), "niets van sales in het menu");
  await n.goto(`${BASIS}/admin/documenten`);
  await n.waitForSelector("h1:has-text('Documenten')");
  const soorten = await n.locator("article[data-soort]").evaluateAll((as) => as.map((a) => a.getAttribute("data-soort")));
  check(["brochure", "offerte", "contract", "onboarding", "evaluatie"].every((x) => soorten.includes(x)), `de vijf soorten staan er (${soorten.join(", ")})`);
  check(!soorten.includes("reseller") && !(await n.locator('a[href="/admin/partners"]').count()), "de tegel naar partners niet");
  check(!(await n.locator("text=kon niet laden").count()), "alle soorten laden");
  await n.screenshot({ path: path.join(SHOTS, "01-documenten-casemanager.png"), fullPage: true });

  stap("Nora: elke soort openen");
  for (const [url, kop] of [["/admin/offertes", "Offertes"], ["/admin/offertes/nieuw", "offerte"], ["/admin/offertes/sjablonen", "jablonen"], ["/admin/contracten", "Contracten"], ["/admin/contracten/nieuw", "ontract"], ["/admin/onboarding", "Onboarding"], ["/admin/onboarding/nieuw", "nboarding"], ["/admin/onboarding/werknemers", "erknemer"], ["/admin/brochures", "Brochures"], ["/admin/brochures/nieuw", "rochure"], ["/admin/documenten/evaluaties", "valuaties"]]) {
    await n.goto(`${BASIS}${url}`);
    await n.waitForSelector("h1");
    const h1 = await n.locator("h1").first().innerText();
    check(new URL(n.url()).pathname === url && h1.includes(kop), `${url} opent (${h1})`);
  }

  stap("Nora: de salesschermen blijven dicht");
  for (const url of ["/admin/bellijst", "/admin/klantenbord", "/admin/acquisitie", "/admin/klanten", "/admin/partners", "/admin/verkoop"]) {
    await n.goto(`${BASIS}${url}`);
    check(n.url().includes("fout=geen-rechten"), `${url} stuurt terug naar het dashboard`);
  }

  stap("Nora maakt een klantevaluatie aan");
  await n.goto(`${BASIS}/admin/documenten/evaluaties/nieuw`);
  await n.waitForSelector("#ev-bedrijf");
  await n.fill("#ev-bedrijf", BEDRIJF);
  await n.fill("#ev-cp", "Sanne Vos");
  await n.fill("#ev-email", "sanne@fysiodelinde.test");
  await n.fill("#ev-tel", "040 234 56 78");
  await n.fill("#ev-datum", "2027-01-14");
  await n.fill("#ev-tijd", "10.00 uur");
  await n.fill("#ev-an", "Nora de Wit");
  await n.fill("#ev-af", "Casemanager");
  await n.fill("#ev-at", "06 12345678");
  await n.click("button:has-text('Evaluatie aanmaken')");
  await n.waitForURL(/\/admin\/documenten\/evaluaties\/[0-9a-f-]{36}/, { timeout: 30000 });
  const id = n.url().split("?")[0].split("/").pop();
  check(sql(`select status from public.evaluaties where id = '${id}'`) === "concept", "de evaluatie staat als concept in de database");
  check(sql(`select count(*) from public.evaluatie_gebeurtenissen where evaluatie_id = '${id}' and soort = 'aangemaakt'`) === "1", "met 'aangemaakt' in de tijdlijn");
  check(await n.locator("span:has-text('Concept')").count(), "en het scherm toont het concept");
  await n.goto(`${BASIS}/admin/evaluatievoorbeeld/${id}`);
  check(new URL(n.url()).pathname === `/admin/evaluatievoorbeeld/${id}` && (await n.locator("body").innerText()).includes("Fysio De Linde"), "het voorbeeld opent");
  await n.screenshot({ path: path.join(SHOTS, "02-evaluatie-casemanager.png"), fullPage: false });

  stap("Sales met alleen de bellijst: documenten en sales");
  await inloggen(s, SALES.email, SALES.wachtwoord, geheimSales);
  await s.goto(`${BASIS}/admin/documenten`);
  await s.waitForSelector("h1");
  check(new URL(s.url()).pathname === "/admin/documenten" && (await s.locator('article[data-soort="reseller"]').count()) === 1, "Documenten opent, met de tegel naar partners");
  check((await s.locator("body").innerText()).includes(BEDRIJF) || sql(`select count(*) from public.evaluaties where id = '${id}'`) === "1", "en de evaluatie van Nora staat erbij");
  await s.goto(`${BASIS}/admin/bellijst`);
  check(new URL(s.url()).pathname === "/admin/bellijst", "de bellijst ook");

  stap("De redacteur: geen documenten");
  await inloggen(d, REDACTEUR.email, REDACTEUR.wachtwoord, geheimRedacteur);
  await d.goto(`${BASIS}/admin`);
  check(!(await d.locator('aside nav a[href="/admin/documenten"]').count()), "Documenten staat niet in het menu");
  await d.goto(`${BASIS}/admin/documenten`);
  check(d.url().includes("fout=geen-rechten"), "en het adres stuurt terug");
  check(alsCollega(REDACTEUR, "select count(*) from public.evaluaties") === "0", "de database geeft de redacteur niets");

  stap("Het beheer: alles zoals voorheen, en het recht onder Gebruikers");
  await inloggen(r, BEHEERDER.email, BEHEERDER.wachtwoord, GEHEIM);
  await r.goto(`${BASIS}/admin/documenten`);
  await r.waitForSelector("h1:has-text('Documenten')");
  check((await r.locator("article[data-soort]").count()) === 6, "vijf soorten en de resellerovereenkomst");
  await r.goto(`${BASIS}/admin/gebruikers`);
  await r.waitForSelector("h1");
  check((await r.locator("body").innerText()).includes("Documenten"), "het recht Documenten staat bij de rollen");
  await r.screenshot({ path: path.join(SHOTS, "03-gebruikers-rollen.png"), fullPage: true });

  stap("Telefoon: Documenten voor de casemanager");
  await n.goto("about:blank");
  await n.setViewportSize({ width: 390, height: 844 });
  await n.goto(`${BASIS}/admin/documenten`);
  await n.waitForSelector("h1");
  const over = await overloop(n);
  check(over <= 0, `geen horizontale scroll op 390 px (${over})`);
  await n.screenshot({ path: path.join(SHOTS, "04-documenten-casemanager-390.png"), fullPage: true });

  // Opruimen: de andere tests verwachten een leeg register en de rollen zoals de migraties ze zetten.
  sql(`delete from public.evaluaties where bedrijf = '${BEDRIJF}'; delete from public.leads where name = 'Documententest lead';`);
  sql("update public.roles set permissions = array_append(permissions, 'documenten') where key = 'commercieel' and not ('documenten' = any(permissions))");
  console.log(`\nPaginafouten: ${paginafouten.length ? paginafouten.join("\n") : "geen"}`);
  check(!paginafouten.length, "geen fouten in de browser");
  console.log(fout.length ? `\n${fout.length} MISLUKT:\n- ${fout.join("\n- ")}` : "\nALLES GESLAAGD");
  await browser.close();
  process.exit(fout.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
