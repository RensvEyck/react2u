-- Notuleren door het team zelf (Rens, 4 dec 2026: "Wij kunnen via de React2u
-- admin nog niet notuleren in het CM overleg. We kunnen wel agendapunten
-- inbrengen, maar niet tijdens het overleg aantekeningen maken; deze moeten per
-- overleg opgeslagen worden.")
--
-- Tot nu toe koos alleen het beheer (recht omzet) de notulist, en zonder
-- notulist kon niemand van het team iets schrijven (cm_is_notulist in 0054).
-- Na elk afgerond overleg stond de notulist weer leeg; zo zat het team op
-- 2 december 2026 in het overleg zonder iemand die kon notuleren.
--
-- - cm_notulist_kiezen(): wie het recht overleg heeft, maakt zichzelf notulist
--   van het lopende overleg (of neemt het over van een collega); het beheer
--   kiest iedereen. De notulist komt meteen bij de aanwezigen, want die moet
--   erbij zijn (leesBezetting). Daarna gelden de policies van 0054 en 0056:
--   de notulist schrijft de check-in, de dossiers, de notulen per punt en de
--   actiepunten.
-- - cm_aantekeningen_zetten(): de overige aantekeningen van het overleg
--   (cm_overleggen.notulen, uit 0053; stond wel in het archief, maar had geen
--   invulveld). Voor wat niet bij een agendapunt hoort. De notulist van een
--   lopend overleg, of het beheer (ook achteraf, bij Notulen aanvullen).
--
-- Niets medisch blijft gelden: geen namen van werknemers, geen diagnoses.

-- De parameter heet gekozen_naam en niet naam: in de query hieronder zou naam botsen met medewerkers.naam.
create or replace function public.cm_notulist_kiezen(overleg uuid, wie uuid, gekozen_naam text default null) returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  o public.cm_overleggen%rowtype;
  volgnummer integer;
  weergave text;
begin
  if not (public.has_perm('overleg') or public.has_perm('omzet')) then return false; end if;
  select * into o from public.cm_overleggen where id = overleg;
  if not found or o.afgerond_at is not null then return false; end if;
  -- Zonder het recht omzet: alleen jezelf kiezen, of jezelf weer terugtrekken.
  if not public.has_perm('omzet') and not (wie = auth.uid() or (wie is null and o.notulist = auth.uid())) then return false; end if;
  if wie is not null then
    -- Alleen een collega die zelf bij het overleg hoort (zoals cm_collegas()).
    select coalesce(nullif(btrim(gekozen_naam), ''), m.naam, a.email) into weergave
    from public.admins a
    join public.roles r on r.id = a.role_id
    left join public.medewerkers m on m.user_id = a.user_id
    where a.user_id = wie and 'overleg' = any(r.permissions);
    if weergave is null then return false; end if;
    if length(weergave) > 120 then weergave := left(weergave, 120); end if;
  end if;
  update public.cm_overleggen set notulist = wie, notulist_naam = weergave where id = overleg;
  if wie is not null and not exists (select 1 from public.cm_aanwezigen x where x.overleg_id = overleg and x.user_id = wie) then
    select coalesce(max(sort), 0) + 1 into volgnummer from public.cm_aanwezigen x where x.overleg_id = overleg;
    insert into public.cm_aanwezigen (overleg_id, user_id, naam, sort) values (overleg, wie, weergave, volgnummer);
  end if;
  return true;
end
$$;

revoke all on function public.cm_notulist_kiezen(uuid, uuid, text) from public, anon;
grant execute on function public.cm_notulist_kiezen(uuid, uuid, text) to authenticated;

create or replace function public.cm_aantekeningen_zetten(overleg uuid, tekst text) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if length(coalesce(tekst, '')) > 8000 then return false; end if;
  if not (public.has_perm('omzet') or (public.has_perm('overleg') and public.cm_is_notulist(overleg))) then return false; end if;
  update public.cm_overleggen set notulen = nullif(btrim(tekst), '') where id = overleg;
  return found;
end
$$;

revoke all on function public.cm_aantekeningen_zetten(uuid, text) from public, anon;
grant execute on function public.cm_aantekeningen_zetten(uuid, text) to authenticated;
