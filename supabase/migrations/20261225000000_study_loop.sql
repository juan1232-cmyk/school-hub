-- Exam practice: mistakes to redo and mock exams. Only adds tables.

create table public.mistakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  reason text not null check (reason in ('blanco', 'no_sabia', 'cuentas', 'tiempo')),
  -- Small JPEG as a data URL (the app shrinks photos before sending them).
  photo text check (photo is null or (char_length(photo) <= 400000 and photo like 'data:image/jpeg;base64,%')),
  -- Times in a row it was redone well, days apart. Two closes it.
  streak smallint not null default 0 check (streak between 0 and 2),
  due_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mistakes_subject_fk foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete cascade
);

create index mistakes_user_due_idx on public.mistakes (user_id, due_on) where streak < 2;
create index mistakes_subject_idx on public.mistakes (subject_id);

create trigger mistakes_set_updated_at
  before update on public.mistakes
  for each row execute function public.set_updated_at();

create table public.mock_exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  exam_id uuid,
  problems smallint not null check (problems between 1 and 30),
  correct smallint not null check (correct >= 0),
  taken_at timestamptz not null default now(),
  constraint mock_exams_correct_max check (correct <= problems),
  constraint mock_exams_subject_fk foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete cascade,
  constraint mock_exams_exam_fk foreign key (exam_id, user_id)
    references public.items (id, user_id) on delete set null (exam_id)
);

create index mock_exams_user_taken_idx on public.mock_exams (user_id, taken_at);
create index mock_exams_exam_idx on public.mock_exams (exam_id);
create index mock_exams_subject_idx on public.mock_exams (subject_id);

alter table public.mistakes enable row level security;
alter table public.mock_exams enable row level security;
revoke all on public.mistakes, public.mock_exams from anon;
grant select, insert, update, delete on public.mistakes, public.mock_exams to authenticated;

create policy "mistakes: read own" on public.mistakes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "mistakes: insert own" on public.mistakes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mistakes: update own" on public.mistakes
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mistakes: delete own" on public.mistakes
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "mock_exams: read own" on public.mock_exams
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "mock_exams: insert own" on public.mock_exams
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mock_exams: update own" on public.mock_exams
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mock_exams: delete own" on public.mock_exams
  for delete to authenticated using ((select auth.uid()) = user_id);
