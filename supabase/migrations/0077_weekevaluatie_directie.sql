-- Weekevaluatie voor de directie (Rens, 18 dec 2026: "welke vragen kunnen we
-- stellen in de weekevaluatie aan de algemeen en commercieel directeur", en op
-- het voorstel: "moet echt s tier").
--
-- De vragen zelf staan in code (VRAGEN in src/lib/weekevaluatie.ts, met per
-- vraag voor wie hij is) en de antwoorden blijven jsonb in weekevaluaties
-- (0044); welke set een ingevulde week had, staat in de antwoorden zelf
-- (`vragenset`). Wat hier bij komt is wie welke rol heeft:
--
-- - weekevaluatie_rollen: per collega hooguit één rol, en per rol hooguit één
--   collega: de algemeen directeur en de commercieel directeur. Wie er niet in
--   staat, krijgt de vragen van het team. Vastleggen doet wie het overzicht
--   mag zien (has_perm 'omzet'), op de directiepagina van het kwartaal-
--   overzicht. De collega leest alleen zijn eigen rij, zodat het formulier weet
--   welke vragen het stelt.
--
-- VOLGORDE: na 0044. 0074 hoort bij de open PR #150 (losse sites); dit raakt
-- die niet.
--
-- Registreren: via apply_migration (naam 0077_weekevaluatie_directie) vanzelf.

create table public.weekevaluatie_rollen (
  user_id uuid primary key references auth.users(id) on delete cascade,
  rol text not null unique check (rol in ('algemeen_directeur', 'commercieel_directeur')),
  door text check (length(door) <= 254),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger weekevaluatie_rollen_updated before update on public.weekevaluatie_rollen
  for each row execute function public.set_updated_at();

alter table public.weekevaluatie_rollen enable row level security;
revoke all on public.weekevaluatie_rollen from anon;

create policy "rol lezen" on public.weekevaluatie_rollen
  for select to authenticated using (user_id = auth.uid() or public.has_perm('omzet'));
create policy "rollen beheren" on public.weekevaluatie_rollen
  for all to authenticated using (public.has_perm('omzet')) with check (public.has_perm('omzet'));
