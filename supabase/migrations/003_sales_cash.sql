-- Sales, cash and pipeline settings. Run once in Supabase → SQL Editor. Safe to re-run.

create table if not exists cfo_settings (
  id                    int primary key default 1 check (id = 1),
  revenue_goal          numeric(14,2) not null default 2000000,
  stretch_goal          numeric(14,2) not null default 3000000,
  flagship_name         text not null default 'John Deere',
  flagship_target_share numeric(5,2) not null default 39,
  ongoing_target_share  numeric(5,2) not null default 65,
  min_cash              numeric(14,2) not null default 50000,
  updated_at            timestamptz not null default now()
);
insert into cfo_settings (id) values (1) on conflict (id) do nothing;

create table if not exists cfo_recurring (
  id           bigserial primary key,
  name         text not null,
  amount       numeric(12,2) not null check (amount >= 0),
  cadence      text not null check (cadence in ('weekly','biweekly','monthly','quarterly','annual')),
  day_of_month int check (day_of_month between 1 and 31),
  next_date    date,
  active       boolean not null default true,
  updated_at   timestamptz not null default now()
);

create table if not exists cfo_customer_types (
  name  text primary key,
  type  text not null check (type in ('ongoing','project'))
);
insert into cfo_customer_types (name, type) values ('John Deere', 'ongoing') on conflict (name) do nothing;

alter table cfo_settings       enable row level security;
alter table cfo_recurring      enable row level security;
alter table cfo_customer_types enable row level security;
