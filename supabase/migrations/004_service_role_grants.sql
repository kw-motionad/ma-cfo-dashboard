-- Newer Supabase projects don't give the API roles access to new tables automatically.
-- Gives the dashboard's server key (service_role) access to every cfo_ table and sequence.
-- Run in Supabase → SQL Editor after any migration that adds tables. Safe to re-run.

do $$
declare r record;
begin
  for r in select c.relname, c.relkind from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relname like 'cfo\_%' and c.relkind in ('r','S') loop
    if r.relkind = 'r' then
      execute format('grant select, insert, update, delete on public.%I to service_role', r.relname);
    else
      execute format('grant usage, select on sequence public.%I to service_role', r.relname);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
