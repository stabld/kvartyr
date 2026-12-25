-- Kvartýr: tabulky, pravidla přístupu (RLS) a funkce.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  school text not null default '' check (char_length(school) <= 60),
  hab smallint[] not null default '{1,1,1,0,1}'
    check (cardinality(hab) = 5 and hab <@ '{0,1,2}'::smallint[]),
  created_at timestamptz not null default now()
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('byty', 'lide')),
  area text not null check (char_length(area) between 1 and 40),
  rent int not null check (rent between 0 and 100000),
  fees int not null default 0 check (fees between 0 and 100000),
  dep int not null default 0 check (dep between 0 and 500000),
  m2 int check (m2 between 1 and 200),
  mates int check (mates between 0 and 20),
  available_from date not null,
  title text not null default '' check (char_length(title) <= 70),
  description text not null default '' check (char_length(description) <= 800),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  age int check (age between 18 and 99),
  school text not null default '' check (char_length(school) <= 60),
  hab smallint[] not null
    check (cardinality(hab) = 5 and hab <@ '{0,1,2}'::smallint[]),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 days',
  check (kind <> 'byty' or (m2 is not null and mates is not null and char_length(btrim(title)) > 0)),
  check (kind <> 'lide' or age is not null)
);
create index on public.listings (kind, expires_at);
create index on public.listings (owner_id);

create table public.saved (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  primary key (user_id, listing_id)
);

-- Konverzace přežije smazání inzerátu, proto si drží jeho název.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings (id) on delete set null,
  title text not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  seeker_id uuid not null references auth.users (id) on delete cascade,
  owner_read_at timestamptz not null default 'epoch',
  seeker_read_at timestamptz not null default 'epoch',
  created_at timestamptz not null default now(),
  unique (listing_id, seeker_id),
  check (owner_id <> seeker_id)
);
create index on public.conversations (owner_id);
create index on public.conversations (seeker_id);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, id);
create index on public.messages (sender_id, created_at);

create table public.blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  primary key (blocker_id, blocked_id)
);

-- Nahlášení čte jen správce v administraci databáze.
create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid default auth.uid() references auth.users (id) on delete set null,
  listing_id uuid references public.listings (id) on delete set null,
  owner_id uuid,
  reason text not null check (reason in ('podvod', 'nevhodne', 'neaktualni')),
  created_at timestamptz not null default now(),
  unique (reporter_id, listing_id)
);

-- Triggery ------------------------------------------------------------------

-- Hodnoty, které nesmí určovat klient. Úprava inzerátu ho zároveň prodlouží o 60 dní.
create function public.listing_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    if (select count(*) from public.listings where owner_id = new.owner_id) >= 10 then
      raise exception 'too_many_listings';
    end if;
  else
    new.created_at := old.created_at;
    new.owner_id := old.owner_id;
  end if;
  new.expires_at := now() + interval '60 days';
  return new;
end $$;
create trigger listing_guard before insert or update on public.listings
  for each row execute function public.listing_guard();

create function public.message_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  if (select count(*) from public.messages
      where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too_fast';
  end if;
  return new;
end $$;
create trigger message_guard before insert on public.messages
  for each row execute function public.message_guard();

create function public.report_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  new.owner_id := (select owner_id from public.listings where id = new.listing_id);
  return new;
end $$;
create trigger report_guard before insert on public.reports
  for each row execute function public.report_guard();

-- Funkce --------------------------------------------------------------------

-- Smí přihlášený člověk psát do konverzace? Patří mu a nikdo z dvojice druhého nezablokoval.
create function public.can_write(p_conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation and auth.uid() in (c.owner_id, c.seeker_id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id, b.blocked_id) in ((c.owner_id, c.seeker_id), (c.seeker_id, c.owner_id))
      )
  );
$$;

