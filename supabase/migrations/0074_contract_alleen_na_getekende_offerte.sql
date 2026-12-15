-- 0074: een basiscontract alleen na een getekende offerte van de klant. Alleen
-- de super admin mag daarvan afwijken.
--
-- Tot nu toe kon sales een basiscontract (0031) maken zonder offerte, of
-- koppelen aan een offerte die alleen verstuurd was. Vanaf nu:
--
-- - Een nieuw basiscontract hoort bij een offerte met status 'getekend'.
-- - Wie bij een bestaand basiscontract de offerte wijzigt, kan alleen een
--   getekende offerte kiezen (of niets wijzigen). Bestaande contracten zonder
--   getekende offerte blijven gewoon bewerkbaar zolang de offerte niet wijzigt.
-- - De super admin (rol 'superadmin', 0006) mag een basiscontract maken of
--   houden zonder getekende offerte. De app vraagt daar een bewuste keuze voor
--   en zet het in de tijdlijn van het contract.
-- - Een resellerovereenkomst (0033) is een afspraak met een partner, niet met
--   een klant, en heeft geen offerte: daar geldt dit niet.
--
-- De app controleert hetzelfde (src/app/admin/contractActions.ts); deze
-- trigger zorgt dat het ook geldt voor wie rechtstreeks met de API praat.
--
-- Alleen via de API (authenticated/anon): de functies van de server en de
-- "on delete set null" van de offerte vallen er niet onder. Een getekende
-- offerte kan niet worden verwijderd (offerte_bewaken, 0024).
--
-- VOLGORDE: na 0031, 0033 en 0006. Registreren: via apply_migration (naam
-- 0074_contract_alleen_na_getekende_offerte) vanzelf.

create or replace function public.is_superadmin() returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists(
       select 1
       from public.admins a
       join public.roles r on r.id = a.role_id
       where a.user_id = auth.uid()
         and r.key = 'superadmin'
     )
$$;

revoke execute on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

create or replace function public.contract_offerte_bewaken() returns trigger
language plpgsql set search_path = public
as $$
declare
  via_api boolean := current_user in ('authenticated', 'anon');
  offerte_status text;
begin
  if not via_api or coalesce(new.soort, 'basiscontract') <> 'basiscontract' then
    return new;
  end if;
  -- Bij wijzigen alleen als de offerte (of de soort) verandert.
  if tg_op = 'UPDATE' and new.offerte_id is not distinct from old.offerte_id and new.soort is not distinct from old.soort then
    return new;
  end if;
  if public.is_superadmin() then
    return new;
  end if;

  if new.offerte_id is null then
    raise exception 'Een basiscontract hoort bij een getekende offerte van de klant'
      using errcode = 'P0001', hint = 'contract-zonder-getekende-offerte';
  end if;
  -- security invoker: wie contracten mag maken (bellijst) mag ook offertes lezen.
  select status into offerte_status from public.offertes where id = new.offerte_id;
  if offerte_status is distinct from 'getekend' then
    raise exception 'Een basiscontract hoort bij een getekende offerte van de klant'
      using errcode = 'P0001', hint = 'contract-zonder-getekende-offerte';
  end if;
  return new;
end
$$;

drop trigger if exists contract_offerte_bewaken on public.contracten;
create trigger contract_offerte_bewaken
  before insert or update of offerte_id, soort on public.contracten
  for each row execute function public.contract_offerte_bewaken();

-- Controle (verwacht: eerste insert faalt met contract-zonder-getekende-offerte):
--   begin;
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"<user-id van een beheerder>","role":"authenticated","aal":"aal2"}';
--   insert into public.contracten (bedrijf, ingangsdatum, einddatum, tekst)
--   values ('Test', current_date, current_date + 365, repeat('x', 100));
--   rollback;
