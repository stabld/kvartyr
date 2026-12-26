-- Ochrana před hromadným stahováním kontaktů, zneužitím nahlášení a obcházením skrytí.

-- Nové tabulky a funkce nejsou z webu přístupné, dokud je migrace výslovně nepovolí.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Kontakty ---------------------------------------------------------------------
-- Tabulku kontaktů už nejde přečíst najednou. Cizí kontakt vydá jen funkce, po jednom a nejvýš 60 lidí za den.
create table public.contact_views (
  viewer_id uuid not null references auth.users (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (viewer_id, owner_id)
);
create index on public.contact_views (viewed_at);
create index on public.contact_views (owner_id);
alter table public.contact_views enable row level security;
revoke all on public.contact_views from anon, authenticated;

create function public.listing_contact(p_listing uuid) returns table (instagram text, facebook text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select l.owner_id into owner from public.listings l
    where l.id = p_listing and l.expires_at > now() and public.listing_ok(l.id);
  if owner is null then return; end if;
  if owner <> me then
    -- Souběžné dotazy jednoho člověka jdou po sobě, jinak by limit šlo obejít.
    perform pg_advisory_xact_lock(hashtextextended('contact:' || me, 0));
    -- Úklid denních záznamů všech lidí. Co právě uklízí někdo jiný, se přeskočí.
    delete from public.contact_views v where (v.viewer_id, v.owner_id) in (
      select o.viewer_id, o.owner_id from public.contact_views o
      where o.viewed_at < now() - interval '1 day' for update skip locked);
    if not exists (select 1 from public.contact_views v where v.viewer_id = me and v.owner_id = owner) then
      if (select count(*) from public.contact_views v where v.viewer_id = me) >= 60 then
        raise exception 'too_many_contacts';
      end if;
      insert into public.contact_views (viewer_id, owner_id) values (me, owner);
    end if;
  end if;
  return query select c.instagram, c.facebook from public.contacts c where c.user_id = owner;
end $$;
revoke execute on function public.listing_contact(uuid) from public, anon, authenticated;
grant execute on function public.listing_contact(uuid) to authenticated;

alter policy "kontakt vlastni nebo z platneho inzeratu" on public.contacts using (user_id = (select auth.uid()));
alter policy "kontakt vlastni nebo z platneho inzeratu" on public.contacts rename to "vlastni kontakt";

-- Nahlášení ----------------------------------------------------------------------
-- Nejvýš 10 za den a jen cizí viditelný inzerát.
create or replace function public.report_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  new.owner_id := (select owner_id from public.listings where id = new.listing_id);
  if new.reporter_id is not null then
    if new.owner_id is null or new.owner_id = new.reporter_id then raise exception 'cannot_report'; end if;
    perform pg_advisory_xact_lock(hashtextextended('report:' || new.reporter_id, 0));
    if (select count(*) from public.reports
        where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 10 then
      raise exception 'too_many_reports';
    end if;
  end if;
  return new;
end $$;

-- Inzeráty -----------------------------------------------------------------------
-- Kdo smaže inzerát nahlášený třemi lidmi (nebo mu ho smaže správce), 30 dní nepřidá nový.
-- Nahlášení „neaktuální“ se nepočítá. Správce omezení zruší smazáním řádků v reports.
create or replace function public.listing_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    perform pg_advisory_xact_lock(hashtextextended('listing:' || new.owner_id, 0));
    if (select count(*) from public.listings where owner_id = new.owner_id) >= 10 then
      raise exception 'too_many_listings';
    end if;
    if (select count(distinct reporter_id) from public.reports
        where owner_id = new.owner_id and listing_id is null and reason <> 'neaktualni'
          and created_at > now() - interval '30 days') >= 3 then
      raise exception 'under_review';
    end if;
  else
    new.id := old.id;
    new.created_at := old.created_at;
    new.owner_id := old.owner_id;
  end if;
  new.expires_at := now() + interval '60 days';
  return new;
end $$;
create index if not exists reports_owner on public.reports (owner_id);
