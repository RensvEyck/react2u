import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Client met de service-role-sleutel. **Omzeilt alle RLS.**
 *
 * De rest van dit project werkt bewust zonder deze sleutel — zie CONTEXT.md.
 * Er zijn precies vier dingen die niet zonder kunnen, en meer horen er niet
 * bij te komen:
 *
 * - auth-beheer voor iemand anders (`auth.admin`): een account aanmaken bij het
 *   uitnodigen, en bij Gebruikers de authenticators van een collega tonen en
 *   wissen als die zijn telefoon kwijt is;
 * - een cv uit het publieke formulier in de bucket zetten (src/lib/cvs.ts),
 *   zodat de publieke sleutel daar geen schrijfrecht meer nodig heeft;
 * - de dagelijkse opschoning van verlopen sollicitaties (api/cron/opruimen),
 *   want daar is geen ingelogde beheerder;
 * - de koppeling met Sellbird (koude acquisitie 0068/0069): de webhook
 *   (api/sellbird/webhook, pas ná de controle van de handtekening) en de
 *   nooit-benaderen-lijst die Sellbird ophaalt (api/sellbird/nooit-benaderen,
 *   pas ná het token). Ook daar is niemand ingelogd.
 *
 * Later bijgekomen, met dezelfde reden als de opschoning (geen ingelogde
 * collega): de dagelijkse mails (api/cron/onboarding, klantenbord,
 * weekevaluatie, overleg, herinneringen). En één publiek formulier naast het
 * cv: de herinnering per mail op twee losse sites (lib/siteHerinneringDb.ts,
 * migratie 0074). Daar maakt de server de rij en het token zelf, zodat een
 * buitenstaander met de publieke sleutel geen aanmelding kan maken en daarna
 * zelf bevestigen; bekijken, bevestigen en stoppen lopen wél met de publieke
 * sleutel, via functies met het token als sleutel.
 *
 * Regels die hier gelden:
 *
 * 1. **Niet voor het adminpaneel.** Daar lees en schrijf je met de ingelogde
 *    client uit `server.ts`, zodat de policies blijven gelden. Zou je hier ook
 *    content mee schrijven, dan is elke rolcontrole in dit project zinloos.
 * 2. **Nooit zonder eigen controle aanroepen.** Uitnodigen en tweestaps
 *    herstellen controleren eerst `requirePerm("gebruikers")` (herstellen ook
 *    dat je zelf met een code bent ingelogd); het cv-formulier honeypot, limiet, type en
 *    grootte; de herinnering honeypot, limiet, een geldig adres en een datum
 *    waar nog iets voor te melden is; de cron-route het geheim in de
 *    Authorization-header; de Sellbird-webhook de HMAC-handtekening met
 *    SELLBIRD_WEBHOOK_SECRET; de nooit-benaderen-lijst het token
 *    SELLBIRD_SYNC_TOKEN.
 * 3. **Nooit in de browser.** De import van `server-only` bovenaan laat de
 *    build falen zodra dit bestand in een client component belandt — dat is een
 *    hardere garantie dan een afspraak.
 *
 * De sleutel heet bewust niet `NEXT_PUBLIC_*`; die prefix zou hem in de
 * client-bundel zetten en daarmee publiceren.
 */
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY ontbreekt — uitnodigen en automatisch opschonen werken pas als die in Vercel staat."
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Of de sleutel er is. Alleen of hij gezet is, nooit de waarde. */
export function serviceRoleAvailable(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Of uitnodigen überhaupt kan. Gebruikt om de knop uit te leggen in plaats van te laten falen. */
export const canInvite = serviceRoleAvailable;
