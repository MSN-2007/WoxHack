-- PrepPulse Initial Schema Migration
-- Includes tables, indexes, RLS policies, auth trigger, and Storage bucket policies.

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  target_role text default 'Software Engineer Intern',
  created_at timestamptz default now()
);

-- 2. Uploaded Resumes
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  file_name text not null,
  storage_path text,
  raw_text text not null,
  extracted_projects jsonb default '[]'::jsonb,
  extracted_skills jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

-- 3. Interview Sessions (ATS + Plan + Final Report)
create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  resume_id uuid references public.resumes(id) on delete set null,
  target_role text not null,
  jd_text text not null,
  round_type text not null check (round_type in ('Technical', 'Behavioral', 'Mixed')),
  scope text not null default 'combined' check (scope in ('combined', 'single')),
  ats_score int not null default 0,
  matched_keywords jsonb default '[]'::jsonb,
  missing_keywords jsonb default '[]'::jsonb,
  topic_queue jsonb default '[]'::jsonb,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed')),
  peak_difficulty int default 2,
  overall_score int,
  verdict text,
  rubric_scores jsonb default '{}'::jsonb,
  critiques jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  completed_at timestamptz
);

-- 4. Turn-by-Turn Transcript & Secret Check Log
create table if not exists public.interview_turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  turn_index int not null,
  topic_title text not null,
  ai_question text not null,
  candidate_answer text not null,
  answer_quality text check (answer_quality in ('Strong', 'Vague', 'Stuck')),
  router_action text check (router_action in ('PROBE_DEEPER', 'SCALE_UP', 'PIVOT_TOPIC')),
  router_reason text,
  difficulty_level int not null default 2,
  probe_count int not null default 0,
  created_at timestamptz default now()
);

-- 5. Long-Term Cross-Session Candidate Memory
create table if not exists public.candidate_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  skill_or_topic text not null,
  mastery_score int not null default 50,
  times_tested int not null default 1,
  is_recurring_gap boolean not null default false,
  last_feedback text,
  updated_at timestamptz default now(),
  unique (user_id, skill_or_topic)
);

-- 6. Prioritized Prep Plan Tasks (Synced to Dashboard & Report)
create table if not exists public.prep_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.interview_sessions(id) on delete cascade,
  priority text not null check (priority in ('High', 'Medium', 'Low')),
  title text not null,
  description text not null,
  is_completed boolean not null default false,
  created_at timestamptz default now()
);

-- Indexes for fast dashboard & foreign-key queries
create index if not exists idx_resumes_user on public.resumes(user_id, created_at desc);
create index if not exists idx_sessions_user_created on public.interview_sessions(user_id, created_at desc);
create index if not exists idx_sessions_resume_id on public.interview_sessions(resume_id);
create index if not exists idx_turns_session on public.interview_turns(session_id, turn_index);
create index if not exists idx_memory_user on public.candidate_memory(user_id, mastery_score asc);
create index if not exists idx_prep_user on public.prep_tasks(user_id, is_completed);
create index if not exists idx_prep_session on public.prep_tasks(session_id);

-- Enable Row-Level Security on all exposed tables
alter table public.profiles enable row level security;
alter table public.resumes enable row level security;
alter table public.interview_sessions enable row level security;
alter table public.interview_turns enable row level security;
alter table public.candidate_memory enable row level security;
alter table public.prep_tasks enable row level security;

-- RLS Policies: profiles
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- RLS Policies: resumes
create policy "resumes_select_own" on public.resumes
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "resumes_insert_own" on public.resumes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "resumes_update_own" on public.resumes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "resumes_delete_own" on public.resumes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- RLS Policies: interview_sessions
create policy "sessions_select_own" on public.interview_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "sessions_insert_own" on public.interview_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "sessions_update_own" on public.interview_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "sessions_delete_own" on public.interview_sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- RLS Policies: interview_turns (scoped via parent session ownership)
create policy "turns_select_own" on public.interview_turns
  for select to authenticated
  using (
    exists (
      select 1 from public.interview_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
  );

create policy "turns_insert_own" on public.interview_turns
  for insert to authenticated
  with check (
    exists (
      select 1 from public.interview_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
  );

-- RLS Policies: candidate_memory
create policy "memory_select_own" on public.candidate_memory
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "memory_insert_own" on public.candidate_memory
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "memory_update_own" on public.candidate_memory
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- RLS Policies: prep_tasks
create policy "prep_tasks_select_own" on public.prep_tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "prep_tasks_insert_own" on public.prep_tasks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "prep_tasks_update_own" on public.prep_tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "prep_tasks_delete_own" on public.prep_tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Auto-create profile when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, target_role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1), 'Candidate'),
    'Software Engineer Intern'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Private storage bucket for uploaded PDFs
insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do nothing;

-- Storage RLS policies (INSERT + SELECT + UPDATE + DELETE for user-owned folder)
drop policy if exists "resumes_bucket_select_own" on storage.objects;
create policy "resumes_bucket_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "resumes_bucket_insert_own" on storage.objects;
create policy "resumes_bucket_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "resumes_bucket_update_own" on storage.objects;
create policy "resumes_bucket_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "resumes_bucket_delete_own" on storage.objects;
create policy "resumes_bucket_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
