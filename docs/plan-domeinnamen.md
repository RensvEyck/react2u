# Plan: vijf voordeuren naar react2u.nl

De vijf domeinnamen die Theiner ICT op 10 november 2026 voor React2u heeft
vastgelegd, en wat we ermee doen.

Datum: 2 december 2026 · Status: beslissing 1 genomen op 3 december 2026 (optie A,
één site met vijf voordeuren, ADR 0007); fase 1 gebouwd; beslissingen 2 t/m 7 open

## In één alinea

De vijf namen worden **voordeuren**: korte adressen die je kunt uitspreken,
op een LinkedIn-post zetten of in een belgesprek noemen, en die met een
permanente doorverwijzing uitkomen op de pagina van react2u.nl die de naam
belooft. Geen vijf losse websites: dat verdeelt de autoriteit die react2u.nl
net opbouwt over zes domeinen, vervijfvoudigt het onderhoud en levert sinds
2012 geen rankingvoordeel meer op. Twee namen beloven iets dat nog niet
bestaat (arbodienst vergelijken, arbodienst overstappen) en één belooft meer
dan er staat (verzuimvragen); daarvoor komen drie nieuwe hulpmiddelen in de
kennisbank, waar ze meetellen voor react2u.nl. Elke voordeur geeft zijn naam
mee als bron, zodat `/admin/bezoek` laat zien welke naam werkt. Na acht weken
weten we welke namen we gebruiken en welke we bij de verlenging laten vallen.

## De feiten

| Domein | Vastgelegd | Nameservers | Wijst nu naar |
|---|---|---|---|
| verzuimvragen.nl | 10 nov 2026 | ns01/ns02.hostnet.nl | 185.85.17.248, lege parkeerpagina van Hostnet (HTTP 200, geen HTTPS) |
| poortwachterwijzer.nl | idem | idem | idem |
| loonsanctiecheck.nl | idem | idem | idem |
| arbodienstvergelijken.nl | idem | idem | idem |
| arbodienstoverstappen.nl | idem | idem | idem |

- Registratie en DNS lopen via Theiner ICT (support@theiner.nl), net als bij
  react2u.nl. Theiner voert DNS-wijzigingen uit; wij sturen een kant-en-klaar
  bericht (zie de bijlage). Zie ook [docs/dns-omzetting.md](dns-omzetting.md).
- Geen van de vijf hangt aan het Vercel-project `react2u`. Dat project kent nu
  `react2u.nl`, `www.react2u.nl` (308 naar het kale domein),
  `react2u.vercel.app` en het stagingdomein `react2u-v5.vercel.app`.
- De automodus-classifier blokkeert het toevoegen van domeinen via de
  Vercel-MCP (categorie "DNS / Domain / Cert Changes"). Rens voegt ze zelf toe
  in het dashboard (Settings → Domains) of geeft er in de sessie toestemming
  voor.
- Op react2u.nl staat al wat drie van de vijf namen beloven: de
  loonsanctie-check (`/kennis/loonsanctie-check`, twaalf vragen met gewicht),
  de Poortwachter-planner (`/kennis/poortwachter-planner`, alle termijnen als
  datums plus een agendabestand) met de checklist poortwachterdossier, en de
  kennisbank (`/kennis`, vier onderwerpen, dertien gidsen, zoeken in de
  browser). De gids over de arbodienst (`/arbodienst`) heeft een stappenplan
  "Zo kies je een arbodienst, of stap je over" en een tabel met negen vragen
  om een arbodienst op te beoordelen.
- De herkomstmeting (migratie 0047) kent `?utm_source=…` al: BronOnthouden
  zet het in de sessie als bron "campagne: <naam> / <medium>", en die bron
  reist mee naar elk formulier, de kaart op het klantenbord en `/admin/bezoek`.
  Een voordeur hoeft dus alleen een utm mee te geven om meetbaar te zijn.

## De keuze: één site, vijf voordeuren

**Aanbevolen: elke naam wijst permanent door naar één pagina op react2u.nl.**

Waarom niet vijf losse sites:

- **Autoriteit.** Google rekent links en vertrouwen per domein. react2u.nl
  staat sinds de HALO-fixes en de gidsen op de eerste twee pagina's voor de
  woorden waar deze namen over gaan; een nieuw domein begint op nul en haalt
  die positie niet in met dezelfde inhoud. Exact-match-domeinen tellen sinds
  de EMD-update van 2012 niet meer mee als rankingsignaal.
