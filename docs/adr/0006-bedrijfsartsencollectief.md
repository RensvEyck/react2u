# ADR 0006: React2u als ruggengraat voor een collectief van zelfstandige bedrijfsartsen

Datum: 1 december 2026. Status: voorgesteld, in pilot.

## Context

React2u is een gecertificeerde arbodienst (SBCA, ISO 9001, 27001 en 27701) met een
klein team van casemanagers, taakgedelegeerden en bedrijfsartsen. Sinds november 2026
neemt React2u geen werknemers meer aan; achttien vacatures zijn bewust gesloten
(zie `feedback-open-sollicitatie-altijd` in het geheugen en ADR 0002 over gesloten
vacatures). Tegelijk is het tekort aan bedrijfsartsen het grootste knelpunt in de
markt: werkgevers wachten bij grote arbodiensten weken op een eerste spreekuur en
missen daardoor de probleemanalyse van week 6.

Rens vroeg hoe React2u "echt innovatief de markt in kan als bedrijfsartsencollectief".

## Besluit

React2u positioneert zich als de **ruggengraat voor zelfstandige bedrijfsartsen**:

- de arts blijft ondernemer en houdt het medisch oordeel, de eigen agenda, de eigen
  regio, het eigen tarief en andere opdrachtgevers;
- React2u levert het certificaat (nodig voor werkgevers onder de vangnetregeling),
  werft en contracteert werkgevers, levert per klant een vaste casemanager en een
  taakgedelegeerde, doet planning, dossier, poortwachtertermijnen, facturatie en
  incasso, en betaalt de arts een vooraf afgesproken deel per verrichting.

Naar de markt gaat dat met **één harde belofte**: een eerste spreekuur binnen vijf
werkdagen, openbaar gemeten op de site. En met **gezichten**: elke werkgever krijgt
één vaste bedrijfsarts met naam, zoals hij al één vaste casemanager heeft.

Technisch: twee conceptpagina's (`/snel-een-bedrijfsarts` voor werkgevers,
`/zelfstandig-bedrijfsarts` voor artsen), eigen blokken `bc*`, een instelling
`belofte` voor de gemeten wachttijd, en een kennismaakformulier dat als
terugbelverzoek in het Postvak IN komt. Zie CONTEXT.md, *Bedrijfsartsencollectief*.

## Twee grenzen

1. **Onafhankelijkheid.** De vergoeding van een bedrijfsarts hangt nooit af van de
   duur of de uitkomst van een verzuimtraject. React2u verdient aan snelheid,
   bereikbaarheid en preventie, niet aan het medisch oordeel. Dit staat op beide
   pagina's en hoort letterlijk in de overeenkomst.
2. **Wet DBA.** De Belastingdienst handhaaft sinds 2025 weer op schijnzelfstandigheid.
   De samenwerking is daarom ingericht op ondernemerschap: eigen onderneming, eigen
   beroepsaansprakelijkheidsverzekering, geen gezag of rooster van React2u,
   vervanging binnen het collectief, meerdere opdrachtgevers. De overeenkomst wordt
   juridisch getoetst voordat de eerste arts tekent.

## Alternatieven die we niet kozen

- **Bedrijfsartsen in loondienst werven.** Past niet bij het besluit om geen
  werknemers aan te nemen, en de schaarste maakt het duur en traag.
- **Detachering via een intermediair.** Geen eigen gezicht bij de klant, hoge marges,
  en de arts bouwt niets op.
- **Alleen taakdelegatie uitbreiden.** Verlicht de druk, maar zonder vaste bedrijfsarts
  per klant blijft de belofte van snelheid onhoudbaar.
- **Nog een module of blok op de site.** Meer van hetzelfde is geen vernieuwing
  (`feedback-geen-template-upgrade`); het verschil zit in het model en de belofte.

## Gevolgen

- De belofte verplicht tot meten. Het team vult elke maand het gemiddelde in onder
  Instellingen; de pagina toont het ook als het tegenvalt.
- Namen, foto's en het citaat staan pas live na bevestiging (`bevestigd`,
  `goedgekeurd`), zoals de partnerquotes.
- Vier aannames in de teksten (`_beslissing` in de JSON) wachten op Rens: de
  consequentie als de vijf werkdagen niet gehaald worden, uitbetaling per maand, de
  proefperiode van drie maanden en het citaat.
- De pilot (drie artsen, Zuidoost-Brabant, negentig dagen) bepaalt of het model
  opschaalt; zie `docs/pilot-bedrijfsartsencollectief.md`.
