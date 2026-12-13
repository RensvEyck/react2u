-- Koude acquisitie (Rens, 13 dec 2026): Sellbird, het losse outreach-programma,
-- meldt via een webhook wat er met koude leads gebeurt (toegevoegd, antwoord,
-- afspraak, andere fase), en het team werkt die leads hier verder af. Bewust
-- een eigen omgeving, los van de bellijst (`leads`) en het klantenbord
-- (`klanten`): "zodat de normale leads en de Sellbird-leads niet door elkaar
-- gaan". Pas bij een offerte stapt een lead over naar het gewone traject; de
-- offerte maakt dan zelf een kaart op het klantenbord (trigger
-- klantenbord_offerte, 0041).
--
-- - acquisitie_bedrijven: wie we benaderen. Sellbird stuurt alleen de
--   bedrijfsnaam; website, KvK, plaats en branche vult het team aan.
-- - acquisitie_contacten: de persoon bij dat bedrijf, met opt-out. Mag op
--   verzoek gewist worden (acquisitie_contact_wissen hieronder).
-- - acquisitie_leads: één per contact, met fase, eigenaar, campagne en de
--   volgende opvolging. `positief_at`: wanneer de lead positief reageerde; zonder
--   eigenaar is hij "klaar om toe te wijzen" (dashboard, menu, mail).
-- - acquisitie_activiteiten: de tijdlijn van een lead. Uit Sellbird met het
--   event-id, zodat een herhaalde levering geen tweede regel geeft.
-- - sellbird_events: elk ontvangen event, op het id van Sellbird. Dát maakt
--   de webhook idempotent: een tweede levering van hetzelfde id wordt herkend.
-- - acquisitie_blokkades: sha-256 van een gewist e-mailadres, zodat een later
--   event dezelfde persoon niet opnieuw aanmaakt. Het adres zelf staat er niet.
--
-- Rechten:
-- - alles lezen en bewerken: het salesrecht `bellijst`, net als bellijst,
--   klantenbord en offertes ("iedereen met salesrechten ziet alles");
-- - verwijderen en persoonsgegevens wissen: het nieuwe recht
--   `persoonsgegevens_wissen`, standaard voor de super admin en de beheerder.
--   De super admin kan het bij Gebruikers aan andere rollen geven.
-- - schrijven door de webhook: met de service-role-sleutel in
--   api/sellbird/webhook, ná de controle van de handtekening (de vierde plek,
--   zie src/lib/supabase/admin.ts). Er is bewust géén policy voor anon.
--
-- VOLGORDE: na 0024 (offertes, voor offerte_id) en 0021 (has_perm met aal2).
-- Registreren: via apply_migration (naam 0068_koude_acquisitie) vanzelf.

/* ---------- recht ---------- */

update public.roles
set permissions = array_append(permissions, 'persoonsgegevens_wissen')
where key in ('superadmin', 'beheerder') and not ('persoonsgegevens_wissen' = any(permissions));

/* ---------- bedrijven ---------- */

