# ADR 0007: Vijf voordeuren, geen vijf sites

Datum: 2026-12-03 · Status: aangenomen

## Context

Theiner ICT legde op 10 november 2026 vijf domeinnamen vast voor React2u:
verzuimvragen.nl, poortwachterwijzer.nl, loonsanctiecheck.nl,
arbodienstvergelijken.nl en arbodienstoverstappen.nl. Ze wezen begin december
nog alle vijf naar de parkeerpagina van Hostnet en hingen niet aan het
Vercel-project. De vraag was wat ermee te doen: vijf kleine sites, of iets
anders. Het plan met de afweging staat in
[`docs/plan-domeinnamen.md`](../plan-domeinnamen.md); Rens koos op 3 december
2026 voor optie A.

## Beslissing

**Eén site, vijf voordeuren.** Een voordeur is een domeinnaam zonder eigen
site: wie hem intypt, komt met een doorverwijzing uit op de pagina van
react2u.nl die de naam belooft. De lijst staat in
[`src/lib/voordeuren.ts`](../../src/lib/voordeuren.ts) en is de enige bron:
`next.config.ts` maakt er de regels van (`has: host`, zoals `WWW_REDIRECT`),
de hulpmiddelvoet noemt de naam, en `/admin/seo` toont per naam of hij werkt.

Daaruit volgt:

- **De statuscode volgt uit de belofte.** Een naam die al op zijn eigen
  hulpmiddel landt (loonsanctiecheck.nl → de loonsanctie-check,
  poortwachterwijzer.nl → de Poortwachter-planner) is een 308: permanent,
  browsers en Google onthouden de bestemming. Een naam die nog een
  tussenstation krijgt (verzuimvragen.nl → `/kennis`, de twee arbodienst-namen
  → de gids `/arbodienst`) is een 307: tijdelijk, zodat niemand het
  tussenstation vastzet. Zodra het eigen hulpmiddel er is, wisselt `doel` en
  wordt `definitief` waar.
- **Alleen de host telt, het pad gaat niet mee.** Een voordeur heeft één
  deur; `loonsanctiecheck.nl/wat-dan-ook` komt op dezelfde pagina uit. De
  regel pakt de naam met en zonder `www.`.
- **Elke voordeur meet zichzelf.** De bestemming krijgt
  `?utm_source=<naam>&utm_medium=voordeur`, zodat `BronOnthouden` de bron
  "campagne: <naam> / voordeur" meeneemt tot in `/admin/bezoek`, de conversies
  en het klantenbord. Na een paar maanden is per naam te zien of hij gebruikt
  wordt, en dus of hij bij de verlenging mag blijven.
- **De naam staat op de pagina.** De voet van een hulpmiddel met een voordeur
  zegt "Dit hulpmiddel is ook te vinden op loonsanctiecheck.nl": zo is de naam
  "waar" voor wie erdoor kwam, en makkelijk door te geven. Zonder link, want
  die zou alleen terug naar dezelfde pagina sturen.
- **Geen migratie, geen database.** De voordeuren zijn configuratie van de
  site, net als de vaste doorverwijzingen; ze horen bij de code.

## Alternatieven

- **Vijf losse sites**, elk met eigen inhoud. Verdeelt de autoriteit die
  react2u.nl opbouwt over zes domeinen, geeft dubbele inhoud (dezelfde check
  op twee adressen) en vijfvoudig onderhoud, terwijl een domeinnaam die op het
  zoekwoord lijkt sinds 2012 niet meer meetelt bij Google.
- **Doorverwijzen op Vercel-niveau** (domein → ander domein in het
  dashboard). Kan maar één bestemming per domein zonder meting, staat buiten
  de code en is niet te testen. De regels in `next.config.ts` zijn dat wel.
- **Doorverwijzen in de tabel `redirects`** (middleware). Die kent alleen
  paden op react2u.nl zelf, geen hosts, en wordt pas ná `next.config.ts`
  geraadpleegd.
- **Een 301 in plaats van 308.** Next' `permanent: true` geeft 308, net als
  `WWW_REDIRECT`; voor een GET maakt het niets uit en de rest van de site doet
  het al zo.

## Gevolgen

- Een voordeur toevoegen of verleggen is één regel in `VOORDEUREN`; de test
  (`voordeuren.test.ts`) bewaakt dat de bestemming bestaat (kennisbank,
  hulpmiddel of gids), dat alleen een eigen hulpmiddel permanent is en dat de
  regel `www.` meepakt.
- Buiten de code: de tien hostnamen (vijf apex, vijf `www.`) moeten in het
  Vercel-project `react2u` staan en Theiner moet per naam een A-record
  (`76.76.21.21`), een CNAME voor `www` (`cname.vercel-dns.com`) en, omdat de
  namen zelf geen mail sturen, SPF `v=spf1 -all` en DMARC `p=reject` zetten.
  Het paneel *Voordeuren* op `/admin/seo` controleert met één knop of dat
  rond is: een HEAD vanaf de server, zonder de doorverwijzing te volgen.
- Fase 2 van het plan maakt drie namen waar met nieuwe hulpmiddelen in de
  kennisbank (verzuimvragen, arbodienst-vergelijker, overstap-planner). Dat
  zijn eigen beslissingen (2 tot en met 7 in het plan), geen onderdeel van
  deze.
