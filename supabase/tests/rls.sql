\set ON_ERROR_STOP on
alter default privileges grant execute on functions to public; -- jen pro pomocné funkce testu
create function pg_temp.login(u text) returns void language sql as $$
  select set_config('request.jwt.claims', case when u is null then '' else json_build_object('sub', u)::text end, false)
$$;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$
begin if c is not true then raise exception 'SELHALO: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.fails(q text, what text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok: % (%)', what, sqlerrm; return; end;
  raise exception 'SELHALO, mělo být odmítnuto: %', what;
end $$;

-- a = majitelka pokoje, b = zájemce, c = cizí člověk
\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
insert into auth.users values (:'a'), (:'b'), (:'c');

set role authenticated;
select pg_temp.login(:'a');
insert into profiles (id, name) values (:'a', 'Klára');
select pg_temp.ok(hab is null, 'nový profil nemá návyky') from profiles where id = :'a';
select pg_temp.fails($$update profiles set hab = '{1,null,1,0,1}'$$, 'neúplné návyky');
update profiles set hab = '{1,1,1,0,1}';
insert into listings (kind, area, rent, m2, mates, available_from, title, name, hab)
  values ('byty', 'Veveří', 6000, 14, 2, '2027-02-01', 'Pokoj', 'Klára', '{1,1,1,0,1}') returning id as flat \gset
select pg_temp.fails($$insert into listings (owner_id, kind, area, rent, m2, mates, available_from, title, name, hab)
  values ('00000000-0000-0000-0000-00000000000b','byty','Veveří',1,1,1,'2027-02-01','x','x','{1,1,1,0,1}')$$, 'inzerát cizím jménem');
select pg_temp.fails($$insert into listings (kind, area, rent, available_from, name, age, hab)
  values ('lide','Veveří',1,'2027-02-01','x',17,'{1,1,1,0,1}')$$, 'věk pod 18');
select pg_temp.fails($$insert into listings (kind, area, rent, available_from, name, age, hab)
  values ('lide','Veveří',1,'2027-02-01','x',20,'{1,1,1,0,9}')$$, 'neplatné návyky');

update listings set lat = 49.21049, lng = 16.59951 where id = :'flat';
select pg_temp.ok(lat = 49.210 and lng = 16.600 and city = 'Brno', 'poloha se zaokrouhlí') from listings where id = :'flat';
select pg_temp.fails($$update listings set lat = 50.08, lng = 14.42$$, 'poloha mimo město');
select pg_temp.fails($$update listings set lat = null$$, 'půlka polohy');
select pg_temp.fails($$update listings set city = 'Praha', lat = null, lng = null$$, 'neznámé město');

select pg_temp.login(:'b');
insert into profiles (id, name) values (:'b', 'Radek');
insert into listings (kind, area, rent, available_from, name, age, hab)
  values ('lide', 'Veveří', 7000, '2027-02-01', 'Radek', 22, '{1,2,1,0,1}');
select pg_temp.ok(count(*) = 2, 'přihlášený vidí pokoje i lidi') from listings;
update listings set rent = 1 where id = :'flat';
delete from listings where id = :'flat';
select pg_temp.ok(rent = 6000, 'cizí inzerát nejde upravit ani smazat') from listings where id = :'flat';
select pg_temp.ok(count(*) = 1, 'cizí profil není vidět') from profiles;
insert into reports (listing_id, reason) values (:'flat', 'podvod');
select pg_temp.ok(count(*) = 0, 'čtení nahlášení') from reports;
select pg_temp.fails('select * from admins', 'seznam správců');
insert into storage.objects (bucket_id, name) values ('fotky', :'b' || '/11111111-1111-1111-1111-111111111111.jpg');
select pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('fotky', '00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.jpg')$$, 'fotka do cizí složky');
select pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('fotky', '00000000-0000-0000-0000-00000000000b/x.html')$$, 'jiný soubor než fotka');
select pg_temp.fails($$update listings set photos = '{00000000-0000-0000-0000-00000000000a/11111111-1111-1111-1111-111111111111.jpg}'$$, 'cizí fotka v inzerátu');
update listings set photos = array[:'b' || '/11111111-1111-1111-1111-111111111111.jpg'];
insert into saved (listing_id) values (:'flat');

