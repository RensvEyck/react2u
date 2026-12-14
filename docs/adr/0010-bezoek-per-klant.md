# ADR 0010: Bezoek per klant koppelen via wat de klant zelf doet

**Datum:** 14 december 2026 · **Status:** aangenomen

## Context

Rens wil per klant zien waar die op de site geweest is en hoe hij bij de
offerte kwam ("maak heatmap bij de klanten zodat we weten waar ze geweest zijn
en hun route naar een offerte", 14 december 2026). De bezoekregistratie is
sinds het begin bewust anoniem: geen IP-adres in de database, een
`visitor_hash` van IP, browser, dag en een geheim zout die elke nacht wisselt.
Daardoor is er geen vaste draad van een persoon door de tijd, en dat is goed.
Het bedrijfsbezoek (herkenning op netwerkeigenaar) vangt alleen bedrijven met
een eigen netwerk; thuiswerkers en kleine werkgevers blijven onzichtbaar.

Alternatieven die we hebben afgewezen:

- **Een vaste cookie per bezoeker** die alle bezoeken aan elkaar rijgt en bij
  een formulier aan het bedrijf hangt. Dat is volgen zonder toestemming en
  vraagt een cookiebanner die de site nu niet nodig heeft.
- **Een hash die niet per dag wisselt.** Dan is de hash een pseudoniem over
  maanden en wordt een IP-adres herleidbaar; dat breekt de belofte in de
  privacyverklaring.
- **Externe tooling** (Leadinfo, Hotjar en zo): nieuwe verwerker, kosten en
  dezelfde privacyvraag, zonder de koppeling aan ons klantenbord.

## Besluit

Een klant wordt aan zijn sitebezoek gekoppeld **alleen op de dagen waarop
iemand van dat bedrijf zich zelf kenbaar maakt**, en alleen met de hash van die
dag:

1. **Een formulier versturen.** Het contactbericht krijgt de hash van de
   inzender mee (`contact_messages.visitor_hash`). Het bericht hoort bij de
   klant via het e-mailadres dat we van die klant kennen.
2. **Een persoonlijke link openen.** Offerte, brochure, contract, onboarding,
   machtiging en evaluatie melden na het laden met het token en de hash van
   dat bezoek aan de database dat deze klant vandaag op de site is
   (`klant_bezoeker_koppelen`, tabel `klant_bezoekers`). Het token is het
   bewijs; de functie slaat niets op als het token niet bestaat.
3. **Het bedrijfsnetwerk**, dat al bestond, blijft een derde weg voor wie het
   recht `bezoek` heeft.

De koppeling is één dag breed: wat de klant op andere dagen deed zonder zich
kenbaar te maken blijft onbekend, en dat accepteren we. Het IP-adres komt
nergens in de database. `klant_bezoekers` gaat na een jaar weg, in de pas met
de bezoekgegevens. De rekenregels (secties, heatmap, weekdag × uur, beste
belmoment, route in drie fasen, statistiek over alle klanten) staan zuiver en
getest in `lib/klantBezoek.ts`, los van de database.

## Gevolgen

- De stamkaart krijgt een tabblad *Bezoek*, het bord een knop ernaartoe, en
  *Bezoek* een tab *Klanten* met het beeld over alle klanten.
- De privacyverklaring moet noemen dat een formulier of persoonlijke link het
  sitebezoek van die dag aan het bedrijf koppelt. Tot die aanvulling staat het
  op de pagina's zelf in een voetnoot voor het team.
- Oudere berichten zijn eenmalig gekoppeld aan de conversie van hetzelfde
  moment (±20 seconden); bezoek van vóór de migratie is daardoor deels
  zichtbaar, maar geen persoonlijke link van vóór 0071 is terug te halen.
- Zonder `ANALYTICS_SALT` koppelt niets; dan toont het tabblad alleen hoe het
  werkt. Collega's die ingelogd zijn tellen nooit mee.
