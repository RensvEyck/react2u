-- ---------------------------------------------------------------------------
-- Aangepaste contracttekst aankondigen (2 december 2026).
--
-- Artikel 8.4 van het basiscontract (versie december 2026) laat React2u de
-- tekst aanpassen aan gewijzigde wet- en regelgeving en aan de eisen van de
-- certificatieregeling arbodiensten, en hem verduidelijken. React2u mailt de
-- klant de aangepaste tekst met een toelichting en de datum waarop hij ingaat
-- (ten minste 30 dagen later, tenzij de wet eerder eist); vanaf die datum
-- maakt de tekst zonder nadere ondertekening deel uit van de overeenkomst.
--
-- Dit is de administratie daarvan, per getekend contract:
-- - contract_versies: welke tekst is aangekondigd, aan wie, wanneer en vanaf
--   wanneer hij geldt. De getekende versie (getekend_inhoud, de hash) blijft
--   onaangeroerd: wat getekend is, is getekend. De tekst die nu geldt is de
--   laatste aangekondigde versie waarvan de ingangsdatum voorbij is, anders de
--   getekende tekst (lib/contractVersies.ts rekent dat uit; geen cron nodig).
-- - De trigger contract_versie_bewaken: alleen bij een getekend basiscontract
--   waarvan de getekende tekst het wijzigingsbeding bevat (de novembertekst
--   heeft het niet: daar geldt een nieuwe tekst pas na instemming). Een
--   aankondiging kan niet worden gewijzigd of verwijderd, alleen ingetrokken,
--   en alleen zolang de ingangsdatum nog niet is bereikt.
-- - De termijn van 30 dagen zit in een check; `wettelijk` is de uitzondering
--   uit 8.4 (de wet schrijft een eerdere datum voor).
-- - contract_gebeurtenissen kent de soort 'versie' (aangekondigd, ingetrokken).
-- - contract_versies_bekijken(token): wat de klant ziet op zijn contractpagina
--   en in de pdf van de aangepaste tekst.
--
-- Nummer 0063 is in gebruik op de branch bedrijfsartsencollectief.
-- ---------------------------------------------------------------------------