- **Dubbele inhoud.** Dezelfde loonsanctie-check op twee domeinen is precies
  wat we met de noindex op `*.vercel.app` nu voorkomen. Een canonical lost dat
  op papier op, maar dan rankt het losse domein alsnog niet en heb je het
  onderhoud wel.
- **Onderhoud.** Vijf sites betekent vijf keer: certificaten, Search Console,
  privacyverklaring, cookiemelding, llms.txt, sitemap, mailinstellingen en een
  eigen vormgeving die niet "React2u" mag heten en het toch is. HALO's oordeel
  over react2u.nl was "technisch sterk, maar te breed opgezet"; dit zou de
  breedte verdubbelen.
- **Vertrouwen.** Een werkgever die op poortwachterwijzer.nl een check doet en
  dan een offerte van React2u krijgt, voelt zich bedrogen. Wie direct op
  react2u.nl landt, weet van wie het hulpmiddel is.

Wat de namen wél opleveren als voordeur:

- **Uitspreekbaar.** "Kijk op loonsanctiecheck.nl" werkt in een belgesprek,
  op een beurs en in een LinkedIn-post; "react2u.nl/kennis/loonsanctie-check"
  niet.
- **Meetbaar.** Elke voordeur geeft zijn naam mee als bron. Voor het eerst
  zien we per uiting wat hij oplevert, tot aan de getekende offerte.
- **Beschermd.** Niemand anders kan er een vergelijkingssite of een
  concurrent op zetten.
- **Open einde.** Blijkt één naam veel gebruikt te worden en vraagt die om een
  eigen gezicht, dan kan dat later alsnog, met cijfers in de hand.

Het alternatief (een of meer losse sites) staat onderaan bij de beslissingen,
zodat Rens het bewust kan kiezen.

## Per domein

| Domein | Belooft | Wijst naar (fase 1) | Wijst naar (na fase 2) | Status |
|---|---|---|---|---|
| loonsanctiecheck.nl | "Hoe groot is mijn risico op een loonsanctie?" | `/kennis/loonsanctie-check` | gelijk | 308, definitief |
| poortwachterwijzer.nl | "Welke termijn komt eraan en wanneer?" | `/kennis/poortwachter-planner` | gelijk | 308, definitief |
| verzuimvragen.nl | "Elke verzuimvraag van een werkgever beantwoord" | `/kennis` | `/kennis/verzuimvragen` | 307 tot fase 2c, dan 308 |
| arbodienstvergelijken.nl | "Arbodiensten naast elkaar leggen" | `/arbodienst` (gids) | `/kennis/arbodienst-vergelijken` | 307 tot fase 2b, dan 308 |
| arbodienstoverstappen.nl | "Overstappen zonder dat een dossier een termijn mist" | `/arbodienst` (gids) | `/kennis/arbodienst-overstappen` | 307 tot fase 2a, dan 308 |

Regels die voor alle vijf gelden:

- **Elk pad op de voordeur gaat naar dezelfde pagina.** Niemand typt een pad
  op zo'n adres; `loonsanctiecheck.nl/wat-dan-ook` komt gewoon op de check
  uit. Zo bestaat er nooit een tweede adres voor een pagina.
- **Ook `www.`** Vercel verlangt apex en www als twee domeinen; beide wijzen
  door. Zonder www-record komt een deel van de bezoekers op een foutmelding.
- **Met bron.** Het doel krijgt `?utm_source=<domein>&utm_medium=voordeur`
  mee, dus de bron wordt "campagne: loonsanctiecheck.nl / voordeur". De
  canonical van de doelpagina wijst al naar het kale pad, dus Google ziet geen
  tweede URL.
- **Tijdelijk (307) zolang het einddoel nog niet bestaat.** Een 308 wordt door
  browsers lang onthouden; wie arbodienstoverstappen.nl in week 49 bezoekt en
  in januari opnieuw, moet dan op de nieuwe planner uitkomen, niet op de gids.
  Zodra het einddoel live is, wordt het een 308.
