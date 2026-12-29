-- 001_core_schema.sql
-- Core schema for Smart College Bus Pass System
-- Run via: supabase db push

create extension if not exists pgcrypto;

-- ============================================
-- Reference tables
-- ============================================

create table departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  created_at timestamptz default now()
);

create table routes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  origin text not null,
  destination text not null,
  total_seats integer not null default 0,
  active boolean default true,
  created_at timestamptz default now()
);

create table stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references routes(id) on delete cascade,
  name text not null,
  sequence integer not null default 0,
  created_at timestamptz default now()
);

create table buses (
  id uuid primary key default gen_random_uuid(),
  route_id uuid references routes(id) on delete set null,
  bus_number text not null,
  capacity integer,
  active boolean default true,
  created_at timestamptz default now()
);

create table fees (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references routes(id) on delete cascade,
  duration_months integer not null check (duration_months > 0),
  amount_paise bigint not null check (amount_paise >= 0),
  active boolean default true,
  created_at timestamptz default now(),
  unique (route_id, duration_months)
);

-- ============================================
-- Profiles (extends auth.users)
-- ============================================

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'student'
    check (role in ('student','faculty_admin','conductor','super_admin')),
  first_name text,
  last_name text,
  email text,
  phone text,
  photo_url text,
  id_card_url text,
  department_id uuid references departments(id),
  student_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ============================================
-- Applications & approvals
-- ============================================

create table applications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  route_id uuid not null references routes(id),
  stop_id uuid not null references stops(id),
  duration_months integer not null check (duration_months > 0),
  fee_paise bigint not null check (fee_paise >= 0),
  status text not null default 'applied'
    check (status in ('applied','reviewed','rejected','changes_requested','approved','paid','pass_ready','revoked','expired')),
  admin_notes text,
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create unique index applications_one_open_per_student_idx
  on applications(student_id)
  where status in ('applied','reviewed','approved','paid','pass_ready');

create table seat_reservations (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references applications(id) on delete cascade,
  route_id uuid not null references routes(id),
  expires_at timestamptz not null,
  created_at timestamptz default now()
);

-- ============================================
-- Payments & passes
-- ============================================

create table payments (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references applications(id) on delete cascade,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  amount_paise bigint not null check (amount_paise >= 0),
  status text not null default 'pending'
    check (status in ('pending','authorized','captured','failed','refunded')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table passes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  application_id uuid not null references applications(id),
  route_id uuid not null references routes(id),
  stop_id uuid not null references stops(id),
  token text not null unique,
  start_date date not null,
  end_date date not null,
  status text not null default 'active'
    check (status in ('active','revoked','expired')),
  created_at timestamptz default now(),
  renewed_from uuid references passes(id)
);

create unique index passes_one_active_per_student_idx
  on passes(student_id)
  where status = 'active';

-- ============================================
-- Notifications & audit
-- ============================================

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  read boolean default false,
  read_at timestamptz,
  sent_at timestamptz default now(),
  expiry_notice_type text
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id),
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz default now(),
  ip_address text
);

-- ============================================
-- Indexes
-- ============================================

create index idx_profiles_role on profiles(role);
create index idx_profiles_department on profiles(department_id);
create index idx_applications_student on applications(student_id);
create index idx_applications_status on applications(status);
create index idx_payments_application on payments(application_id);
create index idx_passes_student on passes(student_id);
create index idx_passes_token on passes(token);
create index idx_notifications_user on notifications(user_id);
create index idx_notifications_unread on notifications(user_id, read);
create index idx_audit_actor on audit_logs(actor_id);
create index idx_audit_created on audit_logs(created_at);

-- ============================================
-- Row Level Security
-- ============================================

alter table profiles enable row level security;
alter table departments enable row level security;
alter table routes enable row level security;
alter table stops enable row level security;
alter table buses enable row level security;
alter table fees enable row level security;
alter table applications enable row level security;
alter table seat_reservations enable row level security;
alter table payments enable row level security;
alter table passes enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;
