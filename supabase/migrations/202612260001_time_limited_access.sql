-- DeployLab launch-offer access model.
-- Existing entitlements are retained as lifetime access; no customer is downgraded.
alter table public.payment_orders
  add column if not exists access_type text not null default 'lifetime',
  add column if not exists expires_at timestamptz;

alter table public.payment_orders
  drop constraint if exists payment_orders_access_type_check;
alter table public.payment_orders
  add constraint payment_orders_access_type_check
  check (access_type in ('lifetime','12_month'));

alter table public.entitlements
  add column if not exists expires_at timestamptz;

alter table public.entitlements
  drop constraint if exists entitlements_access_type_check;
alter table public.entitlements
  add constraint entitlements_access_type_check
  check (access_type in ('lifetime','12_month'));

alter table public.entitlements
  drop constraint if exists entitlement_expiry_matches_type;
alter table public.entitlements
  add constraint entitlement_expiry_matches_type
  check (
    (access_type = 'lifetime' and expires_at is null)
    or (access_type = '12_month' and expires_at is not null)
  );

-- Existing rows retain access_type='lifetime' and expires_at=NULL.
-- New API-created orders explicitly snapshot the offer at order creation time.
