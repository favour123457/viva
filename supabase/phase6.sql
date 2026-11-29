-- Phase 6: school admin dashboard. Run AFTER phase5.sql. Safe to run again. Adds functions only (no data changes).
--
-- Admins can't read other teachers' rosters or attempts through RLS (by design), so the admin dashboard gets
-- school-wide numbers from this security-definer function, which first checks the caller is that school's admin.

create or replace function school_dashboard()
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  s uuid;
  r json;
begin
  select p.school_id into s from profiles p where p.id = auth.uid() and p.role = 'admin';
  if s is null then return null; end if;

  select json_build_object(
    'students', (select count(distinct m.student_id) from class_members m join classes c on c.id = m.class_id where c.school_id = s),
    'classes', coalesce((
      select json_agg(json_build_object(
        'id', c.id,
        'name', c.name,
        'code', c.join_code,
        'teacher', t.full_name,
        'students', (select count(*) from class_members m where m.class_id = c.id),
        'vivas', (select count(*) from vivas v where v.class_id = c.id and v.published),
        'taken', (select count(*) from viva_attempts a join vivas v on v.id = a.viva_id
                   where v.class_id = c.id and a.status in ('graded', 'overridden', 'needs_review')),
        'passed', (select count(*) from viva_attempts a join vivas v on v.id = a.viva_id where v.class_id = c.id and a.passed)
      ) order by c.created_at)
      from classes c join profiles t on t.id = c.teacher_id
      where c.school_id = s
    ), '[]'::json),
    'recent', coalesce((
      select json_agg(x) from (
        select a.id, st.full_name as student, v.title as viva, c.name as class, a.score, a.passed, a.status, a.created_at
        from viva_attempts a
        join vivas v on v.id = a.viva_id
        join classes c on c.id = v.class_id
        join profiles st on st.id = a.student_id
        where c.school_id = s and a.status in ('graded', 'overridden', 'needs_review')
        order by a.created_at desc
        limit 8
      ) x
    ), '[]'::json)
  ) into r;
  return r;
end $$;
revoke all on function school_dashboard() from public, anon;
grant execute on function school_dashboard() to authenticated;

-- Admin removes a teacher from the school (not themselves; the teacher must have no classes left).
create or replace function remove_staff(staff_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s uuid;
begin
  select p.school_id into s from profiles p where p.id = auth.uid() and p.role = 'admin';
  if s is null then raise exception 'Only the school admin can remove staff'; end if;
  if staff_id = auth.uid() then raise exception 'You can’t remove yourself'; end if;
  if not exists (select 1 from profiles where id = staff_id and school_id = s and role = 'teacher') then
    raise exception 'That teacher is not on your staff';
  end if;
  if exists (select 1 from classes where teacher_id = staff_id) then
    raise exception 'This teacher still has classes. They need to be handed over first.';
  end if;
  update profiles set role = 'student', school_id = null where id = staff_id;
end $$;
revoke all on function remove_staff(uuid) from public, anon;
grant execute on function remove_staff(uuid) to authenticated;
