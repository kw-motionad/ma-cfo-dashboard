-- Motion Adrenaline CFO dashboard — run once in Supabase → SQL Editor.
-- All tables are prefixed cfo_ so they can live in an existing project.
-- Row Level Security is ON with no policies: only the server (service role key) can read or write.

create table if not exists cfo_xero_connection (
  id            int primary key default 1 check (id = 1),  -- single row
  tenant_id     text not null,
  tenant_name   text,
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  updated_at    timestamptz not null default now()
);

create table if not exists cfo_snapshots (
  id        bigserial primary key,
  taken_at  timestamptz not null default now(),
  source    text not null default 'xero',
  data      jsonb not null
);
create index if not exists cfo_snapshots_taken_at on cfo_snapshots (taken_at desc);

create table if not exists cfo_loans (
  id           bigserial primary key,
  account      text not null unique,
  category     text not null check (category in ('Loan / LOC', 'Credit card', 'Other liability')),
  balance      numeric(14,2) not null default 0,   -- manual balance, used when no Xero account is mapped
  apr          numeric(6,3),                       -- percent, e.g. 7.75
  apr_text     text,                               -- as written, e.g. '~10%'
  payment      numeric(12,2),                      -- listed monthly payment
  maturity     text,
  notes        text,
  xero_account text,                               -- exact Xero balance-sheet account name; overrides balance when set
  active       boolean not null default true,
  updated_at   timestamptz not null default now()
);

create table if not exists cfo_sync_log (
  id        bigserial primary key,
  ran_at    timestamptz not null default now(),
  trigger   text not null,       -- 'cron' | 'manual' | 'connect'
  ok        boolean not null,
  message   text
);

alter table cfo_xero_connection enable row level security;
alter table cfo_snapshots       enable row level security;
alter table cfo_loans           enable row level security;
alter table cfo_sync_log        enable row level security;

-- Added with the Edit loans page: a record of every manual change.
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
