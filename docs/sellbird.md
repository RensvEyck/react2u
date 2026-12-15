# Sellbird koppelen aan Koude acquisitie

Sellbird ([github.com/ethanplusai/sellbird](https://github.com/ethanplusai/sellbird))
draait als **eigen, losse tool** voor de koude outreach. De admin volgt alleen
mee: Sellbird stuurt events naar een webhook, de admin zet die op het bord
**Koude acquisitie** (`/admin/acquisitie`). Er zit geen code van Sellbird in
deze repository: Sellbird valt onder AGPL-3.0, en de koppeling loopt alleen
over HTTP (webhook in, CSV-bestand uit).

## Wat er binnenkomt

| Sellbird-event | In de admin |
|---|---|
| `lead.created` | Bedrijf, contact en lead (fase *Benaderd*). Bestaat het bedrijf al, dan komt de persoon als contact op dezelfde kaart. |
| `reply.received` | Antwoord in de tijdlijn. Bij *interested* of *accepted_offer*: de lead gaat naar *Gereageerd* en het team krijgt een mail. Staat er nog geen eigenaar op de lead, dan komt hij in de strook "Klaar om toe te wijzen". Bij *unsubscribe*: het contact wordt afgemeld. |
| `meeting.booked` | De afspraak in de tijdlijn, fase *Afspraak* |
| `stage.changed` | Fase volgens Sellbird. Een lead gaat alleen vooruit, nooit uit *Klant* of *Afgewezen* terug. |
| `test.ping` | Antwoordt 200 en slaat niets op |

**Wat een `lead.created` meebrengt** (sinds 14 dec 2026, een aanvulling op
Sellbird's `docs/events.md`): naast `data.person` (id, email, name, title,
company, stage, source, en nu ook phone, linkedin_url en email_status) stuurt
Sellbird `data.company` mee: name, domain, website, location, industry,
company_size, phone, source en source_url. De webhook zet website, plaats en
branche op het bedrijf en het telefoonnummer op het contact (het nummer van de
persoon, anders dat van het bedrijf: een algemene postbus is de receptie).
Alleen lege velden worden gevuld; wat het team invulde blijft staan. Sellbird's
"General inbox" heet hier "Algemene postbus". Een OpenStreetMap-categorie
("car_repair") wordt een Nederlandse branche ("Garagebedrijf", `brancheLabel`).

## Eén kaart per bedrijf

Sinds migratie 0073 (Rens, 14 dec 2026) is een lead het **bedrijf**, niet de
persoon: een bedrijf met drie contactpersonen staat één keer op het bord, met
de drie namen op de kaart. Wat dat betekent:

- **Webhook**: een tweede persoon bij een bekend bedrijf (zelfde naam, zie
  `bedrijfSleutel`) wordt een contact op de bestaande kaart; de tijdlijn krijgt
  "Toegevoegd" met zijn naam. Elke regel in de tijdlijn zegt over wie hij gaat
  (`acquisitie_activiteiten.contact_id`). Een afmelding of *lost* van één
  persoon zet het bedrijf pas op *Afgewezen* als er geen andere, niet-afgemelde
  contactpersoon meer is. Personen zonder bedrijf en zonder bedrijfsdomein
  ("Onbekend bedrijf") krijgen ieder een eigen kaart.
- **Leadpagina**: elke contactpersoon staat er één keer, met alles bij elkaar
  (naam, functie, e-mail, telefoon, LinkedIn, afgemeld, geverifieerd); achter
  *Bewerken* het formulier en het wissen (AVG), dat per persoon is: alleen zijn
  gegevens en zijn antwoorden gaan weg, de kaart blijft. *Contactpersoon
  toevoegen* voor wie het team zelf kent. De tijdlijn noemt de persoon alleen
  als het bedrijf meer contactpersonen heeft.
- **Offerte maken** neemt de eerste contactpersoon met een naam die niet
  afgemeld of gewist is.
- **Bestaande kaarten** zijn bij de migratie samengevoegd: per bedrijf bleef de
  verste lead (fase, dan eigenaar, dan de oudste), de tijdlijnen gingen samen.

## Drie borden

Sinds migratie 0072 (Rens, 14 dec 2026) heeft koude acquisitie drie borden, met
een schakelaar boven de pipeline (`?bord=mkb|flex|partner`):

| Bord | Wie | Komt erop via de branche met |
|---|---|---|
| **MKB Nederland** | Werkgevers met personeel in loondienst, door heel Nederland: logistiek, productie, bouw, horeca, zorg, retail | alles wat niet flex of partner is |
| **Flexbranche** | Payrollbedrijven, backoffice-bureaus, grote uitzendbureaus die eigenrisicodrager zijn | uitzend, detacher, payroll, backoffice, staffing, employment_agency |
| **Partnerprogramma** | HR-bureaus, accountants, boekhouders en salariskantoren die klanten doorverwijzen | accountant, administratie, boekhoud, salaris, HR-bureau, assurantie |

Het segment staat op het bedrijf (`acquisitie_bedrijven.segment`, `segmentVoor`
in `src/lib/acquisitie.ts`) en wordt bepaald zodra de branche voor het eerst
bekend is. Op de leadpagina zet het team een bedrijf naar een ander bord; dat
overschrijft de webhook daarna niet meer.

## Vier manieren van zoeken

Sellbird vult de borden; hoe het bedrijven vindt, bepaalt wat erop komt.

1. **Kaart** (`sellbird discover`, OpenStreetMap, gratis, geen sleutel): per
   stad op branchecategorie. Sinds 15 december 2026 over heel Nederland (Rens:
   "alle bedrijven door heel Nederland, niet enkel in de buurt van Eindhoven"):
   28 steden over alle provincies, straal 35 km, in `icp.geography` en
   `icp.geo_coordinates` van `sellbird.local.yaml`. De zoekopdracht blijft
   binnen de landsgrens (rond Venlo vielen zo 27 Duitse uitzendbureaus af);
   `scripts/zoek_per_stad.sh` in de Sellbird-kloon draait de steden één voor
   één en probeert steden opnieuw waar de gratis servers haperden. Kent geen
   omvang en geen personen; levert vooral algemene postbussen. Goed voor de
   brede vulling van de borden, niet voor het droomklantprofiel.
2. **Google** (Serper, sleutel `SERPER_API_KEY` in Sellbird's `.env`, 2.500
   zoekopdrachten gratis): Sellbird zoekt op de profielbeschrijving, laat zijn
   model per bedrijf beoordelen of het past (omvang 10-250, branche) en zoekt
   de DGA, HR-manager of hoofd P&O. Dit is de manier voor de droomklant. De
   sleutel maakt Rens zelf aan.
3. **Vacatures**: werkgevers die nu personeel zoeken in de doelbranches hebben
   personeel in loondienst. Een lijst uit vacaturesites (bijvoorbeeld via Claude
   met de Indeed-koppeling) gaat als CSV via Lijsten → Importeren het bord op;
   de webhook is er niet voor nodig.
4. **Eigen lijst**: een CSV (bedrijf, website, plaats, branche, naam, functie,
   e-mail, telefoon) of één bedrijf met de hand, onder Lijsten. Het bord volgt
   uit de branche, of je kiest het zelf.

Bij elke manier geldt de nooit-benaderen-lijst (hieronder) en keurt Rens elke
mail goed in Sellbird.

Fases: new → Benaderd, talking → Gereageerd, meeting_booked → Afspraak,
proposal → Offerte, won → Klant, lost → Afgewezen.

**Wat Sellbird niet meldt:** wanneer een mail echt verstuurd is (er is geen
event voor). *Benaderd* betekent dus "toegevoegd in Sellbird". Concepten
goedkeuren gebeurt in Sellbird zelf: de goedkeur-API daarvan werkt alleen
lokaal met een gebruikerstoken, dus de admin kan dat niet overnemen.

## Bestaande relaties worden nooit benaderd

Klanten en iedereen die al bij React2u bekend is, worden nooit koud benaderd.
Dat geldt voor alles op het klantenbord (elke status, ook Inactief), offertes,
brochures, contracten, onboardings, evaluaties, losse opdrachten en partners
(migratie 0069). Ze worden herkend op e-mailadres, op domein van een
e-mailadres of website (behalve gmail en andere gratis maildiensten) en op
bedrijfsnaam.

**De bellijst hoort er niet bij.** Wie alleen op de bellijst (`/admin/bellijst`)
staat, mag Sellbird wél mailen (Rens, 14 dec 2026, migratie 0070): bellen en
mailen zijn allebei koude acquisitie. Komt zo'n bedrijf op het klantenbord of
krijgt het een offerte, dan is het alsnog beschermd.

De admin bewaakt dat op vier plekken:

| Waar | Wat er gebeurt |
|---|---|
| **Export naar Sellbird** | Een bestaande relatie gaat nooit mee in de CSV. Op Lijsten staat zo'n bedrijf gemarkeerd en is het niet aan te vinken. |
| **Import en handmatig toevoegen** | Een bestaande relatie wordt overgeslagen of geweigerd. |
| **Webhook** | Noemt Sellbird een bestaande relatie, dan maakt de admin geen bedrijf, contact of lead aan en bewaart hij de inhoud niet. Het team krijgt één waarschuwing per adres, en Lijsten toont "Sellbird noemde bestaande relaties". Uitzondering: een koude lead die via de admin zelf een offerte kreeg, loopt gewoon door. |
| **Bord** | Een koude lead die intussen ergens anders als relatie bekend is, krijgt de melding "Bestaande relatie: zet in Sellbird op de blokkadelijst". |

**Belangrijk: Sellbird verstuurt de mails, niet de admin.** Iemand die je
rechtstreeks in Sellbird importeert of die Sellbird zelf vindt, houdt de admin
niet tegen. Daarom moet de lijst ook in Sellbird staan, in de blokkadelijst
(`sellbird suppressions`). Sellbird controleert die bij elke mail en elke
import. Laat hem automatisch bijwerken op de machine waar Sellbird draait:

```sh
#!/bin/sh
# sellbird-nooit-benaderen.sh: haalt de nooit-benaderen-lijst van React2u op en
# zet nieuwe regels op de blokkadelijst van Sellbird. Elk uur via cron.
# Een fout laat alles zoals het was: de volgende run probeert het opnieuw.
set -eu

# --- Aanpassen ---
SELLBIRD_MAP=/pad/naar/sellbird
# Map waar `sellbird` staat (zie `command -v sellbird`), vooraan in PATH:
PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
# Zonder www: www.react2u.nl stuurt door (308), en die doorverwijzing volgt curl hier niet.
URL=https://react2u.nl/api/sellbird/nooit-benaderen
# Eén regel "Authorization: Bearer <token>", chmod 600. Zo staat het token
# niet in de crontab en niet in de lijst met processen.
HEADER="$HOME/.sellbird-sync-header"
# -----------------

export PATH
# Cron heeft een andere taalinstelling dan een terminal; sort en comm moeten
# bij elke run hetzelfde sorteren, anders kan een nieuwe regel wegvallen.
export LC_ALL=C

nu() { date '+%Y-%m-%d %H:%M:%S'; }
trap 's=$?; [ "$s" -eq 0 ] || echo "$(nu) FOUT (code $s): niets bijgewerkt"' EXIT

cd "$SELLBIRD_MAP"
curl -fsS --max-time 60 -H @"$HEADER" "$URL" > nooit.nieuw
# Alleen domeinen en adressen. Iets anders (een doorverwijzing, een foutpagina)
# komt nooit op de blokkadelijst; dan stopt het script en blijft alles zoals het was.
if grep -Evxq '[^[:space:]]+[.][A-Za-z0-9-]{2,}' nooit.nieuw; then
  echo "$(nu) onverwacht antwoord van $URL"; exit 3
fi
touch nooit.gedaan
sort -u nooit.nieuw | comm -13 nooit.gedaan - > nooit.toevoegen
nieuw=0
while read -r regel; do
  sellbird suppressions add "$regel" >/dev/null
  nieuw=$((nieuw + 1))
done < nooit.toevoegen
sort -u nooit.nieuw > nooit.gedaan
rm -f nooit.toevoegen
echo "$(nu) ok: $(wc -l < nooit.gedaan | tr -d ' ') op de lijst, $nieuw nieuw toegevoegd"
```

Instellen, als de gebruiker onder wie Sellbird draait:

1. Sla het script op als `sellbird-nooit-benaderen.sh`, zet bovenin `SELLBIRD_MAP`
   op de map van Sellbird, en maak het uitvoerbaar: `chmod +x sellbird-nooit-benaderen.sh`.
2. Kijk met `command -v sellbird` waar `sellbird` staat. Staat die map niet in de
   `PATH`-regel van het script, zet hem er dan vooraan bij. Cron kent zelf maar een
   paar mappen.
3. Zet het token in een bestand dat alleen jij kunt lezen (`<token>` is de waarde van
   `SELLBIRD_SYNC_TOKEN` in Vercel):

   ```sh
   umask 077
   printf 'Authorization: Bearer %s\n' '<token>' > ~/.sellbird-sync-header
   chmod 600 ~/.sellbird-sync-header
   ```

4. De eerste run met de hand, en dan controleren dat jullie klanten erin staan:

   ```sh
   /pad/naar/sellbird-nooit-benaderen.sh && sellbird suppressions
   ```

5. De regel voor de crontab (`crontab -e`), elk uur op minuut 7, met een log:

   ```cron
   7 * * * * /pad/naar/sellbird-nooit-benaderen.sh >> /pad/naar/sellbird/nooit.log 2>&1
   ```

   In `nooit.log` komt na elke run een regel `ok: … op de lijst, … nieuw toegevoegd`,
   of `FOUT (code …): niets bijgewerkt`. Bij een fout blijft alles zoals het was,
   en de volgende run probeert het opnieuw.

Waarom het script er zo uitziet:
- `LC_ALL=C`: cron heeft een andere taalinstelling dan een terminal. Zonder deze regel
  sorteren de run met de hand en de cron-runs anders, en kan `comm` een nieuwe klant
  zonder foutmelding overslaan.
- Een eigen `PATH`: zodat cron `sellbird` vindt.
- `curl -H @bestand`: het token staat niet in de crontab en niet in de lijst met
  processen (`ps`). Dit vraagt curl 7.55 of nieuwer.
- Een logregel na elke run, ook als die misgaat.

Doe stap 4 **vóór de eerste campagne**. Het adres `/api/sellbird/nooit-benaderen` bestaat pas als deze code online staat. Zonder
script kan het ook met de hand: Lijsten → Nooit benaderen → Lijst downloaden,
en dan `xargs -n1 sellbird suppressions add < sellbird-nooit-benaderen.txt`.

Twee kanttekeningen:

- Sellbird kan alleen adressen en domeinen blokkeren. Een bestaande relatie die
  alleen een bedrijfsnaam heeft, of alleen een gmail-adres, staat in de lijst
  met dat adres. Een collega met een ander adres bij datzelfde bedrijf houdt
  alleen de admin tegen, bij import, export en in de webhook. Vul op het
  klantenbord dus de website van een klant in.
- De lijst haalt nooit iets weg: wie ooit relatie was, blijft geblokkeerd. Moet er
  toch iets van de blokkadelijst af (zoals de bellijst vóór migratie 0070), zoek dan
  het id met `sellbird suppressions list` en haal het weg met
  `sellbird suppressions remove <id>`; het script zet het niet terug.


1. **Migraties** `0068_koude_acquisitie.sql` en `0069_acquisitie_beschermd.sql` draaien in Supabase.
2. **Omgevingsvariabelen** in Vercel (Production, en Preview als je daar test):

   | Variabele | Wat |
   |---|---|
   | `SELLBIRD_WEBHOOK_SECRET` | Gedeeld geheim, minstens 32 tekens. Maak er een met `openssl rand -hex 32`. Zonder dit geheim antwoordt de webhook 503 en neemt hij niets aan. |
   | `SUPABASE_SERVICE_ROLE_KEY` | Bestaat al. De webhook schrijft ermee, maar pas nadat de handtekening klopt. |
   | `SELLBIRD_SYNC_TOKEN` | Geheim waarmee Sellbird de nooit-benaderen-lijst ophaalt, minstens 24 tekens (`openssl rand -hex 32`). Zonder dit geheim geeft `/api/sellbird/nooit-benaderen` 503. |
   | `NOTIFY_ACQUISITIE_TO` | Optioneel: wie de mail krijgt bij een positieve reactie (komma's tussen adressen). Zonder deze variabele gaat de mail naar de salesadressen (`NOTIFY_SALES_TO`). |

3. **Sellbird**: zet hetzelfde geheim in de omgeving van Sellbird (ook
   `SELLBIRD_WEBHOOK_SECRET`) en voeg de webhook toe aan de configuratie:

   ```yaml
   webhooks:
     - url: https://react2u.nl/api/sellbird/webhook   # zonder www: www stuurt door (308)
       secret_env: SELLBIRD_WEBHOOK_SECRET
   ```

   Stuur daarna een test-event vanuit Sellbird (`test.ping`). Het antwoord moet
   200 zijn. Zet ook het script voor de nooit-benaderen-lijst aan (zie hierboven)
   en draai het één keer.
4. **Rechten**: iedereen met het salesrecht (`bellijst`) ziet alles en kan
   leads bewerken. Alleen wie het nieuwe recht **Persoonsgegevens wissen**
   (`persoonsgegevens_wissen`) heeft, mag een lead verwijderen of de gegevens
   van een contact wissen. De migratie geeft dat recht aan de rollen superadmin
   en beheerder. Geef het bij Gebruikers → Rollen aan andere rollen als dat nodig is.

## Veiligheid en privacy

- **Handtekening**: elke aanvraag moet de header `Sellbird-Signature: t=<unix>,v1=<hex>` hebben,
  een HMAC-SHA256 van `"<t>.<body>"` met het geheim. Ontbreekt die, klopt die niet,
  of is hij meer dan 5 minuten oud, dan volgt 401 en wordt er niets opgeslagen.
- **Idempotent**: het event-id gaat in `sellbird_events`. Komt hetzelfde event nog eens binnen
  (Sellbird probeert opnieuw tot er een 2xx komt), dan antwoordt de webhook 200 met
  `"dubbel"` en doet verder niets. Een event waarvan het verwerken halverwege misliep,
  krijgt 500. Sellbird stuurt het dan opnieuw, en dat lukt alsnog.
- **Afmelden**: een antwoord met intent *unsubscribe* zet het contact op afgemeld. Een afgemeld
  contact gaat nooit mee in een export.
- **Wissen op verzoek** (leadpagina → Contactgegevens wissen):
  - Naam, e-mail, functie, telefoon en LinkedIn worden leeggemaakt, net als de tekst van
    antwoorden en notities en de ruwe events.
  - Het e-mailadres gaat als sha-256-hash op een blokkadelijst. Een later event over dat adres
    wordt geweigerd, zodat de persoon niet terugkomt.
  - **Zet de persoon ook in Sellbird op de never-email-lijst**: de admin kan dat niet voor je doen.

## Lijsten naar Sellbird

Onder **Lijsten** importeer je een CSV met bedrijven (kolom `bedrijf` verplicht;
optioneel website, kvk, plaats, branche, naam, functie, e-mail, telefoon). Je kunt
ook een bedrijf met de hand toevoegen. Filter de lijst, vink bedrijven aan en kies
**Exporteer voor Sellbird**. Je krijgt dan een CSV met de kolommen van `sellbird import`
(`email,first_name,last_name,title,company,phone,linkedin_url`). Afgemelde, gewiste,
dubbele en ongeldige adressen worden overgeslagen. Importeer het bestand daarna in Sellbird:

```sh
sellbird import sellbird-import-2026-12-13.csv
```

## Lokaal testen

```sh
# 1. In .env.local
SELLBIRD_WEBHOOK_SECRET=lokaal-geheim
SUPABASE_SERVICE_ROLE_KEY=...   # van je lokale of test-Supabase

# 2. Testleads in een lokale database (nooit in productie)
psql "$DATABASE_URL" -f supabase/seed/acquisitie_testleads.sql

# 3. Een getekend event sturen
npm run dev
BODY='{"id":"evt_lokaal_1","type":"reply.received","created_at":"2026-12-13T10:00:00","api_version":"2026-11-22","data":{"person":{"id":"p_lokaal","email":"test@voorbeeld.test","name":"Test Persoon","company":"Testbedrijf","stage":"talking"},"intent":"interested","text":"Graag meer info"}}'
T=$(date +%s)
SIG=$(printf '%s' "$T.$BODY" | openssl dgst -sha256 -hmac "lokaal-geheim" -hex | sed 's/.* //')
curl -i http://localhost:3000/api/sellbird/webhook \
  -H "content-type: application/json" \
  -H "sellbird-signature: t=$T,v1=$SIG" \
  --data "$BODY"
```

Stuur je hetzelfde event nog eens, dan krijg je `"uitkomst":"dubbel"`. Met een ander geheim
krijg je 401.

Tests:

- `npm test`: de webhook met een geldige, ongeldige en verlopen handtekening, een dubbel
  event, een afmelding, een geblokkeerd adres, en verwerken dat mislukt en opnieuw lukt.
  Zie `src/app/api/sellbird/webhook/route.test.ts` en `src/lib/acquisitie.test.ts`.
- `E2E_ALLEEN=acquisitie npm run e2e`: de hele keten op een lokale Supabase-stack (Docker en
  Supabase CLI 2.98). Webhook op de echte server, bord, leadpagina, feed, cijfers, import en
  export, wissen en verwijderen.
