# Pilotplan bedrijfsartsencollectief

Negentig dagen, drie zelfstandige bedrijfsartsen, Zuidoost-Brabant. Doel: bewijzen dat
React2u als gecertificeerde ruggengraat voor zelfstandige bedrijfsartsen werkt, voor de
arts én voor de werkgever, en dat de belofte *binnen vijf werkdagen bij de bedrijfsarts*
houdbaar is. Achtergrond en de twee grenzen staan in
[ADR 0006](adr/0006-bedrijfsartsencollectief.md); wat er op de site staat in CONTEXT.md,
*Bedrijfsartsencollectief*.

Alles hieronder met "voorstel" erbij is een voorzet voor Rens, geen besluit.

## 1. Hypothese

1. **Artsen willen dit.** Een zelfstandige bedrijfsarts kiest voor React2u als hij zijn
   autonomie houdt, geen administratie hoeft te doen en een transparant aandeel krijgt.
2. **Werkgevers kiezen op snelheid en een gezicht.** Een eerste spreekuur binnen vijf
   werkdagen en een vaste bedrijfsarts met naam zijn het verschil met de grote
   arbodiensten, meer dan de prijs.
3. **De belofte is houdbaar met rekbare capaciteit.** Drie artsen met samen minimaal
   drie vaste dagen per week halen de vijf werkdagen voor de klanten van de pilot.

## 2. Wat er al staat

- `/snel-een-bedrijfsarts`: de belofte, de meter, de vaste bedrijfsarts, vier stappen,
  spelregels en vragen. Live zodra de branch is gemerged (via `MIGRATIE_RESERVE`), uit de
  database zodra migratie 0063 draait.
- `/zelfstandig-bedrijfsarts`: de aansluitpropositie en het kennismaakformulier. Het
  formulier komt in het Postvak IN en per mail op `NOTIFY_BEDRIJFSARTS_TO`.
- Instellingen → *Belofte: gemeten wachttijd*: het maandcijfer voor de meter.
- De bestaande keten voor werkgevers: gids → prijslijst → kennismaken → offerte →
  contract online → onboarding.

## 3. Beslissingen vóór de start (Rens)

| Nr | Beslissing | Staat nu in de teksten als | Waar |
|----|-----------|----------------------------|------|
| 1 | Wat gebeurt er als we de vijf werkdagen niet halen? | Het eerste spreekuur is dan gratis | `snel-een-bedrijfsarts.json`, blok *Wat de belofte precies inhoudt*, punt 4 |
| 2 | Het aandeel van de arts per verrichting | "Een vooraf afgesproken deel", zonder percentage | `zelfstandig-bedrijfsarts.json`, *Zo is het geregeld* en de vragen |
| 3 | Uitbetaling per maand of per kwartaal | Per maand (partners krijgen per kwartaal) | `zelfstandig-bedrijfsarts.json`, *Wat jij houdt, wat wij doen* |
| 4 | Duur van de proefperiode | Drie maanden | `zelfstandig-bedrijfsarts.json`, *In vier stappen aangesloten* |
| 5 | Het citaat van Rens | Voorzet, `goedgekeurd: false` | `zelfstandig-bedrijfsarts.json`, blok *bcWoord* |
| 6 | Mailadres voor aanmeldingen van artsen | `NOTIFY_BEDRIJFSARTS_TO` nog niet gezet in Vercel | Vercel, project react2u |
| 7 | Juridische toets van de overeenkomst (Wet DBA, onafhankelijkheid) | Beloofd op de pagina | Arbeidsrechtjurist, vóór de eerste handtekening |
| 8 | Rechtsvorm van het collectief | Open: dienstverleningsovereenkomst per arts, coöperatie of maatschap | Met de jurist en de accountant |

Voorstel voor 2: een vast percentage van het uurtarief bedrijfsarts op de prijslijst,
gelijk voor elke arts in de pilot, en apart voor verrichtingen met een vaste prijs
(arbeidsdeskundig onderzoek valt buiten de arts). Geen bonus op snelheid of uitkomst,
ook niet voor React2u zelf richting de arts.

## 4. Het aanbod aan de arts

Wat de arts krijgt, in de volgorde waarin hij het vraagt:

1. Eigen klanten met naam en gezicht, in zijn regio; eigen relaties mogen mee onder het
   certificaat en blijven van hem.
2. Een vaste casemanager en een taakgedelegeerde per klant; de arts doet spreekuur en
   advies, niet de administratie.
3. Een transparant aandeel per verrichting, zichtbaar per klant, uitbetaald zonder dat hij
   zelf factureert of incasseert.
4. Eigen agenda: vanaf één vaste dag per week, online, op locatie of in Eindhoven.
5. Intervisie met de andere artsen in het collectief en de intercollegiale toetsing voor
   de herregistratie, georganiseerd door React2u.
6. Een overeenkomst die zijn autonomie vastlegt en op de Wet DBA is getoetst.

## 5. Werving van artsen

Doel: drie aangesloten artsen op dag 30, met samen minimaal drie vaste dagen per week.

- **Eigen netwerk eerst.** De bedrijfsartsen die nu al voor React2u werken en hun
  collega's; de taakgedelegeerden kennen artsen uit eerdere banen.
- **De pagina als brief.** Stuur `/zelfstandig-bedrijfsarts` persoonlijk, met twee zinnen
  erbij; het formulier vraagt alleen wat het gesprek nodig heeft.
