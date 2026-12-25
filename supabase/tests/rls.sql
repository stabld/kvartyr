\set ON_ERROR_STOP on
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
insert into listings (kind, area, rent, m2, mates, available_from, title, name, hab)
  values ('byty', 'Veveří', 6000, 14, 2, '2027-02-01', 'Pokoj', 'Klára', '{1,1,1,0,1}') returning id as flat \gset
select pg_temp.fails($$insert into listings (owner_id, kind, area, rent, m2, mates, available_from, title, name, hab)
  values ('00000000-0000-0000-0000-00000000000b','byty','Veveří',1,1,1,'2027-02-01','x','x','{1,1,1,0,1}')$$, 'inzerát cizím jménem');
select pg_temp.fails($$insert into listings (kind, area, rent, available_from, name, age, hab)
  values ('lide','Veveří',1,'2027-02-01','x',17,'{1,1,1,0,1}')$$, 'věk pod 18');
select pg_temp.fails($$insert into listings (kind, area, rent, available_from, name, age, hab)
  values ('lide','Veveří',1,'2027-02-01','x',20,'{1,1,1,0,9}')$$, 'neplatné návyky');

select pg_temp.login(:'b');
insert into profiles (id, name) values (:'b', 'Radek');
insert into listings (kind, area, rent, available_from, name, age, hab)
  values ('lide', 'Veveří', 7000, '2027-02-01', 'Radek', 22, '{1,2,1,0,1}');
select pg_temp.ok(count(*) = 2, 'přihlášený vidí pokoje i lidi') from listings;
update listings set rent = 1 where id = :'flat';
delete from listings where id = :'flat';
select pg_temp.ok(rent = 6000, 'cizí inzerát nejde upravit ani smazat') from listings where id = :'flat';
select pg_temp.ok(count(*) = 1, 'cizí profil není vidět') from profiles;
select open_conversation(:'flat') as conv \gset
select pg_temp.ok(open_conversation(:'flat') = :'conv', 'druhé otevření vrátí stejnou konverzaci');
insert into messages (conversation_id, body) values (:'conv', 'Ahoj');
select pg_temp.ok(count(*) = 2, 'v chatu je vidět profil protistrany') from profiles;
select pg_temp.fails($$insert into conversations (title, owner_id, seeker_id) values ('x','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000b')$$, 'konverzace mimo funkci');
select pg_temp.fails(format($$insert into messages (conversation_id, sender_id, body) values (%L,'00000000-0000-0000-0000-00000000000a','x')$$, :'conv'), 'zpráva cizím jménem');
select pg_temp.fails($$select * from reports$$, 'čtení nahlášení');
insert into reports (listing_id, reason) values (:'flat', 'podvod');
insert into saved (listing_id) values (:'flat');

select pg_temp.login(:'a');
select pg_temp.fails(format('select open_conversation(%L)', :'flat'), 'psaní na vlastní inzerát');
select pg_temp.ok(unread and partner_name = 'Radek' and last_body = 'Ahoj', 'majitelka má nepřečtenou zprávu') from inbox();
select mark_read(:'conv');
select pg_temp.ok(not unread, 'po přečtení značka zmizí') from inbox();
select pg_temp.ok(count(*) = 0, 'cizí uložené nejsou vidět') from saved;

select pg_temp.login(:'c');
select pg_temp.ok(count(*) = 0, 'cizí člověk nevidí konverzaci') from conversations;
select pg_temp.ok(count(*) = 0, 'cizí člověk nevidí zprávy') from messages;
select pg_temp.fails(format($$insert into messages (conversation_id, body) values (%L,'x')$$, :'conv'), 'cizí člověk nemůže psát');

select pg_temp.login(:'a');
insert into blocks (blocked_id) values (:'b');
select pg_temp.login(:'b');
select pg_temp.fails(format($$insert into messages (conversation_id, body) values (%L,'x')$$, :'conv'), 'zablokovaný nemůže psát');
select pg_temp.login(:'a');
delete from blocks;
select pg_temp.login(:'b');
select pg_temp.fails(format($q$insert into messages (conversation_id, body) select %L, 'x' from generate_series(1, 25)$q$, :'conv'), 'zahlcení zprávami');

reset role; set role anon; select pg_temp.login(null);
select pg_temp.ok(count(*) = 1 and min(kind) = 'byty', 'nepřihlášený vidí jen pokoje') from listings;
select pg_temp.fails('select * from profiles', 'nepřihlášený nevidí profily');
select pg_temp.fails('select * from messages', 'nepřihlášený nevidí zprávy');
select pg_temp.fails('select delete_account()', 'nepřihlášený nemaže účet');
select pg_temp.fails(format('select open_conversation(%L)', :'flat'), 'nepřihlášený nezakládá konverzaci');

reset role; alter table listings disable trigger listing_guard;
update listings set expires_at = now() - interval '1 day' where id = :'flat';
alter table listings enable trigger listing_guard;
set role anon;
select pg_temp.ok(count(*) = 0, 'prošlý inzerát není vidět') from listings;
reset role; set role authenticated; select pg_temp.login(:'a');
update listings set rent = 6100 where id = :'flat';
select pg_temp.ok(expires_at > now() + interval '59 days', 'úprava inzerát prodlouží') from listings where id = :'flat';
delete from listings where id = :'flat';
select pg_temp.ok(listing_id is null, 'konverzace přežije smazání inzerátu') from conversations;
select delete_account();
reset role;
select pg_temp.ok(not exists (select 1 from auth.users where id = :'a') and not exists (select 1 from profiles where id = :'a')
  and not exists (select 1 from conversations), 'smazání účtu smaže data');
