-- Koude acquisitie: klanten, leads en alles wat op het klantenbord staat nooit benaderen.
--
-- Rens, 13 dec 2026: "Zorg dat klanten, leads en alle andere opties van het
-- klantenbord nooit benaderd worden." Beschermd is iedereen die React2u al
-- kent, ongeacht status (ook Inactief, ook een offerte in concept):
--   klantenbord (klanten, alle statussen), bellijst (leads), offertes,
--   brochures, contracten, onboardings, evaluaties, losse opdrachten,
--   partners en hun klanten.
-- Herkend op e-mailadres, op domein (van e-mail of website, behalve gratis
-- maildiensten) en op bedrijfsnaam (bedrijf_sleutel uit 0040).
--
-- De admin gebruikt de lijst om:
--   - niets beschermds naar Sellbird te exporteren of in een lijst te zetten;
--   - een Sellbird-event over een beschermd contact niet als lead op te nemen,
--     maar het team te waarschuwen (acquisitie_beschermd_gezien);
--   - Sellbird zelf de lijst te geven (api/sellbird/nooit-benaderen, voor
--     `sellbird suppressions add`). Dat laatste is wat echt voorkomt dat er
--     een mail uitgaat: Sellbird verstuurt, niet de admin.

-- Domein van een e-mailadres of website, kleine letters, zonder www. Null voor
-- gratis maildiensten (daar is alleen het adres zelf beschermd) en onzin.
create or replace function public.acquisitie_domein(p text) returns text
language sql immutable
as $$
  select case
    when d is null or d !~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$' then null
    when d = any (array[
      'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.nl', 'outlook.com', 'outlook.nl', 'live.com', 'live.nl',
      'msn.com', 'yahoo.com', 'yahoo.nl', 'icloud.com', 'me.com', 'ziggo.nl', 'kpnmail.nl', 'kpnplanet.nl', 'planet.nl',
      'home.nl', 'hetnet.nl', 'casema.nl', 'chello.nl', 'xs4all.nl', 'telfort.nl', 'tele2.nl', 'online.nl', 'quicknet.nl',
      'upcmail.nl', 'zeelandnet.nl', 'gmx.com', 'gmx.net', 'proton.me', 'protonmail.com', 'aol.com', 'mail.com'
    ]) then null
    else d
  end
  from (
    select nullif(lower(regexp_replace(regexp_replace(regexp_replace(btrim(coalesce(p, '')),
      '^.*@', ''), '^[a-z]+://', '', 'i'), '^www\.|[/:?#\s>].*$', '', 'gi')), '') as d
  ) x
$$;

-- Alles wat beschermd is: één rij per herkenningspunt. Voor collega's met het
-- salesrecht en voor de service role (webhook en de lijst voor Sellbird).
create or replace function public.acquisitie_beschermd()
returns table (bron text, sleutel text, email text, domein text)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (coalesce(auth.role(), '') = 'service_role' or public.has_perm('bellijst')) then
    raise exception 'Geen recht' using errcode = '42501';
  end if;
  return query
  with r(bron, bedrijf, mail, web) as (
    select 'klantenbord', k.bedrijf, k.email, k.website from public.klanten k
    union all select 'klantenbord', null, k.algemeen_email, null from public.klanten k where k.algemeen_email is not null
    union all select 'klantenbord', null, k.factuur_email, null from public.klanten k where k.factuur_email is not null
    union all select 'bellijst', l.company, l.email, null from public.leads l
    union all select 'offerte', o.bedrijf, o.email, null from public.offertes o
    union all select 'offerte', null, o.getekend_email, null from public.offertes o where o.getekend_email is not null
    union all select 'brochure', b.bedrijf, b.email, null from public.brochures b
    union all select 'contract', c.bedrijf, c.email, null from public.contracten c
    union all select 'contract', null, c.getekend_email, null from public.contracten c where c.getekend_email is not null
    union all select 'onboarding', o.bedrijf, o.email, null from public.onboardings o
    union all select 'evaluatie', e.bedrijf, e.email, null from public.evaluaties e
    union all select 'opdracht', d.bedrijf, d.email, null from public.losse_opdrachten d
    union all select 'partner', p.naam, p.email, null from public.partners p
    union all select 'partner', pk.bedrijf, null, null from public.partner_klanten pk
  )
  select distinct x.bron, x.sleutel, x.email, x.domein
  from (
    select r.bron::text,
           public.bedrijf_sleutel(r.bedrijf) as sleutel,
           nullif(lower(btrim(r.mail)), '') as email,
           public.acquisitie_domein(r.mail) as domein
    from r
    union all
    select r.bron::text, null, null, public.acquisitie_domein(r.web)
    from r where r.web is not null
  ) x
  where x.sleutel is not null or x.email is not null or x.domein is not null;
end;
$$;

revoke all on function public.acquisitie_beschermd() from public, anon;
grant execute on function public.acquisitie_beschermd() to authenticated, service_role;

-- Wanneer Sellbird toch iets stuurt over een beschermd contact: één regel per
-- adres, zodat het team één waarschuwing krijgt en het op Lijsten ziet.
create table public.acquisitie_beschermd_gezien (
  email text primary key check (length(email) <= 254),
  naam text check (length(naam) <= 200),
  bedrijf text check (length(bedrijf) <= 200),
  bron text not null check (length(bron) <= 40),
  event_type text check (length(event_type) <= 60),
  eerste_at timestamptz not null default now(),
  laatste_at timestamptz not null default now(),
  aantal integer not null default 1
);

alter table public.acquisitie_beschermd_gezien enable row level security;

create policy "acquisitie_beschermd_gezien lezen" on public.acquisitie_beschermd_gezien
  for select to authenticated using (public.has_perm('bellijst'));
create policy "acquisitie_beschermd_gezien weghalen" on public.acquisitie_beschermd_gezien
  for delete to authenticated using (public.has_perm('bellijst'));
-- Schrijven doet alleen de webhook (service role, na de handtekening).
