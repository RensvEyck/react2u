# Plan: vijf losse sites lanceren

De vijf domeinnamen die Theiner ICT op 10 november 2026 voor React2u
vastlegde, krijgen elk een eigen site met één gratis hulpmiddel (ADR 0009).
Rens besloot dat op 12 december 2026: "De domeinnamen in de website hebben
niet geholpen, dus gaan we ze zoals het eerste plan los lanceren".

## Waar het stond op 12 december

- Optie A (*één site, vijf voordeuren*, 3 december) is nooit live geweest.
  PR #132 (branch `voordeuren`) staat nog open en is niet gemerged.
- De domeinen staan niet in Vercel.
- De DNS van alle vijf wijst nog naar de parkeerpagina van Hostnet
  (185.85.17.248).

## Wat er gebouwd is (branch `losse-sites`)

| Domein | Hulpmiddel | Belofte |
|---|---|---|
| loonsanctiecheck.nl | De check, twaalf vragen, en de twaalf stukken op volgorde van de week | Loop je risico op een loonsanctie? Check je dossier. |
| poortwachterwijzer.nl | De planner met agendabestand en herinnering per mail | Welke poortwachtertermijn is nu aan de beurt? |
| verzuimvragen.nl | 92 vragen, doorzoekbaar; het antwoord bij openklappen, met de link naar de gids | Welke vraag over verzuim heb jij? |
| arbodienstvergelijken.nl | Drie arbodiensten naast elkaar, op service en kosten | Wat kost een arbodienst echt? |
| arbodienstoverstappen.nl | Uiterste opzegdatum, zeven stappen, opzegbrief als Word | Wanneer moet je opzeggen? |

Elke site heeft:

- een eigen kleur en woordmerk, een eigen pictogram en een eigen deelafbeelding;
- eigen teksten, uitleg en veelgestelde vragen;
- een formulier dat in Berichten binnenkomt met "via <domein>";
- een privacypagina, en geen cookies;
- een eigen robots.txt, sitemap en llms.txt.

React2u staat er eerlijk bij: in de kop, de voet en het formulier. Daarnaast
reist React2u mee met wat de bezoeker zelf doet: de uitkomst van het hulpmiddel
kan mee in het formulier (een vinkje, standaard uit), elke agenda-afspraak en
elke afdruk noemt het nummer van React2u, en op poortwachterwijzer.nl en
arbodienstoverstappen.nl kan de bezoeker een herinnering per mail aanzetten.
Alleen voor die herinnering is een migratie nodig (0074).

## Wat er nog moet gebeuren, buiten de code

### 1. In Vercel (Rens, of een sessie met uitdrukkelijke toestemming)

Voeg tien domeinen toe aan project `react2u` (Settings → Domains): de vijf
kale namen en de vijf `www.`-varianten. Vercel toont per domein "Invalid
Configuration" tot Theiner klaar is. Het plan staat 50 domeinen per project
toe; daarmee komen we op 14.

### 2. Bij Theiner (bericht hieronder; Rens stuurt het zelf)

Per domein vier regels: een A-record voor de kale naam, een CNAME voor www, en
twee records tegen misbruik (SPF `v=spf1 -all` en DMARC `p=reject`). Er komt
geen mail op deze domeinen. Zonder die twee kan iedereen mail "van"
loonsanctiecheck.nl sturen.

### 3. Controle na de omzetting

Ga naar /admin/seo, paneel *Losse sites*, en klik op *Controleer nu*. Per
domein moet de kale naam "werkt" tonen (200, de eigen site) en www een 308
naar de kale naam. Met de terminal kan het ook:

```bash
for d in loonsanctiecheck poortwachterwijzer verzuimvragen arbodienstvergelijken arbodienstoverstappen; do printf "%-26s " "$d.nl"; curl -s -o /dev/null -m 10 -w "%{http_code} %header{x-losse-site}  " "https://$d.nl/"; curl -s -o /dev/null -m 10 -w "www: %{http_code} %{redirect_url}\n" "https://www.$d.nl/"; done
```

Een `000` of een SSL-fout betekent dat Vercel het certificaat nog niet heeft.
Laat het dan in het dashboard onder Domains opnieuw controleren, zoals op 29
september bij react2u.nl.

### 4. Bij Google (na de controle)

Voeg per domein een eigendom toe in Search Console (domein-eigendom, TXT-record
via Theiner, of URL-voorvoegsel met de HTML-tag) en dien `sitemap.xml` in. Vraag
de voorpagina aan via URL-inspectie.

## Daarna: gebruiken en meten

- In Bezoek staat elke site als `/sites/<slug>`. Berichten van de sites
  hebben "via <domein>" in het onderwerp.
- Na acht weken (begin februari 2027) per site kijken naar bezoek, berichten
  en de zoekwoorden in Search Console. Op basis daarvan beslissen: uitbouwen,
  zo laten, of de naam bij de verlenging in november 2027 laten gaan.
- react2u.nl verandert niet. Het advies om tot de meting van half januari
  geen adressen, titels of koppen te veranderen, blijft staan.

## Open voor Rens

1. **Live zetten**: de PR mergen en migratie 0074 op productie draaien (de
   herinnering per mail). Zonder 0074 werkt alles behalve die herinnering: het
   formulier meldt dan dat het nu niet kan. De dagelijkse ronde
   (`/api/cron/herinneringen`) staat in `vercel.json` en gebruikt de
   `CRON_SECRET` en service-role-sleutel die er al zijn.
2. **Vercel**: de tien domeinen toevoegen, of toestemming geven om dat in de
   sessie te doen.
3. **Theiner**: het bericht hieronder versturen.
4. **PR #132** (voordeuren) sluiten. Die is achterhaald.
5. **Aannames om te bevestigen**:
   - "binnen één werkdag" als antwoordtermijn op alle sites;
   - de React2u-kolom staat standaard aan in de vergelijker;
   - de voorbeeldwaarden in de vergelijker (25 medewerkers, 10 uur
     casemanager, 6 uur bedrijfsarts, 2 analyses);
   - de opzegbrief als gratis Word-bestand, met de zin over het overdragen
     van dossiers met toestemming van de medewerkers.

## Bijlage: bericht aan Theiner

Onderwerp: DNS voor de vijf nieuwe domeinen (react2u)

> Beste Jarmo,
>
> Bedankt voor het vastleggen van de vijf domeinen op 10 november. Willen
> jullie voor elk van de vijf dezelfde records zetten? Elk domein krijgt een
> eigen website, gehost bij Vercel, net als react2u.nl.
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
> De bestaande A-records van de parkeerpagina (185.85.17.248) op `@` en `www`
> mogen weg. Er komt geen mail op deze domeinen; de twee TXT-records voorkomen
> dat iemand anders mail namens deze namen verstuurt. Lukt een CNAME op `www`
> niet naast andere records, zet dan ook op `www` een A-record `76.76.21.21`.
>
> Aan react2u.nl verandert niets.
>
> Willen jullie een berichtje sturen als het staat? Dan controleren wij
> binnen een uur de sites en de certificaten.
>
> Met vriendelijke groet,
> Rens van Eyck
