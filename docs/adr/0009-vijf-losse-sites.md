# ADR 0009: Vijf losse sites op eigen domeinen, uit dezelfde app

**Datum:** 12 december 2026 · **Status:** aangenomen · **Vervangt:** het voorstel uit PR #132 (ADR 0007 op de branch `voordeuren`, nooit gemerged)

## Context

Op 10 november 2026 legde Theiner vijf domeinnamen vast: loonsanctiecheck.nl,
poortwachterwijzer.nl, verzuimvragen.nl, arbodienstvergelijken.nl en
arbodienstoverstappen.nl. Op 3 december koos Rens optie A, *één site, vijf
voordeuren*: elke naam stuurt door naar een pagina op react2u.nl (PR #132).
Die PR is nooit gemerged. De domeinen stonden niet in Vercel en wezen naar de
parkeerpagina van Hostnet. Op 12 december besloot Rens: "De domeinnamen in de
website hebben niet geholpen, dus gaan we ze zoals het eerste plan los
lanceren". Dat is optie B uit het ontwerp van 3 december: elke naam krijgt een
eigen site met een eigen hulpmiddel, tekst, formulier en uiterlijk.

Daarnaast geldt het advies van de SEO-adviseur: tot de meting van half januari
geen adressen, titels of koppen op react2u.nl veranderen. De losse sites mogen
react2u.nl dus niet raken.

## Besluit

**Eén Next.js-app, vijf sites.** De sites draaien in hetzelfde Vercel-project
als react2u.nl, met dezelfde database, hetzelfde formulier en dezelfde meting.
Een tweede project zou dubbele sleutels, een tweede deploy en een tweede
Resend-koppeling vragen, voor vijf pagina's.

- **Routering.** `src/middleware.ts` herkent de host (`siteVoorHost` in
  `lib/losseSites.ts`) en herschrijft elk pad naar `/sites/<slug>/…`. Daar
  staat een eigen route group, `src/app/(sites)/sites/[site]/`, met een eigen
  root layout: geen menu, voet, cookiemelding of chat van react2u.nl.
  `www.` krijgt een 308 naar het kale domein. `/sites/<slug>` op een
  site-domein krijgt een 308 naar `/`. Op react2u.nl geeft `/sites/…` in
  productie een 404, zodat geen pagina op twee adressen staat. Lokaal en op
  een preview werkt het adres wel, om een site te bekijken voordat het domein
  werkt (lokaal ook via `<slug>.localhost`).
- **Omleidingen.** De omleidingen van react2u.nl in `next.config.ts` gelden
  alleen als de host géén losse site is (`missing` met
  `LOSSE_SITE_HOSTS_PATROON`). Anders zou een oud WordPress-adres als
  `loonsanctiecheck.nl/werkgever/diensten/verzuimbegeleiding` naar een
  react2u-pagina springen.
- **Eigen bestanden.** robots.txt, sitemap.xml, llms.txt, icon.svg,
  favicon.ico, apple-icon.png, og.png en (alleen op poortwachterwijzer.nl)
  agenda.ics zijn per site gemaakt. Intern staan ze onder
  `/sites/<slug>/bestanden/` met een neutrale naam, omdat Next een map die
  `icon.svg` of `sitemap.xml` heet als zijn eigen metadata-bestand ziet. De
  middleware vertaalt het publieke adres (`SITE_BESTANDEN`).
- **Inhoud.** `lib/losseSites.ts` is de enige bron: per site host, kleuren,
  teksten, stappen, uitleg, vragen en formuliertekst. Elke site heeft één
  hulpmiddel. De check en de planner zijn dezelfde componenten als op
  react2u.nl (kleuren via CSS-variabelen). De vergelijker, de verzuimvragen
  en de overstap-planner met opzegbrief zijn nieuw (`lib/vergelijker.ts`,
  `lib/verzuimvragen.ts`, `lib/overstap.ts`).
- **Familie van react2u.nl.** Na drie eigen ontwerpen koos Rens op
  14 december 2026 voor de vormtaal van react2u.nl: Outfit en DM Sans, het
  indigo, de roze pil voor de hoofdactie, het gekleurde vlak met de grote
  ronde hoek over een foto, het contactblok en de voet van react2u.nl. Een
  site is eigen door zijn woordmerk, zijn teken en zijn kleur uit het
  labelpalet van React2u (Reward-rood, Resist-groen, Recover-roze,
  Reflex-blauw, Restart-oranje). Op 15 december vond Rens het resultaat "veel
  te druk" en de kop "rommelig": sindsdien is de kop één witte regel, staat
  het instrument op wit met een licht zijvlak en is het contactblok het enige
  donkere vlak (zie *Losse sites → Rust* in CONTEXT.md). Dezelfde dag vroeg
  hij om één indeling voor alle vijf, met alleen de informatie per site
  anders: de vijf hulpmiddelen delen sindsdien één werkblad
  (`components/losse-sites/Werkblad.tsx`) en de pagina's één volgorde en
  dezelfde maten (zie *Losse sites → Eén indeling*).
- **Eerlijk over de afzender.** Elke site zegt in de kop en de voet dat hij
  van React2u is, met naam, adres en KvK. Het contactblok wijst naar de
  dienst op react2u.nl en bij de vragen staan de gidsen (`react2u` per site
  in `lib/losseSites.ts`). Gidslinks gaan naar react2u.nl. De
  React2u-kolom in de vergelijker rekent alleen met de prijslijst
  (`tarieven.json`, Verrichtingenbasis) en is te verbergen.
- **Formulier en meting.** `submitSiteVraag` schrijft naar
  `contact_messages` met "… via <host>" in het onderwerp en mailt het team,
  net als het contactformulier. De sites zetten geen cookies en tonen geen
  cookiemelding. Een bezoek telt onder `/sites/<slug>`, altijd zonder
  bedrijfsherkenning (`consent: false`).

## Gevolgen

- Voor de sites zelf is **geen migratie** nodig. De herinnering per mail op
  poortwachterwijzer.nl en arbodienstoverstappen.nl (14 december 2026) heeft er
  wel een: 0074, met alleen het e-mailadres en de datum, na een bevestiging per
  mail. Zie *Losse sites → React2u reist mee* in CONTEXT.md.
- **Buiten de code** zijn nog drie dingen te doen. Tien hostnamen moeten in
  Vercel komen (apex en www): dat doet Rens, of een sessie met zijn
  uitdrukkelijke toestemming. Theiner moet de DNS zetten (bericht in
  `docs/plan-domeinnamen.md`). Daarna volgt een controle met het paneel
  *Losse sites* op /admin/seo.
- **Google** ziet vijf nieuwe, kleine sites met elk een eigen onderwerp. Ze
  vullen react2u.nl aan in plaats van ermee te concurreren (Rens, 15 december
  2026: "maak het perfecte sites complementair aan React2u.nl"): de site is
  het hulpmiddel, de uitleg staat in de gidsen op react2u.nl. Een controle
  zin voor zin vond daarna nog één gedeelde zin (de eerste vraag van de
  check). De antwoorden op verzuimvragen.nl komen letterlijk uit de gidsen;
  daarom staan in de HTML alleen de vragen en de links naar de gids, en
  verschijnt het antwoord pas als de bezoeker de vraag openklapt. Titels en
  koppen wijken af van de hulpmiddelpagina's op react2u.nl
  (/kennis/loonsanctie-check, /kennis/poortwachter-planner): de losse sites
  richten zich op het dossier testen en op wat nu aan de beurt is, met de
  herinnering per mail die react2u.nl niet heeft.
- **Nieuwe pagina's** op een site horen in de route group en in
  `sitemap` (`bestanden/kaart`). Een nieuwe site komt in `LOSSE_SITES` en in
  `LOSSE_SITE_HOSTS_PATROON`; een test bewaakt dat middleware en
  `next.config.ts` hetzelfde patroon gebruiken.
- **PR #132** (voordeuren) is hiermee achterhaald.
