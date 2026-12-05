-- Mi Hub Escolar: initial schema
-- Every table is owned by one user (user_id) and protected by Row Level Security.
-- Cross-table references are composite (id, user_id) so a row can never point
-- at another user's data, even if someone guesses a uuid.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- subjects (asignaturas)
-- ---------------------------------------------------------------------------
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  short_name text check (short_name is null or char_length(short_name) <= 24),
  color text not null default '#9fbbe0' check (color ~ '^#[0-9a-fA-F]{6}$'),
  moodle_course_id bigint,
  -- Last course name seen in Moodle. When name = moodle_name the user has not
  -- renamed the subject, so sync may follow a rename made in Moodle.
  moodle_name text,
  teacher text check (teacher is null or char_length(teacher) <= 200),
  moodle_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subjects_id_user_unique unique (id, user_id),
  constraint subjects_user_moodle_course_unique unique (user_id, moodle_course_id)
);

create trigger subjects_set_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- items (examenes, entregas, cuestionarios, eventos, bloques de estudio)
-- ---------------------------------------------------------------------------
create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null default 'manual' check (source in ('moodle', 'manual', 'planner')),
  external_id text,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  type text not null check (type in ('exam', 'assignment', 'quiz', 'event', 'study_block')),
  subject_id uuid,
  start_at timestamptz,
  end_at timestamptz,
  all_day boolean not null default false,
  description text check (description is null or char_length(description) <= 5000),
  url text check (url is null or char_length(url) <= 2000),
  status text not null default 'pendiente' check (status in ('pendiente', 'entregada', 'hecha')),
  -- When true, sync never overwrites title/type/subject/status/time.
  user_edited boolean not null default false,
  parent_item_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint items_id_user_unique unique (id, user_id),
  constraint items_source_external_unique unique (user_id, source, external_id),
  constraint items_moodle_requires_external check (source <> 'moodle' or external_id is not null),
  constraint items_end_after_start check (end_at is null or (start_at is not null and end_at >= start_at)),
  constraint items_subject_fk foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete set null (subject_id),
  constraint items_parent_fk foreign key (parent_item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

create index items_user_start_idx on public.items (user_id, start_at);
create index items_user_type_status_idx on public.items (user_id, type, status);
create index items_subject_idx on public.items (subject_id);
create index items_parent_idx on public.items (parent_item_id);

create trigger items_set_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- grades (notas)
-- ---------------------------------------------------------------------------
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  score numeric(8, 3) not null check (score >= 0),
  max_score numeric(8, 3) not null default 10 check (max_score > 0),
  weight numeric(8, 3) not null default 1 check (weight >= 0),
  graded_at timestamptz,
  source text not null default 'manual' check (source in ('moodle', 'manual')),
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint grades_source_external_unique unique (user_id, source, external_id),
  constraint grades_moodle_requires_external check (source <> 'moodle' or external_id is not null),
  constraint grades_subject_fk foreign key (subject_id, user_id)
    references public.subjects (id, user_id) on delete cascade
);

create index grades_subject_idx on public.grades (subject_id);

create trigger grades_set_updated_at
  before update on public.grades
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- moodle_connection (one per user). Written only by the server (service role).
-- ---------------------------------------------------------------------------
create table public.moodle_connection (
  user_id uuid primary key references auth.users (id) on delete cascade,
  base_url text not null,
  token_encrypted text not null,
  moodle_user_id bigint,
  site_name text,
  last_sync_at timestamptz,
  last_error text,
  needs_reconnect boolean not null default false,
  sync_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger moodle_connection_set_updated_at
  before update on public.moodle_connection
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- settings (one per user)
-- ---------------------------------------------------------------------------
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  study_prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(study_prefs) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.subjects enable row level security;
alter table public.items enable row level security;
alter table public.grades enable row level security;
alter table public.moodle_connection enable row level security;
alter table public.settings enable row level security;

-- Nobody uses these tables without logging in.
revoke all on public.subjects, public.items, public.grades, public.moodle_connection, public.settings from anon;

-- subjects
create policy "subjects: read own" on public.subjects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "subjects: insert own" on public.subjects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "subjects: update own" on public.subjects
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "subjects: delete own" on public.subjects
  for delete to authenticated using ((select auth.uid()) = user_id);

-- items
create policy "items: read own" on public.items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "items: insert own" on public.items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "items: update own" on public.items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "items: delete own" on public.items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- grades
create policy "grades: read own" on public.grades
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "grades: insert own" on public.grades
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "grades: update own" on public.grades
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "grades: delete own" on public.grades
  for delete to authenticated using ((select auth.uid()) = user_id);

-- settings
create policy "settings: read own" on public.settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "settings: insert own" on public.settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "settings: update own" on public.settings
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- moodle_connection: the signed-in user may read the status columns of their own
-- row, but never the encrypted token. All writes go through the server.
revoke all on public.moodle_connection from authenticated;
grant select (
  user_id, base_url, moodle_user_id, site_name, last_sync_at, last_error,
  needs_reconnect, sync_started_at, created_at, updated_at
) on public.moodle_connection to authenticated;

create policy "moodle_connection: read own status" on public.moodle_connection
  for select to authenticated using ((select auth.uid()) = user_id);
