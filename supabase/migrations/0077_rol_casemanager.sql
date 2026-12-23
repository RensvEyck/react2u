-- Rol Casemanager (Rens, 23 dec 2026: "casemanagers moeten een nieuwe rol
-- krijgen waar ze ook het klantenbord kunnen zien").
--
-- Het klantenbord hangt aan het salesrecht `bellijst` (0040). Rens koos ervoor
-- de casemanagers dat hele recht te geven, niet een apart leesrecht voor
-- alleen het bord. Een casemanager ziet en bewerkt dus alles wat sales ziet:
-- Bellijst, Klantenbord, Koude acquisitie, Documenten (offertes, contracten,
-- onboarding, brochures, klantevaluaties), Partners, Verkoop en de klantenlijst
-- met stamkaarten.
--
-- - Rol `casemanager`: wat de werknemer nu heeft (0044, 0053, 0055, 0060:
--   weekevaluatie, overleg, ideeen, waarneming; plus wat de super admin er in
--   Gebruikers bij zette) met `bellijst` erbij. Geen systeemrol.
-- - Er verandert niets aan bestaande accounts: de super admin zet een collega
--   in Gebruikers van Werknemer op Casemanager.
-- - Gevolgen van `bellijst` die niet uit het menu blijken: een casemanager
--   krijgt de ochtendmail van het klantenbord (api/cron/klantenbord, alle
--   accounts met `bellijst`), is te kiezen als eigenaar bij de koude
--   acquisitie (0068) en ziet het beheer als Beheer, met de knop "Naar Mijn
--   React2u" om terug te wisselen (kanWisselen in permissions.ts).
-- - Een latere migratie die een portaalrecht uitdeelt aan de werknemer
--   (`where key in ('superadmin', 'beheerder', 'werknemer')`), moet
--   `casemanager` meenemen.
--
-- VOLGORDE: na 0060 (waarneming), zodat de werknemer zijn vier rechten heeft.
-- Registreren: via apply_migration (naam 0077_rol_casemanager) vanzelf.

insert into public.roles (key, label, permissions, is_system, sort)
select 'casemanager', 'Casemanager',
       (select array_agg(distinct p) from unnest(
          coalesce((select permissions from public.roles where key = 'werknemer'),
                   array['weekevaluatie', 'overleg', 'ideeen', 'waarneming'])
          || array['bellijst']
        ) as p),
       false, 11
on conflict (key) do update
  set permissions = (
    select array_agg(distinct p)
    from unnest(public.roles.permissions || excluded.permissions) as p
  );
