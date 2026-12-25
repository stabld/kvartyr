-- Město a přibližná poloha. Tři desetinná místa jsou asi 100 metrů, přesnější bod databáze neuloží.
alter table public.listings
  add column city text not null default 'Brno' check (city in ('Brno', 'Olomouc')),
  add column lat numeric(5, 3),
  add column lng numeric(6, 3),
  add constraint listings_place_whole check ((lat is null) = (lng is null)),
  add constraint listings_place_in_city check (
    lat is null
    or (city = 'Brno' and lat between 49.10 and 49.30 and lng between 16.42 and 16.73)
    or (city = 'Olomouc' and lat between 49.54 and 49.65 and lng between 17.17 and 17.34)
  );
