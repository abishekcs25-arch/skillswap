-- SkillSwap integration migration (Abhay Samuel)
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once.
--
-- What it does:
--   1. Lets the server-side (service_role) key read and write the app tables.
--   2. Adds the reviews table (ratings and reviews).
--   3. Adds profile settings columns (discoverable, notification preferences).
--   4. Adds an is_admin() helper and row-level security policies so that
--      exchanges, sessions, messages and reviews work between real users.

------------------------------------------------------------------------------
-- 1. Grants
------------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

------------------------------------------------------------------------------
-- 2. Profile settings columns
------------------------------------------------------------------------------
alter table public.profiles add column if not exists is_discoverable boolean not null default true;
alter table public.profiles add column if not exists notification_prefs jsonb not null
  default '{"requests": true, "sessions": true, "messages": true, "assessments": true}'::jsonb;
alter table public.profiles alter column role set default 'member';
update public.profiles set role = 'member' where role is null;

------------------------------------------------------------------------------
-- 3. Reviews
------------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  exchange_request_id uuid not null references public.exchange_requests(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  skill_id text,
  rating int not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (exchange_request_id, reviewer_id),
  check (reviewer_id <> reviewee_id)
);
grant select, insert, update, delete on public.reviews to authenticated;
grant all on public.reviews to service_role;

-- One read marker per person per conversation.
create unique index if not exists conversation_reads_conv_user_key
  on public.conversation_reads (conversation_id, user_id);

------------------------------------------------------------------------------
-- 4. Helpers
------------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
grant execute on function public.is_admin() to authenticated;

-- Stop members from promoting themselves: only admins may change a role.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role before update on public.profiles
  for each row execute function public.guard_profile_role();

------------------------------------------------------------------------------
-- 5. Row-level security
------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_skills enable row level security;
alter table public.exchange_requests enable row level security;
alter table public.sessions enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.reviews enable row level security;
alter table public.verifications enable row level security;

-- profiles: signed-in users can see each other (needed for Explore and matching).
drop policy if exists "ss profiles read" on public.profiles;
create policy "ss profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "ss profiles insert own" on public.profiles;
create policy "ss profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "ss profiles update own or admin" on public.profiles;
create policy "ss profiles update own or admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
drop policy if exists "ss profiles delete admin" on public.profiles;
create policy "ss profiles delete admin" on public.profiles for delete to authenticated using (public.is_admin());

-- user_skills: everyone signed in can read; you manage your own.
drop policy if exists "ss skills read" on public.user_skills;
create policy "ss skills read" on public.user_skills for select to authenticated using (true);
drop policy if exists "ss skills write own" on public.user_skills;
create policy "ss skills write own" on public.user_skills for all to authenticated
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());

-- verifications: public badges.
drop policy if exists "ss verifications read" on public.verifications;
create policy "ss verifications read" on public.verifications for select to authenticated using (true);
drop policy if exists "ss verifications insert own" on public.verifications;
create policy "ss verifications insert own" on public.verifications for insert to authenticated with check (user_id = auth.uid());

-- exchange_requests: only the two people involved.
drop policy if exists "ss exchanges read" on public.exchange_requests;
create policy "ss exchanges read" on public.exchange_requests for select to authenticated
  using (requester_id = auth.uid() or recipient_id = auth.uid() or public.is_admin());
drop policy if exists "ss exchanges insert" on public.exchange_requests;
create policy "ss exchanges insert" on public.exchange_requests for insert to authenticated
  with check (requester_id = auth.uid() and recipient_id <> auth.uid());
drop policy if exists "ss exchanges update" on public.exchange_requests;
create policy "ss exchanges update" on public.exchange_requests for update to authenticated
  using (requester_id = auth.uid() or recipient_id = auth.uid())
  with check (requester_id = auth.uid() or recipient_id = auth.uid());

-- sessions: only teacher and learner.
drop policy if exists "ss sessions read" on public.sessions;
create policy "ss sessions read" on public.sessions for select to authenticated
  using (teacher_id = auth.uid() or learner_id = auth.uid() or public.is_admin());
drop policy if exists "ss sessions insert" on public.sessions;
create policy "ss sessions insert" on public.sessions for insert to authenticated
  with check (teacher_id = auth.uid() or learner_id = auth.uid());
drop policy if exists "ss sessions update" on public.sessions;
create policy "ss sessions update" on public.sessions for update to authenticated
  using (teacher_id = auth.uid() or learner_id = auth.uid())
  with check (teacher_id = auth.uid() or learner_id = auth.uid());

-- messages: sender and recipient only; you can only send as yourself.
drop policy if exists "ss messages read" on public.messages;
create policy "ss messages read" on public.messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists "ss messages insert" on public.messages;
create policy "ss messages insert" on public.messages for insert to authenticated
  with check (sender_id = auth.uid());

-- conversation_reads: your own read markers.
drop policy if exists "ss reads own" on public.conversation_reads;
create policy "ss reads own" on public.conversation_reads for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reviews: readable by everyone signed in; written by a participant of a completed exchange.
drop policy if exists "ss reviews read" on public.reviews;
create policy "ss reviews read" on public.reviews for select to authenticated using (true);
drop policy if exists "ss reviews insert" on public.reviews;
create policy "ss reviews insert" on public.reviews for insert to authenticated
  with check (
    reviewer_id = auth.uid()
    and exists (
      select 1 from public.exchange_requests e
      where e.id = exchange_request_id
        and e.status = 'completed'
        and ((e.requester_id = auth.uid() and e.recipient_id = reviewee_id)
          or (e.recipient_id = auth.uid() and e.requester_id = reviewee_id))
    )
  );
drop policy if exists "ss reviews update own" on public.reviews;
create policy "ss reviews update own" on public.reviews for update to authenticated
  using (reviewer_id = auth.uid()) with check (reviewer_id = auth.uid());
drop policy if exists "ss reviews delete own or admin" on public.reviews;
create policy "ss reviews delete own or admin" on public.reviews for delete to authenticated
  using (reviewer_id = auth.uid() or public.is_admin());

------------------------------------------------------------------------------
-- 6. Make yourself an admin (edit the email, then run this line on its own)
------------------------------------------------------------------------------
-- update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'your-email@example.com');
