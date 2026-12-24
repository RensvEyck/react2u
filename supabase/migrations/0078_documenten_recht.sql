-- Documenten als eigen recht (Rens, 24 december 2026: "Casemanagers moeten ook toegang hebben
-- tot documenten").
--
-- Tot nu toe hingen de documenten voor klanten (offertes, contracten, onboarding, brochures en
-- klantevaluaties) aan het recht `bellijst`. Dat recht opent ook de bellijst, het klantenbord,
-- de koude acquisitie, de stamkaarten, de partners en de verkoopcijfers: te veel voor een
-- casemanager die alleen een onboarding of evaluatie moet kunnen maken en volgen.
--
-- Daarom:
-- - Het recht `documenten`: alle vijf de soorten openen, maken, versturen en volgen, en de
--   offertesjablonen die daarbij horen. Niets van sales.
-- - mag_documenten(): wie `documenten` heeft of `bellijst`. Sales houdt dus alles wat het had,
--   ook als bij een rol alleen `bellijst` staat aangevinkt (de app kent dezelfde regel:
--   metAfgeleideRechten() in lib/permissions.ts).
-- - De policies van de documenttabellen kijken naar mag_documenten() in plaats van naar
--   has_perm('bellijst'). Verder verandert er niets aan: dezelfde namen, dezelfde soorten in de
--   tijdlijnen. Wat de klant zelf doet, loopt als altijd via de functies met het token.
-- - De rol `werknemer` (de casemanagers) krijgt het recht; rollen met `bellijst` krijgen het
--   vinkje erbij, zodat het scherm Gebruikers laat zien wat ze al konden.
--
-- Niet in dit recht: leads, klanten (stamkaart), klantbestanden, afwijkende tarieven, partners
-- en hun bestanden, koude acquisitie. Die blijven bij `bellijst`.
--
-- Veilig om vóór de code te draaien: de oude schermen vragen `bellijst`, en wie dat heeft
-- voldoet ook aan mag_documenten().

create or replace function public.mag_documenten() returns boolean
language sql stable security definer set search_path = public
as $$
  select public.has_perm('documenten') or public.has_perm('bellijst');
$$;

revoke all on function public.mag_documenten() from public, anon;
grant execute on function public.mag_documenten() to authenticated;

/* ---------- de documenten zelf ---------- */

alter policy "bellijst beheert brochures" on public.brochures
  using (public.mag_documenten()) with check (public.mag_documenten());
alter policy "bellijst beheert contracten" on public.contracten
  using (public.mag_documenten()) with check (public.mag_documenten());
alter policy "bellijst beheert evaluaties" on public.evaluaties
  using (public.mag_documenten()) with check (public.mag_documenten());
alter policy "bellijst beheert offertes" on public.offertes
  using (public.mag_documenten()) with check (public.mag_documenten());
alter policy "bellijst beheert onboardings" on public.onboardings
  using (public.mag_documenten()) with check (public.mag_documenten());
alter policy "bellijst beheert offertesjablonen" on public.offerte_sjablonen
  using (public.mag_documenten()) with check (public.mag_documenten());

/* ---------- tijdlijnen, checklists en machtigingen: lezen ---------- */

alter policy "bellijst leest brochuretijdlijn" on public.brochure_gebeurtenissen
  using (public.mag_documenten());
alter policy "bellijst leest contracttijdlijn" on public.contract_gebeurtenissen
  using (public.mag_documenten());
alter policy "bellijst leest evaluatietijdlijn" on public.evaluatie_gebeurtenissen
  using (public.mag_documenten());
alter policy "bellijst leest offertetijdlijn" on public.offerte_gebeurtenissen
  using (public.mag_documenten());
alter policy "bellijst leest onboardingtijdlijn" on public.onboarding_gebeurtenissen
  using (public.mag_documenten());
alter policy "bellijst leest checklists" on public.contract_checklists
  using (public.mag_documenten());
alter policy "bellijst leest machtigingen" on public.onboarding_machtigingen
  using (public.mag_documenten());

/* ---------- tijdlijnen: schrijven, met dezelfde soorten als voorheen ---------- */

alter policy "bellijst schrijft brochuretijdlijn" on public.brochure_gebeurtenissen
  with check (public.mag_documenten() and soort in ('aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'ingetrokken', 'heropend'));
alter policy "bellijst schrijft contracttijdlijn" on public.contract_gebeurtenissen
  with check (public.mag_documenten() and soort in ('aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'ingetrokken', 'heropend'));
alter policy "bellijst schrijft evaluatietijdlijn" on public.evaluatie_gebeurtenissen
  with check (public.mag_documenten() and soort in ('aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'ingetrokken', 'heropend'));
alter policy "bellijst schrijft offertetijdlijn" on public.offerte_gebeurtenissen
  with check (public.mag_documenten() and soort in ('aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'ingetrokken', 'heropend'));
alter policy "bellijst schrijft onboardingtijdlijn" on public.onboarding_gebeurtenissen
  with check (public.mag_documenten() and soort in ('aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'afgerond', 'ingetrokken', 'heropend', 'gewist', 'taak', 'live'));

/* ---------- het recht bij de rollen ---------- */

update public.roles
set permissions = array_append(permissions, 'documenten')
where (key = 'werknemer' or 'bellijst' = any(permissions)) and not ('documenten' = any(permissions));
