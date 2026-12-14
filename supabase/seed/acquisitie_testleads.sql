-- Testleads voor Koude acquisitie (0068). GEEN migratie: alleen voor een lokale
-- of test-database, nooit in productie draaien. Opnieuw draaien kan: eerst gaan
-- de testgegevens (herkenbaar aan @voorbeeld.test en sellbird_id 'test-…') weg.
--
--   psql "$DATABASE_URL" -f supabase/seed/acquisitie_testleads.sql
--
-- Zes bedrijven in verschillende fases, een paar met tijdlijn, één afgemeld
-- contact en één bedrijf dat alleen op een lijst staat (nog niet in Sellbird).
-- Eén lead per bedrijf (0073); de tijdlijnregels over een persoon dragen zijn contact_id.

begin;

delete from public.acquisitie_bedrijven
where id in (select bedrijf_id from public.acquisitie_contacten where email like '%@voorbeeld.test')
   or naam = 'Schoonmaakbedrijf Glans (test)';

with b as (
  insert into public.acquisitie_bedrijven (naam, sleutel, website, plaats, branche, bron) values
    ('Bouwbedrijf Van Dijk (test)',  'bouwbedrijf van dijk test',  'vandijk.voorbeeld.test',  'Eindhoven', 'Bouw',        'sellbird'),
    ('Transport Noord (test)',       'transport noord test',       'noord.voorbeeld.test',    'Groningen', 'Transport',   'sellbird'),
    ('Zorggroep De Linde (test)',    'zorggroep de linde test',    'linde.voorbeeld.test',    'Utrecht',   'Zorg',        'sellbird'),
    ('Metaalwerk Brabant (test)',    'metaalwerk brabant test',    'metaal.voorbeeld.test',   'Tilburg',   'Industrie',   'import'),
    ('Kinderopvang Zonnetje (test)', 'kinderopvang zonnetje test', 'zonnetje.voorbeeld.test', 'Breda',     'Kinderopvang','sellbird'),
    ('Schoonmaakbedrijf Glans (test)','schoonmaakbedrijf glans test', null,                    'Den Bosch', 'Schoonmaak',  'import')
  returning id, naam
),
c as (
  insert into public.acquisitie_contacten (bedrijf_id, naam, functie, email, sellbird_id, opt_out, opt_out_at)
  select b.id, x.naam, x.functie, x.email, x.sid, x.opt_out, case when x.opt_out then now() - interval '2 days' end
  from b join (values
    ('Bouwbedrijf Van Dijk (test)',  'Sanne van Dijk', 'Directeur',        'sanne@voorbeeld.test',  'test-p1', false),
    ('Transport Noord (test)',       'Mark Jansen',    'HR-manager',       'mark@voorbeeld.test',   'test-p2', false),
    ('Zorggroep De Linde (test)',    'Aylin Kaya',     'Manager P&O',      'aylin@voorbeeld.test',  'test-p3', false),
    ('Metaalwerk Brabant (test)',    'Joost Peters',   'Operationeel dir.', 'joost@voorbeeld.test', 'test-p4', false),
    ('Kinderopvang Zonnetje (test)', 'Eva de Boer',    'Eigenaar',         'eva@voorbeeld.test',    'test-p5', true)
  ) as x(bedrijf, naam, functie, email, sid, opt_out) on x.bedrijf = b.naam
  returning id, bedrijf_id, sellbird_id
),
l as (
  insert into public.acquisitie_leads (bedrijf_id, contact_id, fase, campagne, sellbird_person_id, bron, positief_at, volgende_opvolging, created_at)
  select c.bedrijf_id, c.id, x.fase, x.campagne, c.sellbird_id, 'sellbird',
         case when x.positief then now() - interval '1 day' end,
         x.opvolging, now() - x.leeftijd
  from c join (values
    ('test-p1', 'benaderd',   'Bouw Brabant Q4',      false, null::date,               interval '3 days'),
    ('test-p2', 'gereageerd', 'Transport Noord',      true,  null::date,               interval '9 days'),
    ('test-p3', 'afspraak',   'Zorg Utrecht',         true,  current_date + 3,         interval '16 days'),
    ('test-p4', 'offerte',    'Bouw Brabant Q4',      true,  current_date + 7,         interval '24 days'),
    ('test-p5', 'afgewezen',  'Kinderopvang Brabant', false, null::date,               interval '12 days')
  ) as x(sid, fase, campagne, positief, opvolging, leeftijd) on x.sid = c.sellbird_id
  returning id, sellbird_person_id, created_at
)
insert into public.acquisitie_activiteiten (lead_id, contact_id, soort, inhoud, op, bron, door)
select l.id, case when x.soort in ('aangemaakt', 'antwoord', 'afspraak', 'afmelding') then c.id end, x.soort, x.inhoud, l.created_at + x.na, x.bron, x.door
from l join c on c.sellbird_id = l.sellbird_person_id join (values
  ('test-p1', 'aangemaakt',    'Toegevoegd door Sellbird (gevonden via KvK-zoekopdracht).', interval '0',       'sellbird', 'Sellbird'),
  ('test-p2', 'aangemaakt',    'Toegevoegd door Sellbird.',                                interval '0',       'sellbird', 'Sellbird'),
  ('test-p2', 'antwoord',      'Geïnteresseerd: "Klinkt interessant, kunt u volgende week bellen?"', interval '8 days', 'sellbird', 'Sellbird'),
  ('test-p2', 'fasewijziging', 'Benaderd → Gereageerd (antwoord: geïnteresseerd)',         interval '8 days',  'sellbird', 'Sellbird'),
  ('test-p3', 'aangemaakt',    'Toegevoegd door Sellbird.',                                interval '0',       'sellbird', 'Sellbird'),
  ('test-p3', 'antwoord',      'Geïnteresseerd: "Graag meer informatie over verzuimbegeleiding."', interval '10 days', 'sellbird', 'Sellbird'),
  ('test-p3', 'fasewijziging', 'Benaderd → Gereageerd (antwoord: geïnteresseerd)',         interval '10 days', 'sellbird', 'Sellbird'),
  ('test-p3', 'afspraak',      'Afspraak gepland (kennismaking, 30 minuten).',             interval '13 days', 'sellbird', 'Sellbird'),
  ('test-p3', 'fasewijziging', 'Gereageerd → Afspraak (afspraak geboekt)',                 interval '13 days', 'sellbird', 'Sellbird'),
  ('test-p4', 'aangemaakt',    'Toegevoegd door Sellbird.',                                interval '0',       'sellbird', 'Sellbird'),
  ('test-p4', 'antwoord',      'Akkoord op voorstel: "Stuur maar een offerte."',           interval '15 days', 'sellbird', 'Sellbird'),
  ('test-p4', 'fasewijziging', 'Benaderd → Offerte (handmatig)',                           interval '20 days', 'admin',    'test@voorbeeld.test'),
  ('test-p5', 'aangemaakt',    'Toegevoegd door Sellbird.',                                interval '0',       'sellbird', 'Sellbird'),
  ('test-p5', 'afmelding',     'Afgemeld: wil geen mail meer ontvangen.',                  interval '2 days',  'sellbird', 'Sellbird'),
  ('test-p5', 'fasewijziging', 'Benaderd → Afgewezen (afgemeld)',                          interval '2 days',  'sellbird', 'Sellbird')
) as x(sid, soort, inhoud, na, bron, door) on x.sid = l.sellbird_person_id;

commit;
