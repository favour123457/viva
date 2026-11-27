-- Phase 2: Firecrawl material + grading. Run AFTER phase1.sql. Safe to run more than once.

-- ---------- vivas ----------
-- Students only see a viva once the teacher publishes it.
alter table vivas add column if not exists published boolean not null default false;
-- What Firecrawl read: [{ url, title, chars, ok, error }]
alter table vivas add column if not exists sources jsonb not null default '[]';
-- Full Firecrawl markdown (for grading reference). `material` stays the short examiner brief.
alter table vivas add column if not exists source_markdown text;

-- The demo viva from phase1.sql is ready to take.
update vivas set published = true where published = false and source_urls = '{}' and material is not null
  and class_id in (select id from classes where join_code = 'DEMO01');

-- ---------- attempts ----------
alter table viva_attempts add column if not exists passed boolean;
alter table viva_attempts add column if not exists graded_at timestamptz;
alter table viva_attempts add column if not exists grading_started_at timestamptz;
alter table viva_attempts add column if not exists grading_error text;
-- ElevenLabs post-call analysis (evaluation criteria + data collection), kept for the teacher
alter table viva_attempts add column if not exists elevenlabs_analysis jsonb;
-- status values now: in_progress | abandoned | submitted | grading | graded | needs_review | overridden

-- Teachers may still override, but only these columns (scores come from the grader).
-- RLS can't restrict columns, so block everything except the override fields with a trigger.
create or replace function guard_attempt_update() returns trigger
language plpgsql as $$
begin
  -- the service role (Edge Functions) and the dashboard can change anything
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;
  if new.transcript is distinct from old.transcript
     or new.transcript_hash is distinct from old.transcript_hash
     or new.conversation_id is distinct from old.conversation_id
     or new.signals is distinct from old.signals
     or new.student_id is distinct from old.student_id
     or new.viva_id is distinct from old.viva_id
     or new.onchain_tx is distinct from old.onchain_tx then
    raise exception 'only score, passed, feedback, status and needs_review can be overridden';
  end if;
  return new;
end $$;

drop trigger if exists guard_attempt_update on viva_attempts;
create trigger guard_attempt_update before update on viva_attempts
  for each row execute function guard_attempt_update();

-- ---------- vivas the student can see ----------
drop policy if exists "class reads vivas" on vivas;
create policy "class reads vivas" on vivas for select
  using (in_class(class_id) and (published or teaches(class_id)));
