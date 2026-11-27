-- Phase 1: voice exams. Run AFTER schema.sql (Supabase → SQL Editor → paste → Run).
-- Safe to run more than once.

-- ---------- columns ----------
alter table vivas add column if not exists question_count int not null default 4;

alter table viva_attempts add column if not exists started_at timestamptz default now();
alter table viva_attempts add column if not exists ended_at timestamptz;
-- Raw anti-cheat signals sent by the app (answer latency, app backgrounding, …)
alter table viva_attempts add column if not exists signals jsonb;
-- Set by the server from the signals. A teacher looks at it — it NEVER fails a student by itself.
alter table viva_attempts add column if not exists needs_review boolean not null default false;
alter table viva_attempts add column if not exists review_reasons text[] not null default '{}';
-- status values now: in_progress | abandoned | submitted | graded | overridden

-- ---------- joining a class ----------
-- Students join with the class code. This function (not a table policy) does it, so a student
-- can't add themselves to an arbitrary class id or pick an arbitrary school.
drop policy if exists "join a class" on class_members;

create or replace function join_class(code text, display_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c classes%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select * into c from classes where join_code = upper(trim(code));
  if not found then
    raise exception 'no class with code %', code;
  end if;

  insert into profiles (id, full_name, role, school_id)
  values (auth.uid(), coalesce(nullif(trim(display_name), ''), 'Student'), 'student', c.school_id)
  on conflict (id) do update
    set school_id = coalesce(profiles.school_id, excluded.school_id);

  insert into class_members (class_id, student_id)
  values (c.id, auth.uid())
  on conflict do nothing;

  return c.id;
end $$;

revoke all on function join_class(text, text) from public, anon;
grant execute on function join_class(text, text) to authenticated;

-- ---------- demo data ----------
-- 1. Supabase → Authentication → Users → "Add user" → email teacher@viva.demo, any password,
--    tick "Auto confirm". 2. Then run this file. It creates a school, a class with join code
--    DEMO01 and a Biology viva, all owned by that teacher.
do $$
declare
  t uuid;
  s uuid;
  c uuid;
begin
  select id into t from auth.users where email = 'teacher@viva.demo';
  if t is null then
    raise notice 'Create the user teacher@viva.demo first, then run this file again to seed demo data.';
    return;
  end if;

  select id into s from schools where name = 'Greenfield College';
  if s is null then
    insert into schools (name) values ('Greenfield College') returning id into s;
  end if;

  insert into profiles (id, full_name, role, school_id)
  values (t, 'Mrs Bello', 'teacher', s)
  on conflict (id) do update set role = 'teacher', school_id = s;

  select id into c from classes where join_code = 'DEMO01';
  if c is null then
    insert into classes (school_id, teacher_id, name, join_code)
    values (s, t, 'SS2 Gold · Biology', 'DEMO01') returning id into c;
  end if;

  if not exists (select 1 from vivas where class_id = c) then
    insert into vivas (class_id, teacher_id, title, minutes, pass_mark, reward_usdc, question_count, topics, material)
    values (
      c, t, 'Biology 201 · Cellular respiration', 5, 70, 5, 4,
      '["Glycolysis", "Krebs cycle", "Electron transport chain", "ATP yield"]',
      $m$Cellular respiration releases energy from glucose and stores it as ATP.

Glycolysis happens in the cytoplasm and does not need oxygen. One glucose (6 carbons) is split into two pyruvate molecules (3 carbons each). It uses 2 ATP and makes 4 ATP, a net gain of 2 ATP, and produces 2 NADH.

Link reaction: in the mitochondrial matrix each pyruvate is converted to acetyl-CoA, releasing CO2 and making NADH.

Krebs cycle (citric acid cycle): in the mitochondrial matrix. Acetyl-CoA joins oxaloacetate to form citrate. Per glucose (two turns) the cycle makes 2 ATP, 6 NADH, 2 FADH2 and releases 4 CO2. Oxaloacetate is regenerated so the cycle can continue.

Electron transport chain: on the inner mitochondrial membrane. NADH and FADH2 donate electrons, which pass along protein complexes. The energy pumps H+ ions into the intermembrane space, creating a gradient. H+ flows back through ATP synthase, which makes ATP (oxidative phosphorylation, chemiosmosis). Oxygen is the final electron acceptor and combines with electrons and H+ to form water. Without oxygen the chain stops, NADH cannot be recycled, and the Krebs cycle also stops.

ATP yield: roughly 30–32 ATP per glucose in total, most of it from oxidative phosphorylation.

Anaerobic respiration: without oxygen, cells rely on glycolysis only. In animals pyruvate becomes lactate; in yeast it becomes ethanol and CO2. This regenerates NAD+ so glycolysis can continue, but yields only 2 ATP per glucose.$m$
    );
  end if;
end $$;
