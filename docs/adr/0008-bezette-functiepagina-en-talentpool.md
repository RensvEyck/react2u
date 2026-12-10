# ADR 0008: Een bezette vacature is een functiepagina met talentpool

**Datum:** 10 december 2026 · **Status:** aangenomen · **Vervangt:** ADR 0002 (gesloten vacature)

## Context

Sinds ADR 0002 houdt een gesloten vacature haar adres, maar als "Vacature
vervuld": titel, kop en tekst zeiden dat er niets meer te halen viel. Volgens
het HALO-herstelplan v2 (10 december 2026) is het verkeer uit Google stabiel
(±120 klikken per week). Het echte verlies zit bij juist die vervulde
vacatures: ze zakken weg, ook uit Google voor Banen. Op dat moment zijn er 18
gesloten en 15 open vacatures. React2u neemt geen werknemers aan, maar wil
kandidaten klaar hebben zodra er weer plek is.

## Besluit

Een vacature met status `closed` is een **bezette functiepagina**:

- **Adres**: hetzelfde, in beide talen. Geen 404 en geen doorverwijzing.
  Verandert de slug, dan volgt er een doorverwijzing, net als bij een open vacature.
- **Titel en kop** gaan over de functie: "{functie} bij React2u • Talentpool",
  of "{functie} • React2u" als dat niet in 60 tekens past (`lib/talentpool.ts`).
  Nergens staat "vervuld".
- **Inhoud**: het werk, salaris, uren en Eindhoven, met "Op dit moment is deze
  plek bezet". De knop is "Laat je gegevens achter" en opent een kort
  formulier met de functie al ingevuld (`Solliciteren` met `talentpool`). Een
  inschrijving is een sollicitatie met `talentpool = true` (migratie 0067),
  met verplichte toestemming om een jaar te bewaren. De open sollicitatie
  blijft als tweede weg.
- **Google**: geen `JobPosting`, wel in `sitemap.xml`, met als lastmod minstens
  10 december 2026 (`functieDatum`). Feeds en Google for Jobs alleen voor open
  vacatures.
- **/vacatures** en de vakgebiedpagina's tonen de bezette functies onder
  "Nu bezet", per vakgebied. Is er niets open, dan staat er "Op dit moment
  zijn alle plekken bezet".
- **Weer open**: dezelfde pagina terug op `published`. `published_at` (de
  `datePosted`) wordt dan opnieuw gezet, een verlopen `valid_through` vervalt
  (`publicatieDatum`, `einddatumBijOpslaan`), en het beheer mailt de talentpool
  in één keer met de kandidaatmail "plek_open". Wie sinds deze opening al
  gemaild is, wordt overgeslagen (`teMailen`).

## Gevolgen

- Sluiten kost geen vindbaarheid en levert kandidaten op. Heropenen is één
  statuswijziging plus één knop.
- In het beheer heet de status "Bezet", niet langer "Gesloten (vervuld)".
- Talentpool-inschrijvingen staan bij Sollicitaties met een eigen label en
  filter, zonder de wachttijdwaarschuwing.
- Migratie 0067 moet vóór de merge op productie staan. Zonder de migratie
  valt de opslag terug op een gewone sollicitatie (`insertMetExtra`), en
  verliest de inschrijving alleen het talentpoolvlag.
