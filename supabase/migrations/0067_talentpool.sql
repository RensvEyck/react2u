-- Talentpool bij bezette functies (HALO-herstelplan v2, 10 dec 2026, stap 1).
--
-- Een gesloten vacature is sinds 0058 een functiepagina: zelfde adres, de
-- tekst over het werk, de melding dat de plek bezet is en een formulier
-- "Laat je gegevens achter". Wie zich zo inschrijft, wil bericht zodra de plek
-- weer open is. Die inschrijving is een gewone sollicitatie (vacancy_id = de
-- bezette functie, retain_longer = true: toestemming om een jaar te bewaren),
-- met `talentpool = true`, zodat het beheer na heropenen precies weet wie het
-- moet mailen. Het mailen zelf staat in het logboek `mails` (migratie 0032,
-- sjabloon "plek_open"), net als de andere kandidaatmails.
--
-- De bewaartermijn volgt lib/retention.ts: met toestemming een jaar, daarna
-- ruimt de dagelijkse opruimtaak de inschrijving op, cv inbegrepen.
--
-- VOLGORDE: na 0066 en VÓÓR de merge. Zonder deze kolom valt het formulier
-- terug op een insert zonder `talentpool` (insertMetExtra in
-- app/(site)/actions.ts): de inschrijving en de toestemming komen binnen,
-- maar als gewone sollicitatie die het beheer niet als talentpool herkent.

alter table public.applications
  add column if not exists talentpool boolean not null default false;

comment on column public.applications.talentpool is
  'Ingeschreven via een bezette functiepagina: bericht zodra de plek weer open is (0067).';

-- Kolomrechten: het publieke formulier mag alleen de kolommen vullen die het
-- nodig heeft (zie 0013, 0015, 0018, 0019, 0020).
grant insert (talentpool) on public.applications to anon, authenticated;

-- Het beheer zoekt per functie wie er wacht.
create index if not exists applications_talentpool_idx
  on public.applications (vacancy_id)
  where talentpool;

notify pgrst, 'reload schema';
