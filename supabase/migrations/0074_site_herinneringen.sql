-- Herinnering per mail op twee losse sites (lib/losseSites.ts, ADR 0009):
--   poortwachterwijzer.nl   "Mail me een week voor elke termijn"
--   arbodienstoverstappen.nl "Mail me een maand en een week voor de opzegdatum"
--
-- Rens, 14 december 2026 ("1.2.3"): React2u reist mee in wat de bezoeker
-- meeneemt. De mail komt op de dag dat de termijn speelt, met erin hoe React2u
-- bij die stap helpt.
--
-- Wat er staat, en niet meer dan dat:
-- - site: welke van de twee;
-- - email: waar de mail heen gaat;
-- - datum: de eerste ziektedag (poortwachterwijzer) of de einddatum van het
--   contract (arbodienstoverstappen). Geen naam, geen bedrijf, geen dossier:
--   een datum zonder persoon erbij;
-- - maanden: de opzegtermijn (alleen arbodienstoverstappen);
-- - token: de sleutel in de links in de mail (bevestigen, stoppen);
-- - bevestigd_at: pas na de klik in de eerste mail gaat er iets uit;
-- - verstuurd: welke herinneringen al weg zijn (sleutels uit
--   lib/siteHerinnering.ts), zodat niets twee keer gaat;
-- - eindigt_op: de dag van de laatste termijn. Daarna gaat de rij weg.
--
-- Rechten: niemand komt bij de tabel. Aanmelden doet de server met de
-- service-role-sleutel, na honeypot, limiet en controle van de invoer
-- (lib/siteHerinneringDb.ts): alleen zo is het token iets wat een buitenstaander
-- niet zelf kan kiezen, en is de bevestiging per mail echt een bevestiging.
-- Bekijken, bevestigen en stoppen lopen via de functies hieronder (security
-- definer) met het token als sleutel, zoals bij een offerte of onboarding. De
-- dagelijkse verzending (api/cron/herinneringen) draait met de
-- service-role-sleutel, zoals de andere dagelijkse taken.
--
-- Niets hiervan komt in het beheer, behalve een telling per site
-- (site_herinneringen_telling): geen adressen en geen datums.
--
-- VOLGORDE: na 0071. Zonder deze migratie meldt het formulier op de site dat
-- de herinnering nu niet kan, en geeft /herinnering/<token> "deze link werkt
-- niet meer".

create table public.site_herinneringen (
  id uuid primary key default gen_random_uuid(),
  site text not null check (site in ('poortwachterwijzer', 'arbodienstoverstappen')),
  email text not null check (char_length(email) between 5 and 200),
  datum date not null,
  maanden smallint check (maanden between 1 and 12),
  token text not null unique check (token ~ '^[a-f0-9]{48}$'),
  bevestigd_at timestamptz,
  verstuurd text[] not null default '{}',
  eindigt_op date not null,
  created_at timestamptz not null default now(),
  check ((site = 'arbodienstoverstappen') = (maanden is not null))
);

-- Dezelfde aanmelding twee keer is één rij.
create unique index site_herinneringen_uniek
  on public.site_herinneringen (site, lower(email), datum, coalesce(maanden, 0));
create index site_herinneringen_email on public.site_herinneringen (lower(email));

alter table public.site_herinneringen enable row level security;
revoke all on table public.site_herinneringen from public, anon, authenticated;

-- Wat de pagina /herinnering/<token> laat zien. Geen e-mailadres: wie de link
-- heeft, heeft de mailbox al.
create or replace function public.site_herinnering_bekijken(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  h public.site_herinneringen;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48}$' then return null; end if;
  select * into h from public.site_herinneringen where token = p_token;
  if not found then return null; end if;
  return jsonb_build_object(
    'site', h.site, 'datum', h.datum, 'maanden', h.maanden,
    'bevestigd', h.bevestigd_at is not null, 'verstuurd', to_jsonb(h.verstuurd)
  );
end
$$;

-- De klik in de eerste mail. Twee keer klikken verandert niets.
create or replace function public.site_herinnering_bevestigen(p_token text) returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48}$' then return null; end if;
  update public.site_herinneringen set bevestigd_at = coalesce(bevestigd_at, now()) where token = p_token;
  if not found then return null; end if;
  return public.site_herinnering_bekijken(p_token);
end
$$;

-- Stoppen haalt de rij weg: er blijft geen adres achter.
create or replace function public.site_herinnering_stoppen(p_token text) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48}$' then return false; end if;
  delete from public.site_herinneringen where token = p_token;
  return found;
end
$$;

-- Voor het overzicht Losse sites in het beheer: hoeveel herinneringen er per
-- site lopen en hoeveel er nog op de bevestiging wachten. Alleen aantallen.
create or replace function public.site_herinneringen_telling() returns table (site text, actief bigint, wacht bigint)
language sql stable security definer set search_path = public
as $$
  select h.site,
         count(*) filter (where h.bevestigd_at is not null),
         count(*) filter (where h.bevestigd_at is null)
  from public.site_herinneringen h
  where public.is_admin()
  group by h.site
$$;

revoke execute on function public.site_herinnering_bekijken(text) from public;
revoke execute on function public.site_herinnering_bevestigen(text) from public;
revoke execute on function public.site_herinnering_stoppen(text) from public;
revoke execute on function public.site_herinneringen_telling() from public, anon;
grant execute on function public.site_herinnering_bekijken(text) to anon, authenticated;
grant execute on function public.site_herinnering_bevestigen(text) to anon, authenticated;
grant execute on function public.site_herinnering_stoppen(text) to anon, authenticated;
grant execute on function public.site_herinneringen_telling() to authenticated;

-- Bewaartermijn: tot de laatste termijn voorbij is. Een aanmelding die na een
-- week niet bevestigd is, gaat weg: dan heeft iemand een adres ingevuld dat
-- niet van hem was, of zich bedacht.
select cron.schedule(
  'opruimen-site-herinneringen',
  '50 3 * * *',
  $$delete from public.site_herinneringen
    where eindigt_op < current_date
       or (bevestigd_at is null and created_at < now() - interval '7 days')$$
);
