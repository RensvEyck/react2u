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
| `lead.created` | Bedrijf, contact en lead (fase *Benaderd*) |
| `reply.received` | Antwoord in de tijdlijn. Bij *interested* of *accepted_offer*: de lead gaat naar *Gereageerd* en het team krijgt een mail. Staat er nog geen eigenaar op de lead, dan komt hij in de strook "Klaar om toe te wijzen". Bij *unsubscribe*: het contact wordt afgemeld. |
| `meeting.booked` | De afspraak in de tijdlijn, fase *Afspraak* |
| `stage.changed` | Fase volgens Sellbird. Een lead gaat alleen vooruit, nooit uit *Klant* of *Afgewezen* terug. |
| `test.ping` | Antwoordt 200 en slaat niets op |

Fases: new → Benaderd, talking → Gereageerd, meeting_booked → Afspraak,
proposal → Offerte, won → Klant, lost → Afgewezen.

**Wat Sellbird niet meldt:** wanneer een mail echt verstuurd is (er is geen
event voor). *Benaderd* betekent dus "toegevoegd in Sellbird". Concepten
goedkeuren gebeurt in Sellbird zelf: de goedkeur-API daarvan werkt alleen
lokaal met een gebruikerstoken, dus de admin kan dat niet overnemen.

## Instellen

1. **Migratie** `supabase/migrations/0068_koude_acquisitie.sql` draaien in Supabase.
2. **Omgevingsvariabelen** in Vercel (Production, en Preview als je daar test):

   | Variabele | Wat |
   |---|---|
   | `SELLBIRD_WEBHOOK_SECRET` | Gedeeld geheim, minstens 32 tekens. Maak er een met `openssl rand -hex 32`. Zonder dit geheim antwoordt de webhook 503 en neemt hij niets aan. |
   | `SUPABASE_SERVICE_ROLE_KEY` | Bestaat al. De webhook schrijft ermee, maar pas nadat de handtekening klopt. |
   | `NOTIFY_ACQUISITIE_TO` | Optioneel: wie de mail krijgt bij een positieve reactie (komma's tussen adressen). Zonder deze variabele gaat de mail naar de salesadressen (`NOTIFY_SALES_TO`). |

3. **Sellbird**: zet hetzelfde geheim in de omgeving van Sellbird (ook
   `SELLBIRD_WEBHOOK_SECRET`) en voeg de webhook toe aan de configuratie:

   ```yaml
   webhooks:
     - url: https://www.react2u.nl/api/sellbird/webhook
       secret_env: SELLBIRD_WEBHOOK_SECRET
   ```

   Stuur daarna een test-event vanuit Sellbird (`test.ping`). Het antwoord moet
   200 zijn.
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
