-- Bezoek per klant: waar een klant op de site geweest is, en de route naar de
-- offerte (december 2026; Rens: "maak heatmap bij de klanten zodat we weten
-- waar ze geweest zijn en hun route naar een offerte").
--
-- De bezoekregistratie (0004) kent geen personen: een daghash per bezoeker,
-- die elke nacht wisselt, en geen IP-adres. Dat blijft zo. Wat deze migratie
-- toevoegt is één koppeling tussen een kaart op het klantenbord en zo'n
-- daghash, en die ontstaat alleen door iets wat de klant zélf doet met ons:
--
-- 1. een formulier versturen: het bericht in het Postvak IN krijgt de daghash
--    van de inzending (dezelfde als de conversie uit 0047 al had), zodat de
--    aanvraag aan het bezoek van die dag te koppelen is zodra er een kaart is
--    met hetzelfde e-mailadres;
-- 2. een persoonlijke link openen (offerte, brochure, contract, onboarding,
--    machtiging, evaluatie): de pagina legt de daghash van die dag bij de kaart
--    van het bedrijf achter het token (klant_bezoekers). Het token is het
--    bewijs dat de bezoeker de klant is; de kaart zelf is nooit aan te wijzen.
--
-- Met die hashes haalt de stamkaart (tabblad Bezoek) de paginaweergaven van
-- die dagen op: de heatmap, wanneer ze op de site zijn, en de route van het
-- eerste bezoek via de aanvraag naar de getekende offerte. Over dagen heen
-- volgen kan nog steeds niet; alleen de dagen waarop de klant zich kenbaar
-- maakte zijn te zien. Lezen mag wie het klantenbord mag zien (`bellijst`).
-- Opruimen loopt gelijk met de bezoekgegevens (12 maanden).

/* ---------- 1. berichten: de daghash van de inzending ---------- */

alter table public.contact_messages
  add column if not exists visitor_hash text check (visitor_hash is null or length(visitor_hash) <= 64);

comment on column public.contact_messages.visitor_hash is 'Dezelfde daghash als page_views.visitor_hash en conversions.visitor_hash (lib/analytics.ts): koppelt de aanvraag aan het bezoek van die dag. Geen IP.';

-- Zoals bij de andere kolommen van anon (0015, 0022, 0047): expliciet, voor als
-- het invoegrecht op de hele tabel ooit wordt ingetrokken.
grant insert (visitor_hash) on public.contact_messages to anon, authenticated;

-- Terugwerkend: een bericht van vóór deze migratie krijgt de hash van de
-- conversie die dezelfde server action op hetzelfde moment vastlegde (0047).
-- Twintig seconden speling, de dichtstbijzijnde wint; zonder conversie met
-- hash (vóór 0047, of zonder zout) blijft de kolom leeg.
update public.contact_messages m
set visitor_hash = x.visitor_hash
from (
  select distinct on (m2.id) m2.id, c.visitor_hash
  from public.contact_messages m2
  join public.conversions c
    on c.visitor_hash is not null
   and c.kind in ('contact', 'offerte', 'terugbel')
   and c.created_at between m2.created_at - interval '20 seconds' and m2.created_at + interval '20 seconds'
  where m2.visitor_hash is null
  order by m2.id, abs(extract(epoch from (c.created_at - m2.created_at)))
) x
where m.id = x.id;

/* ---------- 2. page_views: zoeken op hash ---------- */

-- De stamkaart vraagt de weergaven van een handvol hashes op; tot nu toe was
-- er alleen een index op tijd en op bedrijf.
create index if not exists page_views_visitor_hash_idx on public.page_views (visitor_hash, created_at);

/* ---------- 3. klant_bezoekers: welke daghash hoort bij welke kaart ---------- */

create table if not exists public.klant_bezoekers (
  klant_id uuid not null references public.klanten(id) on delete cascade,
  visitor_hash text not null check (length(visitor_hash) between 8 and 64),
  -- Via welke persoonlijke link de koppeling ontstond.
  bron text not null check (bron in ('offerte', 'brochure', 'contract', 'onboarding', 'machtiging', 'evaluatie')),
  bron_id uuid,
  eerste_at timestamptz not null default now(),
  laatste_at timestamptz not null default now(),
  aantal integer not null default 1,
  primary key (klant_id, visitor_hash, bron)
);

create index if not exists klant_bezoekers_klant on public.klant_bezoekers (klant_id, laatste_at desc);

alter table public.klant_bezoekers enable row level security;
revoke all on public.klant_bezoekers from anon;

-- Wie het bord mag zien, ziet ook dit; schrijven kan alleen via de functie
-- hieronder (security definer), zodat niemand met de publieke sleutel een
-- willekeurige hash aan een willekeurige klant kan hangen.
drop policy if exists "bellijst leest klant_bezoekers" on public.klant_bezoekers;
create policy "bellijst leest klant_bezoekers" on public.klant_bezoekers
  for select to authenticated using (public.has_perm('bellijst'));
drop policy if exists "bellijst verwijdert klant_bezoekers" on public.klant_bezoekers;
create policy "bellijst verwijdert klant_bezoekers" on public.klant_bezoekers
  for delete to authenticated using (public.has_perm('bellijst'));

-- Door de klantpagina (/offerte/<token> en de andere persoonlijke links)
-- aangeroepen met de publieke sleutel, bij elke weergave die niet van een
-- collega is. Het token bewijst wie de bezoeker is: de functie zoekt het
-- bedrijf achter het token en de kaart met dezelfde bedrijfssleutel. Zonder
-- kaart gebeurt er niets (geen kaart aanmaken: dat doen de modules zelf).
-- Een tweede keer dezelfde dag telt op in `aantal`.
create or replace function public.klant_bezoeker_koppelen(p_soort text, p_token text, p_hash text) returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  b text;
  d uuid;
  k uuid;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48,}$' then return false; end if;
  if p_hash is null or p_hash !~ '^[a-f0-9]{8,64}$' then return false; end if;
  case p_soort
    when 'offerte' then select o.bedrijf, o.id into b, d from public.offertes o where o.token = p_token and o.status <> 'concept';
    when 'brochure' then select x.bedrijf, x.id into b, d from public.brochures x where x.token = p_token;
    when 'contract' then select x.bedrijf, x.id into b, d from public.contracten x where x.token = p_token;
    when 'onboarding' then select x.bedrijf, x.id into b, d from public.onboardings x where x.token = p_token;
    when 'machtiging' then
      select o.bedrijf, m.id into b, d
      from public.onboarding_machtigingen m join public.onboardings o on o.id = m.onboarding_id
      where m.token = p_token;
    when 'evaluatie' then select x.bedrijf, x.id into b, d from public.evaluaties x where x.token = p_token;
    else return false;
  end case;
  if b is null then return false; end if;
  select id into k from public.klanten where sleutel = public.bedrijf_sleutel(b);
  if k is null then return false; end if;
  insert into public.klant_bezoekers (klant_id, visitor_hash, bron, bron_id)
  values (k, p_hash, p_soort, d)
  on conflict (klant_id, visitor_hash, bron) do update
    set laatste_at = now(), aantal = public.klant_bezoekers.aantal + 1;
  return true;
