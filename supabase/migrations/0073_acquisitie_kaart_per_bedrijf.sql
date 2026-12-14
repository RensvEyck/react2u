-- 0073: één kaart per bedrijf in koude acquisitie (Rens, 14 dec 2026, op de
-- vraag of kaarten van hetzelfde bedrijf samen mochten: "Ja, samenvoegen").
--
-- Tot nu toe was een lead één persoon (0068): een bedrijf met drie contacten
-- stond drie keer op het bord. Vanaf nu is de lead het bedrijf: één kaart met
-- alle contactpersonen erop, en één tijdlijn waarin elke regel zegt over wie
-- hij gaat (acquisitie_activiteiten.contact_id).
--
-- 1. contact_id op de tijdlijn. Bestaande regels krijgen het contact van hun
--    lead: die lead wás die persoon.
-- 2. Bedrijven met meer leads worden samengevoegd. De verste lead blijft (fase,
--    dan een eigenaar, dan een offerte, dan de oudste); de tijdlijnen gaan
--    samen; eigenaar, campagne, positief, opvolging en offerte worden
--    overgenomen waar de blijvende lead ze nog niet had.
-- 3. Eén lead per bedrijf, afgedwongen met een unieke index.
-- 4. acquisitie_contact_wissen wist alleen nog de regels van die persoon, niet
--    de hele tijdlijn van het bedrijf.
--
-- acquisitie_leads.contact_id blijft staan als "het eerste contact" (herkomst);
-- de schermen lezen de contacten via het bedrijf.
--
-- VOLGORDE: na 0072. Registreren: via apply_migration (naam
-- 0073_acquisitie_kaart_per_bedrijf) vanzelf.

/* ---------- 1. over wie gaat een tijdlijnregel ---------- */

alter table public.acquisitie_activiteiten
  add column contact_id uuid references public.acquisitie_contacten(id) on delete set null;

create index acquisitie_activiteiten_contact on public.acquisitie_activiteiten (contact_id) where contact_id is not null;

comment on column public.acquisitie_activiteiten.contact_id is
  'De contactpersoon waar deze regel over gaat (antwoord, afmelding, toegevoegd). Leeg bij een notitie of fasewijziging van het bedrijf als geheel.';

update public.acquisitie_activiteiten a
set contact_id = l.contact_id
from public.acquisitie_leads l
where l.id = a.lead_id and a.contact_id is null and l.contact_id is not null;

/* ---------- 2. samenvoegen ---------- */

create temp table acquisitie_samen as
with rang as (
  select id, bedrijf_id,
         row_number() over (
           partition by bedrijf_id
           order by case fase when 'klant' then 5 when 'offerte' then 4 when 'afspraak' then 3 when 'gereageerd' then 2 when 'benaderd' then 1 else 0 end desc,
                    (eigenaar is not null) desc, (offerte_id is not null) desc, created_at
         ) as r
  from public.acquisitie_leads
)
select h.id as blijft, w.id as weg
from rang h
join rang w on w.bedrijf_id = h.bedrijf_id and w.r > 1
where h.r = 1;

update public.acquisitie_activiteiten a
set lead_id = s.blijft
from acquisitie_samen s
where a.lead_id = s.weg;

update public.acquisitie_leads l
set eigenaar = coalesce(l.eigenaar, w.eigenaar),
    eigenaar_email = coalesce(l.eigenaar_email, w.eigenaar_email),
    campagne = coalesce(l.campagne, w.campagne),
    positief_at = least(l.positief_at, w.positief_at),
    volgende_opvolging = least(l.volgende_opvolging, w.volgende_opvolging),
    laatst_actief = greatest(l.laatst_actief, w.laatst_actief),
    created_at = least(l.created_at, w.created_at),
    offerte_id = coalesce(l.offerte_id, w.offerte_id)
from (
  select s.blijft,
         (array_remove(array_agg(x.eigenaar order by x.created_at), null))[1] as eigenaar,
         (array_remove(array_agg(x.eigenaar_email order by x.created_at), null))[1] as eigenaar_email,
         (array_remove(array_agg(x.campagne order by x.created_at), null))[1] as campagne,
         min(x.positief_at) as positief_at,
         min(x.volgende_opvolging) as volgende_opvolging,
         max(x.laatst_actief) as laatst_actief,
         min(x.created_at) as created_at,
         (array_remove(array_agg(x.offerte_id order by x.created_at), null))[1] as offerte_id
  from acquisitie_samen s
  join public.acquisitie_leads x on x.id = s.weg
  group by s.blijft
) w
where l.id = w.blijft;

delete from public.acquisitie_leads where id in (select weg from acquisitie_samen);

drop table acquisitie_samen;

/* ---------- 3. één lead per bedrijf ---------- */

create unique index acquisitie_leads_bedrijf on public.acquisitie_leads (bedrijf_id);

comment on column public.acquisitie_leads.contact_id is
  'Het eerste contact van deze lead (herkomst). Sinds 0073 is de lead het bedrijf; alle contacten staan op acquisitie_contacten via bedrijf_id.';

/* ---------- 4. wissen per persoon ---------- */

-- Zelfde als in 0068, maar de tekst van de tijdlijn wordt alleen gewist voor de
-- regels over deze persoon (contact_id), en de regel "gewist" komt op de lead
-- van het bedrijf, met de persoon erbij.
create or replace function public.acquisitie_contact_wissen(p_contact uuid, p_door text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.acquisitie_contacten%rowtype;
begin
  if not public.has_perm('persoonsgegevens_wissen') then
    raise exception 'Geen recht om persoonsgegevens te wissen' using errcode = '42501';
  end if;
  select * into c from public.acquisitie_contacten where id = p_contact for update;
  if not found then
    raise exception 'Contact niet gevonden' using errcode = 'P0002';
  end if;

  if c.email is not null then
    insert into public.acquisitie_blokkades (email_hash)
    values (encode(sha256(convert_to(lower(btrim(c.email)), 'UTF8')), 'hex'))
    on conflict do nothing;
  end if;

  update public.sellbird_events set payload = null
  where payload is not null
    and ((c.sellbird_id is not null and payload #>> '{data,person,id}' = c.sellbird_id)
      or (c.email is not null and lower(payload #>> '{data,person,email}') = lower(c.email)));

  update public.acquisitie_activiteiten set inhoud = 'Inhoud gewist op verzoek.'
  where contact_id = p_contact
    and soort in ('antwoord', 'afspraak', 'afmelding', 'notitie', 'aangemaakt');

  update public.acquisitie_contacten
  set naam = null, functie = null, email = null, telefoon = null, linkedin_url = null,
      opt_out = true, opt_out_at = coalesce(opt_out_at, now()), gewist_at = now()
  where id = p_contact;

  insert into public.acquisitie_activiteiten (lead_id, contact_id, soort, inhoud, bron, door)
  select id, p_contact, 'gewist', 'Persoonsgegevens van deze contactpersoon gewist op verzoek.', 'admin', left(p_door, 320)
  from public.acquisitie_leads where bedrijf_id = c.bedrijf_id;
end;
$$;

revoke all on function public.acquisitie_contact_wissen(uuid, text) from public, anon;
grant execute on function public.acquisitie_contact_wissen(uuid, text) to authenticated;