create table public.contract_versies (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracten(id) on delete cascade,
  tekst text not null check (length(tekst) between 100 and 60000),
  tekst_versie text not null check (length(btrim(tekst_versie)) between 1 and 40),
  -- sha-256 van de tekst, zoals getekend_hash: zo is later te controleren wat er precies is gemaild.
  hash text not null check (hash ~ '^[a-f0-9]{64}$'),
  vanaf date not null,
  toelichting text check (length(toelichting) <= 5000),
  -- Artikel 8.4: eerder dan 30 dagen alleen als de wet- of regelgeving dat voorschrijft.
  wettelijk boolean not null default false,
  aangekondigd_at timestamptz not null default now(),
  -- E-mailadres van de collega die aankondigde.
  aangekondigd_door text check (length(aangekondigd_door) <= 254),
  -- Naar welk adres de mail ging (het bevestigde adres van wie tekende).
  aan text check (aan is null or (length(aan) <= 254 and aan ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  ingetrokken_at timestamptz,
  ingetrokken_door text check (length(ingetrokken_door) <= 254),
  constraint contract_versies_termijn check (wettelijk or vanaf >= (aangekondigd_at at time zone 'Europe/Amsterdam')::date + 30)
);
create index contract_versies_contract on public.contract_versies (contract_id, vanaf);
-- Per contract één lopende aankondiging per versie van de tekst.
create unique index contract_versies_een_per_versie on public.contract_versies (contract_id, tekst_versie) where ingetrokken_at is null;

alter table public.contract_versies enable row level security;
revoke all on public.contract_versies from anon;
revoke delete, truncate, references, trigger on public.contract_versies from authenticated;
create policy "bellijst leest aangekondigde teksten" on public.contract_versies
  for select to authenticated using (public.has_perm('bellijst'));
create policy "bellijst kondigt teksten aan" on public.contract_versies
  for insert to authenticated with check (public.has_perm('bellijst'));
create policy "bellijst trekt aankondigingen in" on public.contract_versies
  for update to authenticated using (public.has_perm('bellijst')) with check (public.has_perm('bellijst'));

-- ---------------------------------------------------------------------------
-- Bewaken: alleen bij een getekend basiscontract met het beding; daarna vast,
-- behalve intrekken vóór de ingangsdatum.
-- ---------------------------------------------------------------------------
create or replace function public.contract_versie_bewaken() returns trigger
language plpgsql set search_path = public
as $$
declare
  c public.contracten;
  via_api boolean := current_user in ('authenticated', 'anon');
  vrij constant text[] := array['ingetrokken_at', 'ingetrokken_door'];
begin
  if tg_op = 'DELETE' then
    raise exception 'Een aangekondigde tekst kan niet worden verwijderd; trek hem in' using errcode = 'P0001', hint = 'versie-vast';
  end if;

  if tg_op = 'INSERT' then
    select * into c from public.contracten where id = new.contract_id;
    if not found or c.status <> 'getekend' then
      raise exception 'Een aangepaste tekst hoort bij een getekend contract' using errcode = 'P0001', hint = 'versie-niet-getekend';
    end if;
    if c.soort <> 'basiscontract' then
      raise exception 'Alleen het basiscontract kent een wijzigingsbeding' using errcode = 'P0001', hint = 'versie-soort';
    end if;
    -- De kern van 8.4; zonder dat beding (de novembertekst) geldt een nieuwe tekst pas na instemming.
    if coalesce(c.getekend_inhoud->>'tekst', c.tekst) not like '%zonder nadere ondertekening deel uit van deze overeenkomst%' then
      raise exception 'Dit contract heeft geen wijzigingsbeding' using errcode = 'P0001', hint = 'versie-geen-beding';
    end if;
    if via_api then
      new.aangekondigd_at := now();
      new.ingetrokken_at := null;
      new.ingetrokken_door := null;
    end if;
    return new;
  end if;

  -- UPDATE: alleen intrekken, één keer, en alleen zolang de tekst nog niet geldt.
  if (to_jsonb(new) - vrij) is distinct from (to_jsonb(old) - vrij) then
    raise exception 'Een aangekondigde tekst kan niet meer worden gewijzigd' using errcode = 'P0001', hint = 'versie-vast';
  end if;
  if old.ingetrokken_at is not null then
    raise exception 'Deze aankondiging is al ingetrokken' using errcode = 'P0001', hint = 'versie-ingetrokken';
  end if;
  if new.ingetrokken_at is null then
    return new;
  end if;
  if old.vanaf <= (now() at time zone 'Europe/Amsterdam')::date then
    raise exception 'Deze tekst geldt al en kan niet meer worden ingetrokken' using errcode = 'P0001', hint = 'versie-geldt';
  end if;
  if via_api then
    new.ingetrokken_at := now();
  end if;
  return new;
end
$$;

create trigger contract_versie_bewaken
  before insert or update or delete on public.contract_versies
  for each row execute function public.contract_versie_bewaken();

-- De tijdlijn kent een soort erbij: 'versie' (aangekondigd, of ingetrokken met details.ingetrokken).
alter table public.contract_gebeurtenissen drop constraint contract_gebeurtenissen_soort_check;
alter table public.contract_gebeurtenissen add constraint contract_gebeurtenissen_soort_check check (soort in (
  'aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'bekeken', 'code', 'getekend', 'ingetrokken', 'heropend', 'checklist', 'versie'
));
drop policy "bellijst schrijft contracttijdlijn" on public.contract_gebeurtenissen;
create policy "bellijst schrijft contracttijdlijn" on public.contract_gebeurtenissen
  for insert to authenticated with check (public.has_perm('bellijst') and soort in ('aangemaakt', 'gewijzigd', 'verstuurd', 'herinnering', 'ingetrokken', 'heropend', 'versie'));

-- ---------------------------------------------------------------------------
-- De publieke kant: wat de klant van de aangekondigde teksten ziet, met het
-- token als sleutel. Een lege lijst als er niets is aangekondigd; null voor een
-- onbekend token of een contract dat niet getekend is.
-- ---------------------------------------------------------------------------
create or replace function public.contract_versies_bekijken(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c public.contracten;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48,}$' then return null; end if;
  select * into c from public.contracten where token = p_token;
  if not found or c.status <> 'getekend' then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', v.id, 'tekst', v.tekst, 'tekst_versie', v.tekst_versie, 'hash', v.hash,
      'vanaf', v.vanaf, 'toelichting', v.toelichting, 'aangekondigd_at', v.aangekondigd_at
    ) order by v.vanaf, v.aangekondigd_at)
    from public.contract_versies v
    where v.contract_id = c.id and v.ingetrokken_at is null
  ), '[]'::jsonb);
end
$$;

revoke execute on function public.contract_versie_bewaken() from public, anon, authenticated;
revoke execute on function public.contract_versies_bekijken(text) from public;
grant execute on function public.contract_versies_bekijken(text) to anon, authenticated;
