-- SkillSwap assessment integrity migration
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once. Run it after 20261129_integration.sql.
--
-- What it does:
--   1. Locks down the assessment tables with row-level security. Members can
--      read only their own results; answer keys and the question pool are
--      readable only through the server (service role) or by admins.
--   2. Removes the policy that let any signed-in member insert their own
--      verification badge. Badges are now issued only by the server after a
--      server-graded pass.
--   3. Adds assessment_attempts: the server records when each attempt starts,
--      which questions it was given, and when it expires. This blocks timer
--      tampering, double submissions and parallel attempts.
--   4. Adds a stable bank_key to questions so the curated question bank can be
--      seeded idempotently, and allows a 'practical' assessment mode.

------------------------------------------------------------------------------
-- 1. Constraints the server code relies on
------------------------------------------------------------------------------

-- One assessment per skill, level and mode.
create unique index if not exists assessments_skill_level_mode_key
  on public.assessments (skill_id, level, mode);

-- One verification per member, skill and level (used by upsert on conflict).
create unique index if not exists verifications_user_skill_level_key
  on public.verifications (user_id, skill_id, level);

-- Allow both assessment modes. Any earlier check on "mode" is replaced by this one.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.assessments'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%mode%'
      and conname <> 'assessments_mode_allowed'
  loop
    execute format('alter table public.assessments drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.assessments drop constraint if exists assessments_mode_allowed;
alter table public.assessments add constraint assessments_mode_allowed
  check (mode in ('mcq', 'practical'));

-- Question review states. Any earlier check on "status" is replaced by this one.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.questions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
      and conname <> 'questions_status_allowed'
  loop
    execute format('alter table public.questions drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.questions drop constraint if exists questions_status_allowed;
alter table public.questions add constraint questions_status_allowed
  check (status in ('draft', 'pending', 'approved', 'rejected', 'retired'));

-- Stable identifier for questions that come from the curated bank (seed script).
alter table public.questions add column if not exists bank_key text;
create unique index if not exists questions_bank_key_key
  on public.questions (bank_key) where bank_key is not null;

------------------------------------------------------------------------------
-- 2. Server-held attempts
------------------------------------------------------------------------------
create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  question_ids uuid[] not null default '{}',
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'expired', 'failed')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  result_id uuid references public.assessment_results(id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at > started_at)
);

-- At most one open attempt per member and assessment. The database enforces
-- this, so two parallel "start" requests cannot both succeed.
create unique index if not exists assessment_attempts_one_open
  on public.assessment_attempts (user_id, assessment_id)
  where status = 'in_progress';

create index if not exists assessment_attempts_user_recent
  on public.assessment_attempts (user_id, assessment_id, started_at desc);

------------------------------------------------------------------------------
-- 3. Privileges
------------------------------------------------------------------------------
-- The integration migration granted signed-in members full table privileges
-- on every table. Members must never write assessment data or read answer keys
-- directly; the server does that with the service role.
revoke insert, update, delete on public.assessments          from authenticated;
revoke insert, update, delete on public.questions            from authenticated;
revoke all                    on public.answer_keys          from authenticated;
revoke all                    on public.question_answer_keys from authenticated;
revoke insert, update, delete on public.answers              from authenticated;
revoke insert, update, delete on public.assessment_answers   from authenticated;
revoke insert, update, delete on public.assessment_results   from authenticated;
revoke insert, update, delete on public.verifications        from authenticated;
revoke insert, update, delete on public.assessment_attempts  from authenticated;
grant  select                 on public.assessment_attempts  to authenticated;
grant  all                    on public.assessment_attempts  to service_role;

revoke all on public.answer_keys, public.question_answer_keys, public.questions,
  public.answers, public.assessment_answers, public.assessment_results,
  public.verifications, public.assessment_attempts, public.assessments from anon;

------------------------------------------------------------------------------
-- 4. Row-level security
------------------------------------------------------------------------------
alter table public.assessments          enable row level security;
alter table public.questions            enable row level security;
alter table public.answer_keys          enable row level security;
alter table public.question_answer_keys enable row level security;
alter table public.answers              enable row level security;
alter table public.assessment_answers   enable row level security;
alter table public.assessment_results   enable row level security;
alter table public.verifications        enable row level security;
alter table public.assessment_attempts  enable row level security;

-- assessments: published ones are visible to members; admins see all.
drop policy if exists "ss assessments read" on public.assessments;
create policy "ss assessments read" on public.assessments for select to authenticated
  using (status = 'published' or public.is_admin());

-- questions: only admins read the pool directly. Members receive the questions
-- of their own attempt from the server, without answers.
drop policy if exists "ss questions admin read" on public.questions;
create policy "ss questions admin read" on public.questions for select to authenticated
  using (public.is_admin());

-- answer keys: no member policy at all. (Privileges are revoked above too.)
drop policy if exists "ss answer keys none" on public.answer_keys;
drop policy if exists "ss question answer keys none" on public.question_answer_keys;

-- results: you see your own; admins see all.
drop policy if exists "ss results read own" on public.assessment_results;
create policy "ss results read own" on public.assessment_results for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- answers: you see the answers that belong to your own results.
drop policy if exists "ss answers read own" on public.answers;
create policy "ss answers read own" on public.answers for select to authenticated
  using (
    public.is_admin() or exists (
      select 1 from public.assessment_results r
      where r.id = result_id and r.user_id = auth.uid()
    )
  );

-- assessment_answers is not used by the app; keep it admin-only.
drop policy if exists "ss assessment answers admin" on public.assessment_answers;
create policy "ss assessment answers admin" on public.assessment_answers for select to authenticated
  using (public.is_admin());

-- attempts: you see your own; admins see all.
drop policy if exists "ss attempts read own" on public.assessment_attempts;
create policy "ss attempts read own" on public.assessment_attempts for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- verifications stay publicly readable to members (badges are shown on
-- profiles and in Explore), but members can no longer create them.
drop policy if exists "ss verifications insert own" on public.verifications;
drop policy if exists "ss verifications read" on public.verifications;
create policy "ss verifications read" on public.verifications for select to authenticated
  using (true);

------------------------------------------------------------------------------
-- 5. Check (optional): should list RLS = true for every table above.
------------------------------------------------------------------------------
-- select relname, relrowsecurity from pg_class
-- where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;
