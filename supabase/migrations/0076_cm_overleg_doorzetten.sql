-- CM-overleg na het eerste echte overleg (16 december 2026). Wat het team terugmeldde:
--
-- 1. "De onderwerpen die door ons als CM worden ingebracht voor het overleg blijven staan,
--    dus onderwerpen die 2 weken geleden besproken zijn komen nu in het overleg van vandaag
--    weer terug." Het overleg van 2 december was nooit afgerond (alleen het beheer kon dat),
--    en bij afronden schoof alles wat niet afgevinkt of genotuleerd was vanzelf door.
-- 2. Check in: de notulist zag alleen de eigen naam (zie de schermen; geen migratie nodig).
-- 3. Dossiers hoeft niet per persoon, "kan gewoon algemeen" (de schermen; de kolom
--    cm_aanwezigen.dossiers uit 0056 blijft voor wat er al stond).
-- 4. "Is het optie om een mogelijkheid te creëren dat we ingebrachte onderwerpen die we over
--    2 weken nog een keer willen bespreken doorzetten naar het volgende overleg?"
--
-- Daarom:
-- - cm_agendapunten.doorzetten: een ingebracht punt gaat alleen mee naar het volgende overleg
--   als het team het doorzet (de notulist, of wie het punt inbracht: de policies van 0053 en
--   0054). Al het andere blijft bij het overleg waar het besproken is, ook in het archief.
-- - cm_overleg_afronden(): het overleg afronden kan nu ook de notulist, aan het eind van het
--   overleg. Archief in, het volgende overleg op de datum uit het ritme met de vaste punten en
--   dezelfde collega's, en de doorgezette punten en de punten voor het volgende overleg als
--   kopie op de nieuwe agenda ("uit vorig overleg"). In één transactie.
-- - cm_overleg_gemaild(): onthouden dat de notulen gemaild zijn, ook als de notulist afrondt.
--
-- Niets medisch blijft gelden: geen namen van werknemers, geen diagnoses.

alter table public.cm_agendapunten add column doorzetten boolean not null default false;

create or replace function public.cm_overleg_afronden(overleg uuid, volgende timestamptz default null, volgende_einde timestamptz default null)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  o public.cm_overleggen%rowtype;
  r public.cm_ritme%rowtype;
  nieuw uuid;
begin
  -- Het beheer, of de notulist van dit lopende overleg.
  if not (public.has_perm('omzet') or (public.has_perm('overleg') and public.cm_is_notulist(overleg))) then return false; end if;
  select * into o from public.cm_overleggen where id = overleg for update;
  if not found or o.afgerond_at is not null then return false; end if;
  if volgende is not null and (volgende <= o.datum or volgende > o.datum + interval '120 days'
      or (volgende_einde is not null and volgende_einde <= volgende)) then
    raise exception 'cm_overleg_afronden: het volgende overleg moet na dit overleg liggen' using errcode = '22023';
  end if;

  update public.cm_overleggen set afgerond_at = now() where id = overleg;

  -- Er staat al een ander overleg open (zelf gepland): dan geen tweede.
  if volgende is null or exists (select 1 from public.cm_overleggen x where x.afgerond_at is null and x.id <> overleg) then
    return true;
  end if;

  select * into r from public.cm_ritme where id = 1;
  insert into public.cm_overleggen (datum, einde, locatie) values (volgende, volgende_einde, r.locatie) returning id into nieuw;

  -- De vaste punten van het ritme, zonder inbrenger.
  insert into public.cm_agendapunten (overleg_id, titel, vast, sort, door, door_email)
  select nieuw, v.titel, true, v.nr, null, null
  from unnest(coalesce(r.vaste_punten, '{}'::text[])) with ordinality as v(titel, nr);

  -- Dezelfde collega's staan klaar (alleen wie nog het recht overleg heeft), zonder check-in.
  insert into public.cm_aanwezigen (overleg_id, user_id, naam, sort)
  select nieuw, a.user_id, a.naam, row_number() over (order by a.sort, a.created_at)
  from public.cm_aanwezigen a
  join public.admins ad on ad.user_id = a.user_id
  join public.roles ro on ro.id = ad.role_id
  where a.overleg_id = overleg and a.user_id is not null and 'overleg' = any(ro.permissions);

  -- Doorgezette punten en punten voor het volgende overleg: als kopie, met de inbrenger.
  -- Het origineel blijft bij de notulen van dit overleg.
  insert into public.cm_agendapunten (overleg_id, titel, toelichting, door, door_email, doorgeschoven, sort)
  select nieuw, p.titel, p.toelichting, p.door, p.door_email, true,
         100 + row_number() over (order by p.voor_volgend, p.sort, p.created_at)
  from public.cm_agendapunten p
  where p.overleg_id = overleg and not p.vast and (p.doorzetten or p.voor_volgend);

  return true;
end
$$;

revoke all on function public.cm_overleg_afronden(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.cm_overleg_afronden(uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.cm_overleg_gemaild(overleg uuid) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if not (public.has_perm('omzet') or (public.has_perm('overleg')
      and exists (select 1 from public.cm_overleggen x where x.id = overleg and x.notulist = auth.uid()))) then
    return false;
  end if;
  update public.cm_overleggen set gemaild_at = now() where id = overleg and afgerond_at is not null;
  return found;
end
$$;

revoke all on function public.cm_overleg_gemaild(uuid) from public, anon;
grant execute on function public.cm_overleg_gemaild(uuid) to authenticated;
