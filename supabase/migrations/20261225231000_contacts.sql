-- Kontakt přes sociální sítě místo chatu.
-- Ukládá se jen jméno účtu, odkaz skládá aplikace, takže nejde podvrhnout cizí adresu.
create table public.contacts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  instagram text not null default '' check (instagram ~ '^[A-Za-z0-9._]{0,30}$'),
  facebook text not null default '' check (facebook ~ '^((share/)?[A-Za-z0-9.]{3,60})?$')
);
alter table public.contacts enable row level security;

create policy "kontakt vlastni nebo z platneho inzeratu" on public.contacts for select to authenticated
  using (user_id = (select auth.uid()) or exists (
    select 1 from public.listings l where l.owner_id = contacts.user_id and l.expires_at > now()));
create policy "pridat vlastni kontakt" on public.contacts for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "upravit vlastni kontakt" on public.contacts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.contacts from anon, authenticated;
grant select, insert, update on public.contacts to authenticated;

-- Chat aplikace nepoužívá. Tabulky zůstávají, jen k nim nikdo z webu nemá přístup.
alter policy "vlastni profil a protistrana v chatu" on public.profiles using (id = (select auth.uid()));
alter policy "vlastni profil a protistrana v chatu" on public.profiles rename to "vlastni profil";
revoke all on public.conversations, public.messages, public.blocks from authenticated;
revoke insert (conversation_id, body) on public.messages from authenticated;
revoke execute on function public.can_write(uuid), public.open_conversation(uuid), public.mark_read(uuid),
  public.inbox() from authenticated;
