begin;

-- Account profile and chat metadata are scoped to the authenticated Supabase user.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  country_code text not null default 'IN' check (country_code ~ '^[A-Z]{2}$'),
  preferred_language text not null default 'en'
    check (preferred_language in ('en','hi','te','hr','fr','de','it','es')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;
drop policy if exists "Users manage their own verified profile" on public.profiles;
create policy "Users manage their own verified profile" on public.profiles
  for all to authenticated
  using (private.is_verified_user() and user_id = (select auth.uid()))
  with check (private.is_verified_user() and user_id = (select auth.uid()));

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- Marks a disease-result message in a chat as AI-generated context, not a confirmed diagnosis.
alter table public.messages add column if not exists is_context boolean not null default false;
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

create or replace function public.touch_conversation_after_message()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.conversations set updated_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;
revoke all on function public.touch_conversation_after_message() from public, anon, authenticated;
drop trigger if exists touch_conversation_on_message on public.messages;
create trigger touch_conversation_on_message after insert on public.messages
  for each row execute function public.touch_conversation_after_message();

-- Per-user server-side AI request limits; the private counter cannot be read or edited by clients.
create table if not exists private.ai_request_windows (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_kind text not null check (request_kind in ('chat','disease')),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, request_kind)
);
alter table private.ai_request_windows enable row level security;
revoke all on private.ai_request_windows from public, anon, authenticated;

create or replace function public.consume_ai_request(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, auth, private
as $$
declare
  actor_id uuid := auth.uid();
  request_limit integer;
  current_count integer;
begin
  if p_kind not in ('chat', 'disease') then
    raise exception 'Invalid request kind' using errcode = '22023';
  end if;
  if actor_id is null or not private.is_verified_user() then
    raise exception 'Verified sign-in required' using errcode = '42501';
  end if;
  request_limit := case when p_kind = 'disease' then 5 else 20 end;
  insert into private.ai_request_windows as w (user_id, request_kind, window_started_at, request_count)
  values (actor_id, p_kind, now(), 1)
  on conflict (user_id, request_kind) do update set
    window_started_at = case when w.window_started_at <= now() - interval '1 minute' then now() else w.window_started_at end,
    request_count = case when w.window_started_at <= now() - interval '1 minute' then 1 else w.request_count + 1 end
  returning request_count into current_count;
  if current_count > request_limit then
    raise exception 'Rate limit reached. Please wait and try again.' using errcode = 'P0001';
  end if;
  return true;
end;
$$;
revoke all on function public.consume_ai_request(text) from public, anon;
grant execute on function public.consume_ai_request(text) to authenticated;

commit;