- **Nooit inhoud op de voordeur zelf.** De doorverwijzing staat in
  `next.config.ts` en loopt vóór elke pagina; een test bewaakt dat elke
  voordeur een doorverwijzing is, nooit een 200.

## Fase 1: de voordeuren aansluiten (week 49, deze week)

### In de code (één PR, geen migratie)

1. **`src/lib/voordeuren.ts`**: één lijst, de enige bron voor de rest van de
   site:
   ```ts
   export const VOORDEUREN = [
     { host: "loonsanctiecheck.nl", doel: "/kennis/loonsanctie-check", definitief: true },
     { host: "poortwachterwijzer.nl", doel: "/kennis/poortwachter-planner", definitief: true },
     { host: "verzuimvragen.nl", doel: "/kennis", definitief: false },
     { host: "arbodienstvergelijken.nl", doel: "/arbodienst", definitief: false },
     { host: "arbodienstoverstappen.nl", doel: "/arbodienst", definitief: false },
   ];
   ```
   plus een functie die er de redirectregels van maakt: `has: [{ type: "host",
   value: "(www\\.)?<host>" }]`, `source: "/:path*"`, destination
   `https://react2u.nl<doel>?utm_source=<host>&utm_medium=voordeur`,
   `permanent: definitief` (308 of 307). Dezelfde opbouw als `WWW_REDIRECT`.
2. **`next.config.ts`**: de regels vóór `WWW_REDIRECT` in `redirects()`.
3. **Test** (`src/lib/voordeuren.test.ts`): elke host is uniek, elk doel
   bestaat (een hulpmiddel uit `HULPMIDDELEN`, een gids uit `GIDSEN` of
   `/kennis`), elk definitief doel is een 308, en de regel matcht zowel de
   host als `www.`.
4. **Hulpmiddelvoet**: een hulpmiddel met een voordeur noemt die onderaan
   ("Dit hulpmiddel is ook te vinden op loonsanctiecheck.nl"). Zo wordt de
   naam onthouden door wie hem later wil doorgeven, en is de naam voor
   bezoekers "waar". Klein; `Hulpmiddel` krijgt een optioneel veld `voordeur`.
5. **`/admin/seo`**: een paneel *Voordeuren* dat per naam toont waar hij heen
   wijst en, met één knop, live controleert of het domein een 307/308 naar
   react2u.nl geeft (een HEAD vanaf de server). Rens ziet dan zonder terminal
   of Theiner klaar is.
6. **Documentatie**: ADR 0007 *Vijf voordeuren, geen vijf sites* (0006 is
   vergeven op de branch `bedrijfsartsencollectief`), een sectie *Voordeuren*
   in CONTEXT.md en het woord "voordeur" in het begrippenkader.

Geen migratie, geen wijziging aan de database. Branch vanaf `origin/master`
in een eigen worktree; mergen pas als de checks groen zijn en de
mergestatus CLEAN is.

### In Vercel (Rens, of met toestemming in de sessie)

Tien domeinen toevoegen aan project `react2u` (Settings → Domains): de vijf
apex-namen en de vijf `www.`-varianten. Vercel toont dan per domein de
verwachte DNS-records en de status "Invalid Configuration" tot Theiner klaar
is. Het Hobby-plan staat 50 domeinen per project toe; we komen op 14.

### Bij Theiner (bericht in de bijlage)

Per domein vier regels: het A-record voor de apex, de CNAME voor www, en twee
records die misbruik voorkomen van een domein dat zelf geen mail verstuurt
(SPF `v=spf1 -all` en DMARC `p=reject`). Zonder die laatste twee kan iedereen
mail "van" loonsanctiecheck.nl sturen, en een afgewezen phishingmail op onze
naam is slechter dan geen mail. Kan Hostnet geen CNAME op `www` aan, dan ook
daar `A 76.76.21.21`, zoals in het runbook van september.

### Controle na de omzetting

Binnen een uur na Theiners bevestiging, voor elk van de tien hostnamen:

```bash
for d in loonsanctiecheck.nl www.loonsanctiecheck.nl poortwachterwijzer.nl www.poortwachterwijzer.nl verzuimvragen.nl www.verzuimvragen.nl arbodienstvergelijken.nl www.arbodienstvergelijken.nl arbodienstoverstappen.nl www.arbodienstoverstappen.nl; do printf "%-32s " "$d"; curl -s -o /dev/null -m 10 -w "%{http_code} %{redirect_url}\n" "https://$d/"; done
```

