-- Koude acquisitie: de bellijst mag Sellbird wél mailen.
--
-- Rens, 14 dec 2026: "Bellijst mag wel gemaild worden, enkel deze niet:
-- klantenbord, offertes, contracten, onboardings, partners, brochures."
-- Wie alleen op de bellijst (`leads`) staat, is dus geen beschermde relatie
-- meer: bellen en mailen zijn allebei koude acquisitie. Evaluaties en losse
-- opdrachten blijven beschermd, dat zijn klanten. Komt iemand van de bellijst
-- op het klantenbord of krijgt hij een offerte, dan is hij alsnog beschermd.
--
-- Dezelfde functie als in 0069, zonder de regel voor de bellijst. Rechten
-- blijven staan (create or replace houdt de grants). Wat al op de blokkadelijst
-- van Sellbird staat, haalt deze migratie niet weg: dat doet
-- `sellbird suppressions remove` op de machine waar Sellbird draait
-- (zie docs/sellbird.md).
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
