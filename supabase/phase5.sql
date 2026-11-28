-- Phase 5: real onboarding (schools, teachers, classes, students). Run AFTER phase4.sql. Safe to run again.
--
--   school admin  → register_school(name, admin name)   → gets a TEACHER CODE for the school
--   teacher       → join_school(teacher code, name)      → becomes a teacher of that school
--   teacher       → create_class(class name)             → gets a CLASS CODE (classes.join_code)
--   student       → join_class(class code, name)         → joins the class (anonymous account is fine)
--
-- Everything goes through these functions (security definer) so nobody can pick their own role or school.

-- ---------- schools get a teacher code (only admins can read it) ----------
alter table schools add column if not exists teacher_code text;
update schools set teacher_code = upper(substr(md5(random()::text || id::text), 1, 8)) where teacher_code is null;
alter table schools alter column teacher_code set default upper(substr(md5(random()::text), 1, 8));
create unique index if not exists schools_teacher_code_key on schools (teacher_code);
alter table schools add column if not exists created_by uuid references profiles;

-- Students and teachers can read their school (name etc.) but NOT the teacher code.
revoke select on schools from anon, authenticated;
grant select (id, name, wallet, onchain_address, created_at, created_by) on schools to authenticated;

create or replace function is_anonymous_user() returns boolean
language sql stable as $$ select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) $$;

-- ---------- students: join a class with a code, using their own name ----------
create or replace function join_class(code text, display_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c classes%rowtype;
  n text := nullif(trim(display_name), '');
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from classes where join_code = upper(trim(code));
  if not found then raise exception 'No class with code %', upper(trim(code)); end if;

  insert into profiles (id, full_name, role, school_id)
  values (auth.uid(), coalesce(n, 'Student'), 'student', c.school_id)
  on conflict (id) do update
    set school_id = coalesce(profiles.school_id, excluded.school_id),
        -- students can fix their name by joining again; staff names are not touched here
        full_name = case when profiles.role = 'student' and n is not null then n else profiles.full_name end;

  insert into class_members (class_id, student_id) values (c.id, auth.uid()) on conflict do nothing;
  return c.id;
end $$;
revoke all on function join_class(text, text) from public, anon;
grant execute on function join_class(text, text) to authenticated;

-- ---------- school admin: register a school ----------
create or replace function register_school(school_name text, admin_name text)
returns table (school_id uuid, teacher_code text)
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
  s schools%rowtype;
begin
  if auth.uid() is null or is_anonymous_user() then raise exception 'Sign up with an email first'; end if;
  if nullif(trim(school_name), '') is null then raise exception 'Enter the school name'; end if;
  select * into me from profiles where id = auth.uid();
  if found and me.school_id is not null and me.role in ('teacher', 'admin') then
    raise exception 'This account already belongs to a school';
  end if;

  insert into schools (name, created_by) values (trim(school_name), null) returning * into s;
  insert into profiles (id, full_name, role, school_id)
  values (auth.uid(), coalesce(nullif(trim(admin_name), ''), 'School admin'), 'admin', s.id)
  on conflict (id) do update set role = 'admin', school_id = s.id, full_name = excluded.full_name;
  update schools set created_by = auth.uid() where id = s.id;

  return query select s.id, s.teacher_code;
end $$;
revoke all on function register_school(text, text) from public, anon;
grant execute on function register_school(text, text) to authenticated;

-- ---------- teacher: join a school with its teacher code ----------
create or replace function join_school(code text, teacher_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
  s schools%rowtype;
begin
  if auth.uid() is null or is_anonymous_user() then raise exception 'Sign up with an email first'; end if;
  select * into s from schools where schools.teacher_code = upper(trim(code));
  if not found then raise exception 'No school with code %', upper(trim(code)); end if;
  select * into me from profiles where id = auth.uid();
  if found and me.school_id is not null and me.school_id <> s.id and me.role in ('teacher', 'admin') then
    raise exception 'This account already belongs to another school';
  end if;

  insert into profiles (id, full_name, role, school_id)
  values (auth.uid(), coalesce(nullif(trim(teacher_name), ''), 'Teacher'), 'teacher', s.id)
  on conflict (id) do update
    set school_id = s.id,
        role = case when profiles.role = 'admin' then 'admin'::user_role else 'teacher'::user_role end,
        full_name = coalesce(nullif(trim(teacher_name), ''), profiles.full_name);
  return s.id;
end $$;
revoke all on function join_school(text, text) from public, anon;
grant execute on function join_school(text, text) to authenticated;

-- ---------- teacher: create a class ----------
create or replace function create_class(class_name text)
returns table (class_id uuid, join_code text)
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
  c classes%rowtype;
begin
  select * into me from profiles where id = auth.uid();
  if not found or me.role not in ('teacher', 'admin') or me.school_id is null then
    raise exception 'Only teachers of a school can create classes';
  end if;
  if nullif(trim(class_name), '') is null then raise exception 'Enter a class name'; end if;
  insert into classes (school_id, teacher_id, name) values (me.school_id, me.id, trim(class_name)) returning * into c;
  return query select c.id, c.join_code;
end $$;
revoke all on function create_class(text) from public, anon;
grant execute on function create_class(text) to authenticated;

-- ---------- school admin: their school incl. the teacher code ----------
create or replace function my_school_admin()
returns table (id uuid, name text, teacher_code text, onchain_address text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.teacher_code, s.onchain_address
  from schools s join profiles p on p.school_id = s.id
  where p.id = auth.uid() and p.role = 'admin'
$$;
revoke all on function my_school_admin() from public, anon;
grant execute on function my_school_admin() to authenticated;