Verwacht: `308` of `307` met een `https://react2u.nl/…?utm_source=…` erachter.
Een `000` of een SSL-fout betekent dat Vercel het certificaat nog niet heeft:
in het dashboard onder Domains opnieuw laten controleren, zoals op 29
september bij react2u.nl nodig was. Daarna in `/admin/bezoek` kijken of de
eerste bezoeken met bron "campagne: … / voordeur" binnenkomen.

## Fase 2: de namen waarmaken (drie hulpmiddelen, december en januari)

Drie van de vijf namen beloven iets dat react2u.nl nog niet heeft. Elk wordt
een hulpmiddel in de kennisbank, met dezelfde opzet als de drie bestaande:
puur in `lib/`, getest, code in plaats van inhoud in de database (ADR 0004),
in `HULPMIDDELEN` zodat sitemap, kennishub, onderwerppagina, llms.txt en de
strook op de dienstpagina hem vanzelf kennen. Volgorde op koopintentie.

### 2a. Overstap-planner (`/kennis/arbodienst-overstappen`), week 50

Wie "arbodienst overstappen" zoekt, heeft een arbodienst en is er klaar mee.
Dat is de warmste bezoeker die de site kan krijgen.

- **Invoer**: einddatum of verlengdatum van het huidige contract, de
  opzegtermijn (een, twee of drie maanden, of zelf invullen) en de gewenste
  startdatum.
- **Uitkomst**: de uiterste opzegdatum, en de zes stappen uit de gids
  (`/arbodienst`, blok *Zo kies je een arbodienst, of stap je over*) als
  tijdlijn met datums, van "weet wat je nodig hebt" tot "informeer je
  medewerkers". Agendabestand (`agenda.ics`) zoals bij de Poortwachter-planner.
- **Opzegbrief**: een modelbrief aan de huidige arbodienst, ingevuld met
  bedrijfsnaam, arbodienst, contractnummer en einddatum, om te kopiëren of te
  downloaden. Keuze voor Rens: vrij beschikbaar, of per mail als pdf via het
  patroon van de checklist (aanvraag in het Postvak IN, dus een lead).