end;
$$;

revoke all on function public.klant_bezoeker_koppelen(text, text, text) from public;
grant execute on function public.klant_bezoeker_koppelen(text, text, text) to anon, authenticated;

/* ---------- 4. de aanvragen van een klant, voor wie het bord mag zien ---------- */

-- Het Postvak IN vraagt het recht `postvak`; het klantenbord `bellijst`. De
-- stamkaart heeft van een bericht alleen nodig wanneer het kwam, waarover,
-- en de daghash (en de herkomst, bron en landingspagina uit 0047), plus het
-- adres waarop het gevonden is, om het bij de juiste kaart te leggen. Geen
-- naam, geen tekst, geen telefoon: die staan al op de kaart. Gezocht op het
-- e-mailadres van de kaart en van de offertes, contracten en onboardings van
-- hetzelfde bedrijf; wie geen `bellijst` heeft krijgt niets.
create or replace function public.klant_berichten(p_emails text[])
returns table (id uuid, email text, subject text, created_at timestamptz, visitor_hash text, herkomst text, bron text, landingspagina text)
language sql stable security definer set search_path = public
as $$
  select m.id, lower(m.email), m.subject, m.created_at, m.visitor_hash, m.herkomst, m.bron, m.landingspagina
  from public.contact_messages m
  where public.has_perm('bellijst')
    and cardinality(coalesce(p_emails, '{}'::text[])) between 1 and 500
    and lower(m.email) in (select lower(e) from unnest(p_emails) as e)
  order by m.created_at desc
  limit 1000
$$;

revoke all on function public.klant_berichten(text[]) from public, anon;
grant execute on function public.klant_berichten(text[]) to authenticated;

/* ---------- 5. opruimen, gelijk met de bezoekgegevens ---------- */

-- Een koppeling zonder paginaweergaven (die gaan na 12 maanden weg) zegt niets
-- meer; dezelfde termijn.
select cron.schedule(
  'opruimen-klant-bezoekers',
  '35 3 * * *',
  $$delete from public.klant_bezoekers where laatste_at < now() - interval '365 days'$$
);

-- Controle (verwacht: als anon geeft de select een fout, de functie met een
-- verzonnen token false, en klant_berichten zonder recht geen rijen):
--   set local role anon; select * from public.klant_bezoekers; -- permission denied
--   select public.klant_bezoeker_koppelen('offerte', repeat('0', 64), repeat('a', 32)); -- false
--   select count(*) from public.klant_berichten(array['iemand@voorbeeld.nl']); -- 0
