-- Klantenbord: werkgevers koppelen (Rens, 8 dec 2026: "zorg dat we op het
-- klantenbord werkgevers kunnen koppelen, sommige bedrijven zijn met meer bv's
-- aangesloten, hierdoor lijkt het aantal klanten veel meer als feitelijk
-- correct").
--
-- Een concern is één werkgever met meerdere bv's. Elke bv houdt zijn eigen
-- kaart (eigen contract, eigen stamkaart met KvK, eigen status), maar wijst
-- met `hoofd_id` naar de kaart van het hoofdbedrijf. Het bord, de klantenlijst
-- en de cijfers tellen daarna werkgevers: een concern telt één keer.
--
-- Eén laag diep, en dat bewaakt de database zelf:
-- - koppel je een kaart aan een bv die zelf al onder een hoofdbedrijf hangt,
--   dan komt hij onder dat hoofdbedrijf;
-- - koppel je een hoofdbedrijf aan een ander, dan verhuizen zijn bv's mee;
-- - een kaart kan niet onder zichzelf hangen.
-- Haal je het hoofdbedrijf van het bord, dan staan de bv's weer los
-- (on delete set null).
--
-- VOLGORDE: na 0065. Zonder deze migratie werkt het bord zoals voorheen; de
-- knop Koppelen meldt dan dat de migratie nog moet draaien.

alter table public.klanten
  add column hoofd_id uuid references public.klanten(id) on delete set null,
  add constraint klanten_hoofd_niet_zelf check (hoofd_id is null or hoofd_id <> id);

create index klanten_hoofd on public.klanten (hoofd_id) where hoofd_id is not null;

create or replace function public.klanten_hoofd_plat() returns trigger
language plpgsql
as $$
declare
  boven uuid;
begin
  if new.hoofd_id is null then return new; end if;
  -- Het gekozen bedrijf hangt zelf onder een hoofdbedrijf: dan daaronder.
  select k.hoofd_id into boven from public.klanten k where k.id = new.hoofd_id;
  if boven is not null then new.hoofd_id := boven; end if;
  if new.hoofd_id = new.id then
    raise exception 'Een bedrijf kan niet onder zichzelf hangen' using errcode = '23514';
  end if;
  -- Deze kaart was zelf hoofdbedrijf: zijn bv's verhuizen mee.
  update public.klanten set hoofd_id = new.hoofd_id where hoofd_id = new.id and id <> new.hoofd_id;
  return new;
end;
$$;

create trigger klanten_hoofd_plat before insert or update of hoofd_id on public.klanten
  for each row execute function public.klanten_hoofd_plat();

-- Een andere bv van hetzelfde concern tot hoofdbedrijf maken: in één keer, zodat
-- het concern nooit half omgehangen is. Met de rechten van wie het aanroept (RLS).
create or replace function public.klant_maak_hoofd(klant uuid) returns void
language plpgsql security invoker set search_path = public
as $$
declare
  oud uuid;
begin
  select hoofd_id into oud from public.klanten where id = klant;
  if oud is null then return; end if;
  update public.klanten set hoofd_id = null where id = klant;
  -- Het oude hoofdbedrijf komt eronder; de trigger verhuist zijn andere bv's mee.
  update public.klanten set hoofd_id = klant where id = oud;
end;
$$;

revoke all on function public.klant_maak_hoofd(uuid) from public, anon;
grant execute on function public.klant_maak_hoofd(uuid) to authenticated;
