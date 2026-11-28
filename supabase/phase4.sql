-- Phase 4: live class chat. Supabase Realtime only streams tables in the supabase_realtime publication.
-- (RLS still applies: each user only receives messages they're allowed to read.)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table messages;
  end if;
end $$;
