-- Fotky pokojů, správa nahlášených inzerátů.

-- Správce --------------------------------------------------------------------
create table public.admins (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
-- Správcem se stane provozovatel, pokud je v databázi zatím jen jeho účet. Jinak ho přidejte ručně.
insert into public.admins select id from auth.users where (select count(*) from auth.users) = 1;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Inzerát se třemi nahlášeními se skryje, dokud ho správce neposoudí.
create index on public.reports (listing_id);
create function public.listing_ok(p_listing uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 3 from public.reports where listing_id = p_listing;
$$;

alter policy "pokoje verejne" on public.listings
  using (kind = 'byty' and expires_at > now() and public.listing_ok(id));
alter policy "inzeraty pro prihlasene" on public.listings
  using (owner_id = (select auth.uid()) or (select public.is_admin()) or (expires_at > now() and public.listing_ok(id)));
alter policy "smazat vlastni inzerat" on public.listings
  using (owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "spravce cte nahlaseni" on public.reports for select to authenticated using ((select public.is_admin()));
create policy "spravce maze nahlaseni" on public.reports for delete to authenticated using ((select public.is_admin()));
grant select, delete on public.reports to authenticated;

-- Fotky ------------------------------------------------------------------------
create function public.photos_ok(p_owner uuid, p_photos text[]) returns boolean
language sql immutable set search_path = '' as $$
  select cardinality(p_photos) <= 5
    and not exists (select 1 from unnest(p_photos) p
                    where p is null or p !~ ('^' || p_owner || '/[0-9a-f-]{36}\.jpg$'));
$$;
alter table public.listings add column photos text[] not null default '{}',
  add constraint listings_photos_ok check (public.photos_ok(owner_id, photos));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotky', 'fotky', true, 1500000, '{image/jpeg}');

create function public.photo_quota_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 60 from storage.objects
  where bucket_id = 'fotky' and split_part(name, '/', 1) = auth.uid()::text;
$$;

create policy "fotky: nahrat do vlastni slozky" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotky' and name ~ ('^' || (select auth.uid()) || '/[0-9a-f-]{36}\.jpg$') and public.photo_quota_ok());
create policy "fotky: vypsat vlastni" on storage.objects for select to authenticated
  using (bucket_id = 'fotky' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));
create policy "fotky: smazat vlastni" on storage.objects for delete to authenticated
  using (bucket_id = 'fotky' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));

revoke execute on function public.is_admin(), public.listing_ok(uuid), public.photo_quota_ok(),
  public.photos_ok(uuid, text[]) from public, anon, authenticated;
grant execute on function public.listing_ok(uuid) to anon, authenticated;
grant execute on function public.is_admin(), public.photo_quota_ok(), public.photos_ok(uuid, text[]) to authenticated;
