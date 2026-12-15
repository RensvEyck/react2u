-- Sectieweergaven: een bezoeker had een gemeten deel van een pagina echt in
-- beeld (december 2026). Rens, over de interesse per lead: "https://react2u.nl/
-- werkgevers#starten — dit is de overstap pagina". Het blok "Zo start je"
-- staat midden op /werkgevers; een paginaweergave zegt niet of iemand het las.
--
-- De site (SectieTracker, lib/secties.ts) meldt een sectie pas als die twee
-- seconden lang voor de helft in beeld was (of de helft van het scherm vulde).
-- Hier staat dan het pad, het anker en dezelfde daghash als het bezoek (0004):
-- geen IP-adres, geen bedrijf, geen cookie. Alleen de secties uit de lijst in
-- lib/secties.ts worden gemeten (nu alleen `starten`).
--
-- Waarom een eigen tabel en niet page_views: een sectie is geen pagina. In
-- page_views zou hij elke telling van weergaven, pagina's en verblijfsduur
-- verschuiven. Lezen mag wie het bezoek mag zien (`bezoek`), net als page_views;
-- de interesse op het bord en de stamkaart haalt hem op met de daghashes.
-- Opruimen gelijk met de bezoekgegevens (12 maanden).

create table if not exists public.sectie_weergaven (
  id uuid primary key default gen_random_uuid(),
  -- Het pad van de pagina, zonder anker of query: /werkgevers.
  path text not null check (path ~ '^/[^#?]{0,200}$'),
  -- Het anker van de sectie: starten.
  sectie text not null check (sectie ~ '^[a-z0-9-]{1,40}$'),
  visitor_hash text not null check (length(visitor_hash) <= 64),
  created_at timestamptz not null default now()
);

create index if not exists sectie_weergaven_hash_idx on public.sectie_weergaven(visitor_hash);
create index if not exists sectie_weergaven_created_idx on public.sectie_weergaven(created_at desc);

alter table public.sectie_weergaven enable row level security;

drop policy if exists "iedereen meldt een sectie" on public.sectie_weergaven;
create policy "iedereen meldt een sectie" on public.sectie_weergaven
  for insert to anon, authenticated with check (true);
drop policy if exists "bezoek leest sectie_weergaven" on public.sectie_weergaven;
create policy "bezoek leest sectie_weergaven" on public.sectie_weergaven
  for select to authenticated using (public.has_perm('bezoek'));
drop policy if exists "bezoek verwijdert sectie_weergaven" on public.sectie_weergaven;
create policy "bezoek verwijdert sectie_weergaven" on public.sectie_weergaven
  for delete to authenticated using (public.has_perm('bezoek'));

-- Opruimen, gelijk met de bezoekgegevens.
select cron.schedule(
  'opruimen-sectie-weergaven',
  '55 3 * * *',
  $$delete from public.sectie_weergaven where created_at < now() - interval '365 days'$$
);

-- Controle (verwacht: als anon mag een melding erin, lezen niet):
--   set local role anon; select * from public.sectie_weergaven; -- geen rijen (geen leesrecht)
--   select count(*) from public.sectie_weergaven; -- als beheerder met `bezoek`
