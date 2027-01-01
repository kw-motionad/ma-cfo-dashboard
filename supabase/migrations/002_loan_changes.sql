-- Run once in Supabase → SQL Editor if you ran schema.sql before the Edit loans page existed.
create table if not exists cfo_loan_changes (
  id         bigserial primary key,
  changed_at timestamptz not null default now(),
  account    text not null,
  field      text not null,
  old_value  text,
  new_value  text
);
create index if not exists cfo_loan_changes_at on cfo_loan_changes (changed_at desc);
alter table cfo_loan_changes enable row level security;
