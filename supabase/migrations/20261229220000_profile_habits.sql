-- Dokud člověk neodpoví na otázky o návycích, zůstávají v profilu prázdné a shoda se neukazuje.
-- Dřív se předvyplnily výchozí hodnoty. Profily, které už existují, se nemění.
alter table public.profiles
  alter column hab drop default,
  alter column hab drop not null;
