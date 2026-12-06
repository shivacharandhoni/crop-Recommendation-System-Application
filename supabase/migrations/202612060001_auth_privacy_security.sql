-- Harden user-owned records and establish a verified-account deletion request flow.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
create or replace function private.is_verified_user()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false)
  );
$$;
revoke all on function private.is_verified_user() from public, anon;
grant execute on function private.is_verified_user() to authenticated;

alter table public.conversations
  add column if not exists user_id uuid references auth.users(id) on delete cascade default auth.uid();
create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

drop policy if exists "Anyone can view conversations" on public.conversations;
drop policy if exists "Anyone can create conversations" on public.conversations;
drop policy if exists "Anyone can update conversations" on public.conversations;
drop policy if exists "Anyone can delete conversations" on public.conversations;
create policy "Users read their own conversations" on public.conversations
  for select to authenticated using (private.is_verified_user() and user_id = (select auth.uid()));
create policy "Users create their own conversations" on public.conversations
  for insert to authenticated with check (private.is_verified_user() and user_id = (select auth.uid()));
create policy "Users update their own conversations" on public.conversations
  for update to authenticated using (private.is_verified_user() and user_id = (select auth.uid())) with check (private.is_verified_user() and user_id = (select auth.uid()));
create policy "Users delete their own conversations" on public.conversations
  for delete to authenticated using (private.is_verified_user() and user_id = (select auth.uid()));
revoke all on public.conversations from anon;
grant select, insert, update, delete on public.conversations to authenticated;

drop policy if exists "Anyone can view messages" on public.messages;
drop policy if exists "Anyone can create messages" on public.messages;
create policy "Users read messages in their conversations" on public.messages
  for select to authenticated using (private.is_verified_user() and exists (
    select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())
  ));
create policy "Users add messages to their conversations" on public.messages
  for insert to authenticated with check (private.is_verified_user() and exists (
    select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())
  ));
create policy "Users delete messages in their conversations" on public.messages
  for delete to authenticated using (private.is_verified_user() and exists (
    select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())
  ));
revoke all on public.messages from anon;
grant select, insert, delete on public.messages to authenticated;

-- Old anonymous sessions are not accepted for new cloud writes. Only verified
-- authenticated users can use the farm events table going forward.
drop policy if exists "Users can read their farm workspace events" on public.farm_workspace_events;
drop policy if exists "Users can append their farm workspace events" on public.farm_workspace_events;
drop policy if exists "Users can delete their farm workspace events" on public.farm_workspace_events;
create policy "Verified users read their own farm events" on public.farm_workspace_events
  for select to authenticated using (private.is_verified_user() and user_id = (select auth.uid()));
create policy "Verified users append their own farm events" on public.farm_workspace_events
  for insert to authenticated with check (private.is_verified_user() and user_id = (select auth.uid()));
create policy "Verified users delete their own farm events" on public.farm_workspace_events
  for delete to authenticated using (private.is_verified_user() and user_id = (select auth.uid()));
revoke all on public.farm_workspace_events from anon;
grant select, insert, delete on public.farm_workspace_events to authenticated;

create table if not exists private.farm_write_windows (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  write_count integer not null check (write_count >= 0)
);
alter table private.farm_write_windows enable row level security;
revoke all on private.farm_write_windows from public, anon, authenticated;

create or replace function private.limit_farm_event_writes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
declare
  actor_id uuid;
  current_count integer;
begin
  actor_id := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  insert into private.farm_write_windows as w (user_id, window_started_at, write_count)
  values (actor_id, now(), 1)
  on conflict (user_id) do update set
    window_started_at = case when w.window_started_at <= now() - interval '1 minute' then now() else w.window_started_at end,
    write_count = case when w.window_started_at <= now() - interval '1 minute' then 1 else w.write_count + 1 end
  returning write_count into current_count;
  if current_count > 120 then
    raise exception 'Write limit reached. Please wait and try again.' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.limit_farm_event_writes() from public, anon, authenticated;
drop trigger if exists farm_workspace_event_write_limit on public.farm_workspace_events;
create trigger farm_workspace_event_write_limit
  before insert or delete on public.farm_workspace_events
  for each row execute function private.limit_farm_event_writes();

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'rejected'))
);
alter table public.account_deletion_requests enable row level security;
create index if not exists account_deletion_requests_owner_idx
  on public.account_deletion_requests (user_id, created_at desc);
create unique index if not exists account_deletion_requests_one_pending_per_user
  on public.account_deletion_requests (user_id) where status in ('pending', 'processing');
drop policy if exists "Users create their own deletion requests" on public.account_deletion_requests;
drop policy if exists "Users read their own deletion requests" on public.account_deletion_requests;
create policy "Users create their own deletion requests" on public.account_deletion_requests
  for insert to authenticated with check (private.is_verified_user() and user_id = (select auth.uid()));
create policy "Users read their own deletion requests" on public.account_deletion_requests
  for select to authenticated using (private.is_verified_user() and user_id = (select auth.uid()));
revoke all on public.account_deletion_requests from anon;
grant select, insert on public.account_deletion_requests to authenticated;

commit;
