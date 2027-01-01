-- Projects: tracked in the dashboard itself so they survive the move from Xero to QuickBooks.
-- Run once in Supabase → SQL Editor. Safe to re-run.

create table if not exists cfo_projects (
  id             bigserial primary key,
  name           text not null,
  client         text not null default '',
  kind           text not null default 'project' check (kind in ('project','ongoing')),
  status         text not null default 'active' check (status in ('pitching','active','on_hold','done','cancelled')),
  budget         numeric(14,2) not null default 0 check (budget >= 0),
  billed         numeric(14,2) not null default 0 check (billed >= 0),
  start_date     date,
  due_date       date,
  notes          text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table cfo_projects enable row level security;

grant select, insert, update, delete on public.cfo_projects to service_role;
grant usage, select on sequence public.cfo_projects_id_seq to service_role;

notify pgrst, 'reload schema';