create table public.acquisitie_bedrijven (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(btrim(naam)) between 1 and 200),
  -- De naam zonder rechtsvorm en leestekens (bedrijfSleutel in lib/klanten.ts), om Sellbird-namen te herkennen.
  sleutel text not null default '' check (length(sleutel) <= 200),
  website text check (length(website) <= 200),
  kvk text check (kvk is null or kvk ~ '^[0-9]{8}$'),
  plaats text check (length(plaats) <= 120),
  branche text check (length(branche) <= 120),
  bron text not null default 'handmatig' check (bron in ('sellbird', 'import', 'handmatig')),
  notitie text check (length(notitie) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acquisitie_bedrijven_sleutel on public.acquisitie_bedrijven (sleutel);

create trigger acquisitie_bedrijven_updated before update on public.acquisitie_bedrijven
  for each row execute function public.set_updated_at();

/* ---------- contacten ---------- */

create table public.acquisitie_contacten (
  id uuid primary key default gen_random_uuid(),
  bedrijf_id uuid not null references public.acquisitie_bedrijven(id) on delete cascade,
  naam text check (length(naam) <= 200),
  functie text check (length(functie) <= 200),
  email text check (email is null or (length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  email_geverifieerd boolean not null default false,
  telefoon text check (length(telefoon) <= 40),
  linkedin_url text check (length(linkedin_url) <= 300),
  -- Afgemeld: komt nooit meer in een export naar Sellbird.
  opt_out boolean not null default false,
  opt_out_at timestamptz,
  -- Het id van de persoon in Sellbird (data.person.id).
  sellbird_id text unique check (length(sellbird_id) <= 100),
  -- Gezet door acquisitie_contact_wissen: naam, e-mail en de rest zijn dan leeg.
  gewist_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index acquisitie_contacten_email on public.acquisitie_contacten (lower(email)) where email is not null;
create index acquisitie_contacten_bedrijf on public.acquisitie_contacten (bedrijf_id);

create trigger acquisitie_contacten_updated before update on public.acquisitie_contacten
  for each row execute function public.set_updated_at();

/* ---------- leads ---------- */

create table public.acquisitie_leads (
  id uuid primary key default gen_random_uuid(),
  bedrijf_id uuid not null references public.acquisitie_bedrijven(id) on delete cascade,
  contact_id uuid unique references public.acquisitie_contacten(id) on delete set null,
  fase text not null default 'benaderd'
    check (fase in ('benaderd', 'gereageerd', 'afspraak', 'offerte', 'klant', 'afgewezen')),
  eigenaar uuid references auth.users(id) on delete set null,
  -- Het adres van toen, zodat de kaart leesbaar blijft als een collega vertrekt.
  eigenaar_email text check (length(eigenaar_email) <= 320),
  campagne text check (length(campagne) <= 200),
  laatst_actief timestamptz not null default now(),
  volgende_opvolging date,
  positief_at timestamptz,
  offerte_id uuid references public.offertes(id) on delete set null,
  sellbird_person_id text unique check (length(sellbird_person_id) <= 100),
  -- Waar Sellbird de persoon vandaan had (data.person.source: cold_email, import, ...).
  bron text check (length(bron) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index acquisitie_leads_fase on public.acquisitie_leads (fase, laatst_actief desc);
create index acquisitie_leads_toewijzen on public.acquisitie_leads (positief_at) where eigenaar is null and positief_at is not null;

create trigger acquisitie_leads_updated before update on public.acquisitie_leads
  for each row execute function public.set_updated_at();

/* ---------- activiteiten ---------- */

create table public.acquisitie_activiteiten (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.acquisitie_leads(id) on delete cascade,
  soort text not null check (soort in (
    'aangemaakt', 'mail_verstuurd', 'antwoord', 'afspraak', 'fasewijziging',
    'notitie', 'toegewezen', 'afmelding', 'offerte', 'gewist'
  )),
  inhoud text not null check (length(btrim(inhoud)) between 1 and 5000),
  op timestamptz not null default now(),
  bron text not null default 'admin' check (bron in ('sellbird', 'admin')),
  -- Wie het deed: het mailadres van een collega, of "Sellbird".
  door text check (length(door) <= 320),
  sellbird_event_id text check (length(sellbird_event_id) <= 100),
  created_at timestamptz not null default now()
);

create index acquisitie_activiteiten_lead on public.acquisitie_activiteiten (lead_id, op desc);
create index acquisitie_activiteiten_op on public.acquisitie_activiteiten (op desc);
-- Eén event kan meer regels geven (een antwoord én een fasewijziging), maar elke soort maar één keer.
create unique index acquisitie_activiteiten_event on public.acquisitie_activiteiten (sellbird_event_id, soort) where sellbird_event_id is not null;

-- Laatst actief op de lead volgt de tijdlijn.
create or replace function public.acquisitie_laatst_actief() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.acquisitie_leads set laatst_actief = new.op
  where id = new.lead_id and laatst_actief < new.op;
  return null;
end;
$$;

create trigger acquisitie_activiteiten_laatst after insert on public.acquisitie_activiteiten
  for each row execute function public.acquisitie_laatst_actief();

/* ---------- events en blokkades ---------- */

create table public.sellbird_events (
  id text primary key check (length(id) between 1 and 100),
  type text not null check (length(type) <= 60),
  -- Het event zoals het binnenkwam, voor wie wil nagaan wat er gebeurde. Wordt leeg bij wissen.
  payload jsonb,
  ontvangen_at timestamptz not null default now(),
  -- Leeg zolang de verwerking niet af is: een nieuwe levering van hetzelfde id wordt dan opnieuw verwerkt.
  verwerkt_at timestamptz,
  fout text check (length(fout) <= 500)
);

create index sellbird_events_ontvangen on public.sellbird_events (ontvangen_at desc);

create table public.acquisitie_blokkades (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

/* ---------- rechten ---------- */

alter table public.acquisitie_bedrijven enable row level security;
alter table public.acquisitie_contacten enable row level security;
alter table public.acquisitie_leads enable row level security;
alter table public.acquisitie_activiteiten enable row level security;
alter table public.sellbird_events enable row level security;
alter table public.acquisitie_blokkades enable row level security;

create policy "acquisitie_bedrijven sales lezen" on public.acquisitie_bedrijven for select to authenticated using (public.has_perm('bellijst'));
create policy "acquisitie_bedrijven sales maken" on public.acquisitie_bedrijven for insert to authenticated with check (public.has_perm('bellijst'));
create policy "acquisitie_bedrijven sales wijzigen" on public.acquisitie_bedrijven for update to authenticated using (public.has_perm('bellijst')) with check (public.has_perm('bellijst'));
create policy "acquisitie_bedrijven wissen" on public.acquisitie_bedrijven for delete to authenticated using (public.has_perm('persoonsgegevens_wissen'));

create policy "acquisitie_contacten sales lezen" on public.acquisitie_contacten for select to authenticated using (public.has_perm('bellijst'));
create policy "acquisitie_contacten sales maken" on public.acquisitie_contacten for insert to authenticated with check (public.has_perm('bellijst'));
create policy "acquisitie_contacten sales wijzigen" on public.acquisitie_contacten for update to authenticated using (public.has_perm('bellijst')) with check (public.has_perm('bellijst'));
create policy "acquisitie_contacten wissen" on public.acquisitie_contacten for delete to authenticated using (public.has_perm('persoonsgegevens_wissen'));

create policy "acquisitie_leads sales lezen" on public.acquisitie_leads for select to authenticated using (public.has_perm('bellijst'));
create policy "acquisitie_leads sales maken" on public.acquisitie_leads for insert to authenticated with check (public.has_perm('bellijst'));
create policy "acquisitie_leads sales wijzigen" on public.acquisitie_leads for update to authenticated using (public.has_perm('bellijst')) with check (public.has_perm('bellijst'));
create policy "acquisitie_leads wissen" on public.acquisitie_leads for delete to authenticated using (public.has_perm('persoonsgegevens_wissen'));

create policy "acquisitie_activiteiten sales lezen" on public.acquisitie_activiteiten for select to authenticated using (public.has_perm('bellijst'));
create policy "acquisitie_activiteiten sales maken" on public.acquisitie_activiteiten for insert to authenticated with check (public.has_perm('bellijst') and bron = 'admin' and sellbird_event_id is null);
create policy "acquisitie_activiteiten wissen" on public.acquisitie_activiteiten for delete to authenticated using (public.has_perm('persoonsgegevens_wissen'));

-- De ruwe events bevatten namen, adressen en antwoordteksten: alleen wie mag wissen kijkt erin.
create policy "sellbird_events wissers lezen" on public.sellbird_events for select to authenticated using (public.has_perm('persoonsgegevens_wissen'));
-- Blokkades: alleen via acquisitie_contact_wissen (security definer); geen policy voor schrijven.
create policy "acquisitie_blokkades wissers lezen" on public.acquisitie_blokkades for select to authenticated using (public.has_perm('persoonsgegevens_wissen'));

/* ---------- functies ---------- */

-- Wie een lead kan krijgen: collega's met het salesrecht. `admins` zelf is voor
-- de meeste rollen niet leesbaar; dit geeft alleen id en mailadres terug.
create or replace function public.acquisitie_teamleden()
returns table (user_id uuid, email text)
language sql stable security definer set search_path = public
as $$
  select a.user_id, a.email
  from public.admins a
  join public.roles r on r.id = a.role_id
  where public.has_perm('bellijst') and 'bellijst' = any(r.permissions)
  order by a.email
$$;

revoke all on function public.acquisitie_teamleden() from public, anon;
grant execute on function public.acquisitie_teamleden() to authenticated;

-- Persoonsgegevens van één contact wissen, op verzoek (AVG). In één transactie:
-- 1. het e-mailadres als hash op de blokkadelijst, zodat Sellbird de persoon niet opnieuw aanmaakt;
-- 2. naam, functie, e-mail, telefoon en LinkedIn leeg, opt-out aan;
-- 3. de inhoud van antwoorden, afspraken, afmeldingen en notities bij zijn lead leeg;
-- 4. de ruwe events van deze persoon leeg (het id blijft, voor de idempotentie);
-- 5. een regel in de tijdlijn dat er gewist is, zonder wat er stond.
-- In Sellbird zelf staat de persoon dan nog: dat wist iemand daar (README).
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
  where lead_id in (select id from public.acquisitie_leads where contact_id = p_contact)
    and soort in ('antwoord', 'afspraak', 'afmelding', 'notitie', 'aangemaakt');

  update public.acquisitie_contacten
  set naam = null, functie = null, email = null, telefoon = null, linkedin_url = null,
      opt_out = true, opt_out_at = coalesce(opt_out_at, now()), gewist_at = now()
  where id = p_contact;

  insert into public.acquisitie_activiteiten (lead_id, soort, inhoud, bron, door)
  select id, 'gewist', 'Persoonsgegevens van de contactpersoon gewist op verzoek.', 'admin', left(p_door, 320)
  from public.acquisitie_leads where contact_id = p_contact;
end;
$$;

revoke all on function public.acquisitie_contact_wissen(uuid, text) from public, anon;
grant execute on function public.acquisitie_contact_wissen(uuid, text) to authenticated;