- **LinkedIn.** Een bericht van Rens over het waarom (het tekort los je niet op met een
  vacature), met de pagina; de kaart op `/vacatures` vangt wie via "werken bij" zoekt.
- **Beroepsnetwerken.** Netwerken van zelfstandige en freelance bedrijfsartsen en de
  regionale NVAB-kringen: niet adverteren, wel aanwezig zijn en het verhaal vertellen.
- **Niet:** artsen van klanten of partners actief benaderen.

## 6. Werving van werkgevers voor de belofte

Doel: de belofte testen op echte ziekmeldingen, bij bestaande én nieuwe klanten.

- **Bestaande klanten in Zuidoost-Brabant** krijgen de belofte als eerste: hun casemanager
  zegt het bij de volgende ziekmelding en koppelt de vaste bedrijfsarts.
- **De belofte-pagina** in de kennismaakflow: de gids `/bedrijfsarts` linkt ernaar, de
  footer en `/llms.txt` ook. In Search Console de pagina ter indexering aanbieden.
- **Partners** (accountants, salariskantoren, Spine, Jouw HR Partner): de belofte is één
  zin die zij aan hun klanten kunnen doorgeven.
- **Loonsanctie-check en poortwachter-planner** in de kennisbank: wie daar week 6 ziet
  naderen, krijgt de belofte als antwoord.

## 7. Meten

Vier cijfers, elke week bijgewerkt in het weekoverleg, elke maand op de site:

| Cijfer | Hoe | Waar |
|--------|-----|------|
| Wachttijd tot het eerste spreekuur, gemiddeld en het aandeel binnen vijf werkdagen | Per ziekmelding: datum melding bij de casemanager, datum eerste spreekuur; werkdagen tellen | Lijst bij de casemanagers (planning in XpertSuite); het gemiddelde in Instellingen → Belofte |
| Eerste spreekuren | Aantal per week, per arts | Dezelfde lijst |
| Aangesloten artsen en hun vaste dagen | Ondertekende overeenkomsten | Rens |
| Nieuwe basiscontracten waarbij de belofte genoemd is | Vraag bij elke kennismaking: wat gaf de doorslag | Postvak IN, het klantenbord |

Voorstel voor de lat op dag 90: minimaal negentig procent van de eerste spreekuren binnen
vijf werkdagen, drie aangesloten artsen die blijven, en minimaal vijf nieuwe werkgevers
die de belofte als reden noemen. Haalt de pilot twee van de drie, dan verder met
bijsturen; haalt hij er één of geen, dan stoppen of het model aanpassen.

Op de site komt alleen het gemiddelde, geen dossiers of namen van werknemers (zie
*Niets medisch in het portaal*).

## 8. Ritme en tijdlijn

| Week | Wat |
|------|-----|
| 0 | Beslissingen uit hoofdstuk 3; jurist gevraagd; `NOTIFY_BEDRIJFSARTS_TO` gezet; branch gemerged en migratie 0063 gedraaid |
| 1 tot 2 | Gesprekken met de eerste artsen (eigen netwerk); LinkedIn-bericht; bestaande klanten in de regio horen de belofte |
| 3 tot 4 | Eerste overeenkomsten getekend na de juridische toets; namen en regio's op de site (`bevestigd: true`) |
| 5 tot 12 | Draaien. Wekelijks dertig minuten: de vier cijfers, wat de arts nodig heeft, wat de werkgever zegt. Elke maand het gemiddelde in Instellingen |
| 13 | Evaluatie met de artsen en het team op de lat uit hoofdstuk 7. Besluit: opschalen naar Limburg en de volgende regio's, bijsturen of stoppen |

## 9. Risico's en wat we eraan doen

- **Schijnzelfstandigheid (Wet DBA).** Geen gezag, geen rooster van React2u, eigen
  onderneming, vervanging, meerdere opdrachtgevers; overeenkomst juridisch getoetst vóór
  de eerste handtekening. Geen arts die in de praktijk alleen voor React2u werkt zonder
  dat zelf te kiezen.
- **De onafhankelijkheid van het oordeel.** Geen vergoeding die van de uitkomst of de
  duur afhangt, ook niet verkapt (bonussen, targets). Staat op beide pagina's en in de
  overeenkomst.
- **De belofte niet halen.** Rekbare capaciteit door drie artsen en online spreekuren;
  de taakgedelegeerde onder supervisie als eerste contact; de consequentie uit beslissing 1
  is bewust klein genoeg om vol te houden. Een tegenvallend cijfer staat openbaar op de
  pagina, in roze.
- **Kwaliteit onder het certificaat.** De SBCA-eisen gelden voor het werk van aangesloten
  artsen: dezelfde werkwijze, dossiervoering en klachtenprocedure als voor het eigen team;
  intervisie en toetsing horen bij het aanbod.
- **Te weinig artsen.** Eigen netwerk eerst; lukt het in dertig dagen niet om drie artsen
  te vinden, dan is dat zelf een uitkomst van de pilot: dan ligt het aan het aanbod, en
  dat herzien we vóór we werkgevers meer beloven.

## 10. Wat na de pilot kan

Pas na een geslaagde pilot, niet eerder: een eigen pagina per bedrijfsarts, de belofte op
de homepage, een kwartaalcijfer over verzuim uit het collectief als pers- en
kennisbankstuk, uitbreiding per regio, en een witlabelversie van de belofte voor partners.