select pg_temp.login(:'a');
select pg_temp.ok(count(*) = 0, 'cizí uložené nejsou vidět') from saved;

select pg_temp.login(:'a');
insert into contacts (instagram, facebook) values ('klara.brno', 'share/1AbC');
select pg_temp.fails($$update contacts set instagram = 'x/../y'$$, 'neplatné jméno účtu');
select pg_temp.fails($$update contacts set facebook = 'https://podvod.cz'$$, 'cizí adresa místo Facebooku');
select pg_temp.login(:'b');
select pg_temp.ok(count(*) = 0, 'cizí kontakty nejde vypsat') from contacts;
select pg_temp.ok(count(*) = 1 and min(instagram) = 'klara.brno', 'přihlášený vidí kontakt z platného inzerátu') from listing_contact(:'flat');
update contacts set instagram = 'podvodnik';
select pg_temp.ok(min(instagram) = 'klara.brno', 'cizí kontakt nejde přepsat') from listing_contact(:'flat');
select pg_temp.fails('select * from contact_views', 'záznam zobrazených kontaktů');
reset role;
insert into auth.users select ('00000000-0000-0000-0001-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 59) g;
insert into contact_views select :'b', ('00000000-0000-0000-0001-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 59) g;
insert into listings (owner_id, kind, area, rent, available_from, name, age, hab)
  values ('00000000-0000-0000-0001-000000000001', 'lide', 'Veveří', 1, '2027-02-01', 'x', 20, '{1,1,1,0,1}') returning id as extra \gset
delete from contact_views where owner_id = '00000000-0000-0000-0001-000000000001';
insert into auth.users values ('00000000-0000-0000-0001-000000000060');
insert into contact_views values (:'b', '00000000-0000-0000-0001-000000000060');
set role authenticated;
select pg_temp.fails(format('select * from listing_contact(%L)', :'extra'), 'denní limit kontaktů');
select pg_temp.ok(count(*) = 1, 'už zobrazený kontakt limit neblokuje') from listing_contact(:'flat');
reset role; update contact_views set viewed_at = now() - interval '2 days'; set role authenticated;
select count(*) from listing_contact(:'extra');
reset role;
select pg_temp.ok(count(*) = 1, 'staré záznamy se smažou') from contact_views;
delete from auth.users where id::text like '00000000-0000-0000-0001-%';
set role authenticated;
select pg_temp.fails($$insert into contacts (user_id) values ('00000000-0000-0000-0000-00000000000c')$$, 'kontakt cizím jménem');

select pg_temp.login(:'c');
insert into contacts (instagram) values ('bez_inzeratu');
select pg_temp.login(:'b');
select pg_temp.ok(count(*) = 0, 'kontakt bez inzerátu není vidět') from contacts;
select pg_temp.login(:'c');
select pg_temp.fails('select * from conversations', 'chat je vypnutý');
select pg_temp.fails('select * from messages', 'zprávy jsou vypnuté');
select pg_temp.fails('select * from inbox()', 'přehled zpráv je vypnutý');
select pg_temp.fails(format('select open_conversation(%L)', :'flat'), 'konverzace nejde založit');

reset role; set role anon; select pg_temp.login(null);
select pg_temp.ok(count(*) = 1 and min(kind) = 'byty', 'nepřihlášený vidí jen pokoje') from listings;
select pg_temp.fails('select * from profiles', 'nepřihlášený nevidí profily');
select pg_temp.fails('select * from contacts', 'nepřihlášený nevidí kontakty');
select pg_temp.fails(format('select * from listing_contact(%L)', :'flat'), 'nepřihlášený nedostane kontakt');
select pg_temp.fails('select delete_account()', 'nepřihlášený nemaže účet');

-- Tři nahlášení inzerát skryjí, správce ho vrátí nebo smaže.
reset role;
insert into reports (reporter_id, listing_id, reason) values (:'c', :'flat', 'podvod'), (null, :'flat', 'podvod');
set role anon; select pg_temp.ok(count(*) = 0, 'třikrát nahlášený inzerát se skryje') from listings;
reset role; set role authenticated; select pg_temp.login(:'c');
select pg_temp.ok(count(*) = 0, 'skrytý i přihlášeným') from listings where id = :'flat';
select pg_temp.ok(count(*) = 0, 'kontakt ze skrytého inzerátu není vidět') from listing_contact(:'flat');
select pg_temp.ok(count(*) = 0, 'cizí fotky nejde vypsat') from storage.objects;
reset role; insert into admins values (:'c'); set role authenticated;
select pg_temp.ok(count(*) = 1, 'správce skrytý inzerát vidí') from listings where id = :'flat';
select pg_temp.ok(count(*) = 3, 'správce čte nahlášení') from reports;
delete from reports;
delete from storage.objects;
reset role; delete from admins;
select pg_temp.ok(count(*) = 0, 'správce smaže fotky') from storage.objects;
set role anon; select pg_temp.login(null);
select pg_temp.ok(count(*) = 1, 'po posouzení je inzerát zpět') from listings;

reset role; alter table listings disable trigger listing_guard;
update listings set expires_at = now() - interval '1 day' where id = :'flat';
alter table listings enable trigger listing_guard;
set role anon;
select pg_temp.ok(count(*) = 0, 'prošlý inzerát není vidět') from listings;
reset role; set role authenticated; select pg_temp.login(:'b');
select pg_temp.ok(count(*) = 0, 'kontakt zmizí s prošlým inzerátem') from listing_contact(:'flat');
reset role; set role authenticated; select pg_temp.login(:'a');
update listings set rent = 6100 where id = :'flat';
select pg_temp.ok(expires_at > now() + interval '59 days', 'úprava inzerát prodlouží') from listings where id = :'flat';
select pg_temp.fails(format('insert into reports (listing_id, reason) values (%L, %L)', :'flat', 'podvod'), 'nahlášení vlastního inzerátu');
-- Smazáním nahlášeného inzerátu se nejde vyhnout posouzení.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000000d');
insert into reports (reporter_id, listing_id, reason) values (:'b', :'flat', 'podvod'), (:'c', :'flat', 'podvod'), ('00000000-0000-0000-0000-00000000000d', :'flat', 'nevhodne');
set role authenticated;
delete from listings where id = :'flat';
\set again 'insert into listings (kind, area, rent, available_from, name, age, hab) values (''lide'', ''Veveří'', 1, ''2027-02-01'', ''x'', 20, ''{1,1,1,0,1}'')'
select pg_temp.fails(:'again', 'nový inzerát po smazání nahlášeného');
reset role; update reports set reason = 'neaktualni'; set role authenticated;
:again;
-- Denní limit nahlášení.
reset role;
insert into reports (reporter_id, listing_id, reason) select null, null, 'podvod' from generate_series(1, 10);
update reports set reporter_id = :'c' where reporter_id is null;
select id as mine from listings where owner_id = :'a' \gset
set role authenticated; select pg_temp.login(:'c');
select pg_temp.fails(format('insert into reports (listing_id, reason) values (%L, %L)', :'mine', 'podvod'), 'denní limit nahlášení');
select pg_temp.login(:'a');
select delete_account();
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = :'a') and not exists (select 1 from profiles where id = :'a')
  and not exists (select 1 from contacts where user_id = :'a'), 'smazání účtu smaže data');