- **De belofte van React2u** onderaan: de overstap regelen wij. Machtiging
  online getekend, de opdracht aan de latende arbodienst namens de werkgever
  (onboardingmodule, PR #80), lopende dossiers zonder gat. Knoppen
  *Kennismaken* en *Bel ons*, zonder voornaam.
- **Techniek**: `lib/overstap.ts` (opzegdatum met maandgrenzen, de stappen
  met hun afstand tot de startdatum) met test; de brief als tekst in
  `lib/opzegbrief.ts`. Geen migratie; een aanvraag per mail gebruikt
  `contact_messages` zoals `submitChecklist`.

### 2b. Arbodienst-vergelijker (`/kennis/arbodienst-vergelijken`), week 51

- **Invoer**: tot drie arbodiensten naast elkaar (namen vul je zelf in), de
  negen vragen uit de tabel in de gids als ja/nee/onbekend, en de
  prijsonderdelen die een offerte uit elkaar trekken: abonnement per
  werknemer per jaar, uurtarief bedrijfsarts, tarief per onderzoek, wat er
  niet in zit.
- **Uitkomst**: een score per kolom, per arbodienst de lijst "wat je mist",
  en de totale kosten bij het eigen aantal werknemers en een geschat aantal
  consulten. Af te drukken (printstijl; geen server-pdf nodig). Antwoorden
  blijven in de browser, zoals bij de loonsanctie-check.
- **React2u als kolom**: standaard een vierde kolom, vooraf ingevuld uit de
  open prijslijst (`tarieven.json` en het tarievenjaar in `site_settings`),
  duidelijk gelabeld en met één klik te verbergen. Alleen feiten, geen
  oordeel over anderen: de bezoeker vult de concurrent zelf in. Keuze voor
  Rens of die kolom er standaard bij staat.
- **Techniek**: `lib/arbodienstVergelijken.ts` met test; `Hulpmiddel.soort`
  krijgt de waarde `vergelijker`.

### 2c. Verzuimvragen (`/kennis/verzuimvragen`), week 2 van 2027

- **Alle vragen op één plek**: de blokken *Veelgestelde vragen* uit de
  dertien gidsen (ruim zeventig vragen) als één doorzoekbare lijst per
  onderwerp, elke vraag met de link naar zijn gids. Een gids houdt zijn eigen
  FAQ-schema; de verzamelpagina krijgt géén tweede FAQ-schema met dezelfde
  vragen.
- **Stel je verzuimvraag**: een formulier (vraag, e-mailadres, telefoon
  optioneel, herkomst), met de WebMCP-kenmerken van de andere formulieren.
  Komt als bericht met onderwerp "Verzuimvraag" in het Postvak IN. Belofte op
  de pagina: antwoord van een casemanager binnen één werkdag, over de
  werkgeverskant van verzuim. Niets medisch, geen advies over een individueel
  dossier: dat hoort bij de bedrijfsarts en in XpertSuite.
- **De kringloop**: een beantwoorde vraag die vaker kan komen, wordt
  geanonimiseerd een nieuwe vraag in de lijst (en waar het past in de gids).
  Zo groeit verzuimvragen.nl uit echte vragen, wat ook voor ChatGPT en
  Copilot de vindbaarste vorm is (tien sollicitaties kwamen al via ChatGPT).
- **Techniek**: `lib/verzuimvragen.ts` verzamelt de vragen uit
  `src/content/*.json` met test op aantal en links; het formulier in
  `actions.ts` met `contact_messages`, geen migratie.

### Afronding fase 2

Na elke oplevering het doel in `VOORDEUREN` omzetten (`definitief: true`,
dus 308) en de controle uit fase 1 herhalen. De vijf hulpmiddelpagina's
noemen in hun voet hun voordeur.

## Fase 3: de namen gebruiken en meten (vanaf januari 2027)

Een voordeur zonder uiting is een parkeerpagina met een omweg. Het gebruik:

- **LinkedIn**: één post per naam, vijf weken lang één per week, elk met het
  hulpmiddel als onderwerp en de korte naam als link.
- **Bellijst en belbureau**: de regel "kijk even op loonsanctiecheck.nl" in
  het belscript bij een werkgever met een lopend dossier, en
  arbodienstoverstappen.nl bij wie een arbodienst heeft.
- **Handtekening en documenten**: de drie werkgeversnamen onder de
  mailhandtekening van sales, en een regel *Handige hulpmiddelen* in de
  brochure.
- **Google Ads**: nu niet. Eerst zien wat de namen organisch en via LinkedIn
  doen.

Meten gebeurt met wat er is: `/admin/bezoek` telt per bron, de kaart op het
klantenbord draagt de bron tot aan de offerte. Eind januari 2027 (acht weken
na fase 1) de balans per naam: bezoeken, aanvragen, offertes. Dan drie
uitkomsten per domein: blijven gebruiken, laten verlopen bij de verlenging
(rond 10 november 2027, Theiner herinnert eraan), of juist uitbouwen.

## Beslissingen voor Rens

1. **Eén site met vijf voordeuren** (aanbevolen), of toch een of meer losse
   sites. Een losse site kost per naam ongeveer wat de kennisbank kostte en
   begint op nul.
2. **Volgorde van fase 2**: overstappen, dan vergelijken, dan verzuimvragen
   (aanbevolen, op koopintentie). Of een andere volgorde, of alleen fase 1.
3. **Vercel**: de tien domeinen zelf toevoegen in het dashboard, of
   toestemming geven zodat het in de sessie gebeurt.
4. **Theiner**: het bericht uit de bijlage doorsturen, of laten versturen
   vanaf rens@react2u.nl.
5. **Opzegbrief**: vrij te downloaden, of per mail als pdf (een lead in het
   Postvak IN). Aanbevolen: vrij, met de pdf per mail als extra knop.
6. **React2u-kolom in de vergelijker**: standaard aan (aanbevolen, met
   verbergknop) of standaard uit.
7. **Verzuimvragen**: wie beantwoordt binnen één werkdag, en past dat in de
   werkrij *Vandaag*? Zonder iemand die het doet, blijft de belofte van de
   pagina af en wordt het alleen de vragenlijst.

## Risico's en wat we bewust niet doen

- **Niet** dezelfde pagina op twee hostnamen serveren. Altijd doorverwijzen;
  de test en het paneel in `/admin/seo` bewaken het.
- **Geen** Search Console-property per voordeur. Een domein dat alleen
  doorverwijst heeft er niets aan; de doelpagina's staan al onder
  `sc-domain:react2u.nl`. Mocht een naam later een eigen site worden, dan wel.
- **poortwachterwijzer.nl lijkt op de Werkwijzer Poortwachter van UWV.** De
  planner zegt al dat hij geen oordeel van UWV geeft; de voordeur landt op
  react2u.nl, dus de afzender is altijd zichtbaar. Geen UWV-blauw, geen
  "officieel".
- **Certificaten.** Vercel vraagt ze zelf aan, maar deed dat in september
  niet; na de DNS-wijziging handmatig controleren.
- **Browsercache van een 308.** Daarom 307 voor de drie namen waarvan het
  einddoel nog komt.
- **Mail op de nieuwe domeinen.** Er is geen mail en die komt er ook niet;
  SPF `-all` en DMARC `reject` zorgen dat niemand anders het namens ons doet.
  Komt er ooit mail, dan eerst die records aanpassen.
- **Hostnet en CNAME.** Lukt een CNAME op `www` niet naast andere records,
  dan een A-record; dat staat ook in het bericht aan Theiner.
- **Kosten.** Een .nl-domein kost rond de tien euro per jaar; vijf namen zijn
  geen reden om te twijfelen, wel om na acht weken te kiezen.

## Volgorde en omvang

| Stap | Wat | Omvang | Migratie | Wacht op |
|---|---|---|---|---|
| 1 | PR *Voordeuren*: lijst, redirects, test, voet, paneel, ADR 0007, CONTEXT.md | klein, één dag | geen | akkoord op beslissing 1 |
| 1 | Domeinen in Vercel | tien keer klikken | geen | beslissing 3 |
| 1 | DNS door Theiner | bericht sturen, wachten | geen | beslissing 4 |
| 1 | Controle: tien hostnamen, certificaten, eerste bronnen in `/admin/bezoek` | een kwartier | geen | Theiner |
| 2a | PR *Overstap-planner* met opzegbrief | middel, twee tot drie dagen | geen | beslissing 5 |
| 2b | PR *Arbodienst-vergelijker* | middel, twee tot drie dagen | geen | beslissing 6 |
| 2c | PR *Verzuimvragen*: lijst en formulier | middel, twee dagen | geen | beslissing 7 |
| 2 | Doelen omzetten naar 308, controle herhalen | klein | geen | elke oplevering |
| 3 | Vijf LinkedIn-posts, belscript, handtekening, brochure | buiten de code | geen | fase 2a live |
| 3 | Evaluatie per naam | eind januari 2027 | geen | acht weken cijfers |

## Bijlage: bericht aan Theiner

Onderwerp: DNS voor de vijf nieuwe domeinen (react2u)

> Beste Jarmo,
>
> Bedankt voor het vastleggen van de vijf domeinen op 10 november. Willen
> jullie voor elk van de vijf dezelfde records zetten? De domeinen gaan
> doorverwijzen naar react2u.nl via Vercel, net als react2u.nl zelf.
>
> Voor **verzuimvragen.nl, poortwachterwijzer.nl, loonsanctiecheck.nl,
> arbodienstvergelijken.nl en arbodienstoverstappen.nl**, elk:
>
> | Type | Naam | Waarde |
> |---|---|---|
> | A | `@` | `76.76.21.21` |
> | CNAME | `www` | `cname.vercel-dns.com` |
> | TXT | `@` | `v=spf1 -all` |
> | TXT | `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;` |
>
> Eventuele bestaande A-records van de parkeerpagina (185.85.17.248) op `@`
> en `www` mogen weg. Er komt geen mail op deze domeinen; de twee TXT-records
> voorkomen dat iemand anders mail namens deze namen verstuurt. Lukt een
> CNAME op `www` niet naast andere records, zet dan ook op `www` een A-record
> `76.76.21.21`.
>
> Aan react2u.nl verandert niets.
>
> Willen jullie een berichtje sturen als het staat? Dan controleren wij
> binnen een uur de doorverwijzing en de certificaten.
>
> Met vriendelijke groet,
> Rens van Eyck
