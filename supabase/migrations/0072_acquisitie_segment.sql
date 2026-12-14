-- 0072: drie borden voor koude acquisitie (Rens, 14 dec 2026): MKB Nederland,
-- Flexbranche en Partnerprogramma. Het segment staat op het bedrijf: een bedrijf
-- hoort op één bord, en zijn leads schuiven mee. De webhook leidt het af uit de
-- branche die Sellbird meestuurt (segmentVoor in src/lib/acquisitie.ts); het
-- team kan het op de leadpagina veranderen.

alter table public.acquisitie_bedrijven
  add column segment text not null default 'mkb'
    check (segment in ('mkb', 'flex', 'partner'));

create index acquisitie_bedrijven_segment_idx on public.acquisitie_bedrijven (segment);

comment on column public.acquisitie_bedrijven.segment is
  'Bord: mkb (MKB Nederland), flex (payroll, backoffice, uitzendbureaus die eigenrisicodrager zijn), partner (HR-bureaus, accountants, boekhouders, salariskantoren).';
