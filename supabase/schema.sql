-- Viva database schema + permissions (Row Level Security).
-- Paste into Supabase → SQL Editor → Run.
--
-- Rule of thumb:
--   * the app (anon key) can only do what the policies below allow
--   * scores are written ONLY by our backend function (service role), never by the phone,
--     so a student can't fake a result. The same score + transcript hash goes on Solana.

create type user_role as enum ('student', 'teacher', 'admin');

-- ---------- tables ----------
create table schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  wallet text,                       -- school admin's Solana wallet (on-chain authority)
  onchain_address text,              -- School account (PDA) on Solana
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  role user_role not null default 'student',
  school_id uuid references schools,
  wallet text unique,
  created_at timestamptz default now()
);

create table classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools on delete cascade,
  teacher_id uuid not null references profiles,
  name text not null,                -- e.g. "SS2 Gold · Biology"
  join_code text unique not null default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz default now()
);

create table class_members (
  class_id uuid references classes on delete cascade,
  student_id uuid references profiles on delete cascade,
  joined_at timestamptz default now(),
  primary key (class_id, student_id)
);

create table vivas (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  teacher_id uuid not null references profiles,
  title text not null,
  minutes int not null default 5,
  pass_mark int not null default 70,
  reward_usdc numeric(10,2) default 0,
  source_urls text[] default '{}',
  material text,                     -- course text extracted by Firecrawl
  topics jsonb default '[]',
  marking_guide jsonb default '[]',
  due_at timestamptz,
  onchain_address text,              -- Viva account (PDA) holding the reward pool
  created_at timestamptz default now()
);

create table viva_attempts (
  id uuid primary key default gen_random_uuid(),
  viva_id uuid not null references vivas on delete cascade,
  student_id uuid not null references profiles,
  conversation_id text,              -- ElevenLabs conversation id
  transcript jsonb,
  transcript_hash text,              -- sha256 of transcript, also stored on Solana
  score int,
  breakdown jsonb,
  feedback text,
  status text not null default 'in_progress', -- in_progress | graded | needs_review | overridden
  onchain_tx text,
  reward_claimed boolean default false,
  created_at timestamptz default now()
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  sender_id uuid not null references profiles,
  recipient_id uuid references profiles,   -- set = private "Ask teacher" message
  body text not null,
  file_url text,
  created_at timestamptz default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  title text not null,
  kind text default 'class',               -- class | viva | study_group
  starts_at timestamptz not null,
  viva_id uuid references vivas
);

-- ---------- helper functions ----------
create or replace function my_role() returns user_role
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;

create or replace function my_school() returns uuid
language sql stable security definer set search_path = public as
$$ select school_id from profiles where id = auth.uid() $$;

create or replace function in_class(c uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from class_members where class_id = c and student_id = auth.uid())
       or exists (select 1 from classes where id = c and teacher_id = auth.uid()) $$;

create or replace function teaches(c uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from classes where id = c and teacher_id = auth.uid()) $$;

-- ---------- row level security ----------
alter table schools enable row level security;
alter table profiles enable row level security;
alter table classes enable row level security;
alter table class_members enable row level security;
alter table vivas enable row level security;
alter table viva_attempts enable row level security;
alter table messages enable row level security;
alter table events enable row level security;

-- schools: members read; only the admin updates
create policy "school members read" on schools for select using (id = my_school());
create policy "admin updates school" on schools for update using (id = my_school() and my_role() = 'admin');

-- profiles: see people in your school; edit your own name/wallet (role changes go through admin)
create policy "read same school" on profiles for select using (school_id = my_school() or id = auth.uid());
create policy "update own profile" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = my_role());
create policy "insert own profile" on profiles for insert with check (id = auth.uid() and role = 'student');
create policy "admin manages staff roles" on profiles for update using (school_id = my_school() and my_role() = 'admin');

-- classes
create policy "read my classes" on classes for select using (in_class(id) or (school_id = my_school() and my_role() = 'admin'));
create policy "teachers create classes" on classes for insert with check (teacher_id = auth.uid() and my_role() in ('teacher', 'admin') and school_id = my_school());

-- class members: students join themselves; teacher sees roster
create policy "join a class" on class_members for insert with check (student_id = auth.uid());
create policy "read roster" on class_members for select using (student_id = auth.uid() or teaches(class_id));

-- vivas: class reads; only the class teacher writes
create policy "class reads vivas" on vivas for select using (in_class(class_id));
create policy "teacher writes vivas" on vivas for all using (teaches(class_id)) with check (teaches(class_id) and teacher_id = auth.uid());

-- attempts: student sees own, teacher sees class. NO insert/update policy for students:
-- the grading Edge Function uses the service role key, which bypasses RLS.
create policy "student reads own attempts" on viva_attempts for select using (student_id = auth.uid());
create policy "teacher reads class attempts" on viva_attempts for select
  using (exists (select 1 from vivas v where v.id = viva_id and teaches(v.class_id)));
create policy "teacher overrides" on viva_attempts for update
  using (exists (select 1 from vivas v where v.id = viva_id and teaches(v.class_id)));

-- messages: class chat visible to the class; private ones only to sender + recipient
create policy "read chat" on messages for select using (
  in_class(class_id) and (recipient_id is null or sender_id = auth.uid() or recipient_id = auth.uid())
);
create policy "send chat" on messages for insert with check (sender_id = auth.uid() and in_class(class_id));

-- events
create policy "class reads events" on events for select using (in_class(class_id));
create policy "teacher writes events" on events for all using (teaches(class_id)) with check (teaches(class_id));

-- realtime for chat
alter publication supabase_realtime add table messages;
