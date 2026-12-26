-- DeployLab one-time paid-access commerce schema
-- Launch offer: lifetime before 2027-01-01 12:00 PM IST; 12-month pass from that cutoff.
-- Run in Supabase SQL Editor. Auth identities are managed by Supabase Auth.

create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  product_key text not null check (product_key = 'deploylab_all'),
  amount_paise integer not null check (amount_paise = 49900),
  currency text not null default 'INR' check (currency = 'INR'),
  access_type text not null default 'lifetime' check (access_type in ('lifetime','12_month')),
  expires_at timestamptz,
  status text not null default 'created' check (status in ('created','paid','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  razorpay_payment_id text not null unique,
  razorpay_order_id text not null references public.payment_orders(razorpay_order_id),
  amount_paise integer not null,
  currency text not null,
  status text not null check (status in ('captured','failed','refunded')),
  created_at timestamptz not null default now()
);

create table if not exists public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_key text not null check (product_key = 'deploylab_all'),
  access_type text not null default 'lifetime' check (access_type in ('lifetime','12_month')),
  status text not null default 'active' check (status in ('active','revoked')),
  source_payment_id text,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  constraint entitlement_expiry_matches_type check ((access_type = 'lifetime' and expires_at is null) or (access_type = '12_month' and expires_at is not null)),
  unique(user_id, product_key)
);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  event_type text not null,
  received_at timestamptz not null default now()
);

alter table public.payment_orders enable row level security;
alter table public.payment_records enable row level security;
alter table public.entitlements enable row level security;
alter table public.webhook_events enable row level security;

-- Users can inspect only their own purchase and entitlement records.
create policy "Users read own orders" on public.payment_orders for select to authenticated using (auth.uid() = user_id);
create policy "Users read own payments" on public.payment_records for select to authenticated using (auth.uid() = user_id);
create policy "Users read own entitlement" on public.entitlements for select to authenticated using (auth.uid() = user_id);

-- No client-side insert/update/delete policies: writes happen only through the trusted API service role.


-- Explicit grants for the trusted API's service_role.
-- RLS remains enabled; service_role bypasses RLS but still needs SQL privileges.
grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.payment_orders,
  public.payment_records,
  public.entitlements,
  public.webhook_events
to service_role;
grant select on table
  public.payment_orders,
  public.payment_records,
  public.entitlements
to authenticated;