create function public.open_conversation(p_listing uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  l public.listings;
  cid uuid;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select id into cid from public.conversations where listing_id = p_listing and seeker_id = me;
  if cid is not null then return cid; end if;
  select * into l from public.listings where id = p_listing and expires_at > now();
  if l.id is null then raise exception 'listing_gone'; end if;
  if l.owner_id = me then raise exception 'own_listing'; end if;
  if exists (select 1 from public.blocks b
             where (b.blocker_id, b.blocked_id) in ((l.owner_id, me), (me, l.owner_id))) then
    raise exception 'blocked';
  end if;
  if (select count(*) from public.conversations
      where seeker_id = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too_fast';
  end if;
  insert into public.conversations (listing_id, title, owner_id, seeker_id)
  values (l.id, case when l.kind = 'byty' then l.title else 'Hledá bydlení: ' || l.name end, l.owner_id, me)
  on conflict (listing_id, seeker_id) do update set title = excluded.title
  returning id into cid;
  return cid;
end $$;

create function public.mark_read(p_conversation uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversations set
    owner_read_at = case when owner_id = auth.uid() then now() else owner_read_at end,
    seeker_read_at = case when seeker_id = auth.uid() then now() else seeker_read_at end
  where id = p_conversation and auth.uid() in (owner_id, seeker_id);
$$;

-- Přehled konverzací. Prázdné se neukazují.
create function public.inbox()
returns table (id uuid, listing_id uuid, title text, partner_id uuid, partner_name text,
               last_body text, last_mine boolean, last_at timestamptz, unread boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.listing_id, c.title, p.partner, coalesce(nullif(pr.name, ''), 'Uživatel'),
         m.body, m.sender_id = auth.uid(), m.created_at,
         m.sender_id <> auth.uid()
           and m.created_at > case when c.owner_id = auth.uid() then c.owner_read_at else c.seeker_read_at end
  from public.conversations c
  cross join lateral (select case when c.owner_id = auth.uid() then c.seeker_id else c.owner_id end as partner) p
  cross join lateral (select * from public.messages x where x.conversation_id = c.id order by x.id desc limit 1) m
  left join public.profiles pr on pr.id = p.partner
  order by m.id desc;
$$;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Pravidla přístupu -----------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.saved enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

create policy "vlastni profil a protistrana v chatu" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or exists (
    select 1 from public.conversations c
    where (c.owner_id = profiles.id and c.seeker_id = (select auth.uid()))
       or (c.seeker_id = profiles.id and c.owner_id = (select auth.uid()))));
create policy "zalozit vlastni profil" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "upravit vlastni profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Pokoje vidí každý, lidi hledající bydlení jen přihlášení.
create policy "pokoje verejne" on public.listings for select to anon
  using (kind = 'byty' and expires_at > now());
create policy "inzeraty pro prihlasene" on public.listings for select to authenticated
  using (expires_at > now() or owner_id = (select auth.uid()));
create policy "pridat vlastni inzerat" on public.listings for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "upravit vlastni inzerat" on public.listings for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "smazat vlastni inzerat" on public.listings for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "vlastni ulozene" on public.saved for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "vlastni konverzace" on public.conversations for select to authenticated
  using ((select auth.uid()) in (owner_id, seeker_id));

create policy "cist vlastni zpravy" on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id));
create policy "psat do vlastni konverzace" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.can_write(conversation_id));

create policy "vlastni blokovani" on public.blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

create policy "nahlasit" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

-- Oprávnění: nic automaticky, jen to, co aplikace používá.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on public.listings to anon;
grant select, insert, update, delete on public.listings to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.saved to authenticated;
grant select on public.conversations to authenticated;
grant select on public.messages to authenticated;
grant insert (conversation_id, body) on public.messages to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant insert (listing_id, reason) on public.reports to authenticated;
grant execute on function public.can_write(uuid), public.open_conversation(uuid), public.mark_read(uuid),
  public.inbox(), public.delete_account() to authenticated;
