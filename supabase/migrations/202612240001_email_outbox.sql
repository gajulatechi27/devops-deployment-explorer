-- Durable, idempotent transactional email outbox for DeployLab.
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  payment_id text not null,
  notification_type text not null check (notification_type in ('customer_receipt','owner_payment')),
  recipient text not null,
  subject text not null,
  html text not null,
  text text not null,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  unique(payment_id, notification_type)
);

create index if not exists email_outbox_pending_idx
  on public.email_outbox(status, next_attempt_at, created_at);

alter table public.email_outbox enable row level security;
grant select, insert, update, delete on public.email_outbox to service_role;

-- Atomically claim due work. SKIP LOCKED allows multiple workers without double-claiming.
create or replace function public.claim_email_outbox(batch_size integer default 10)
returns setof public.email_outbox
language sql
security definer
set search_path = public
as $$
  update public.email_outbox e
     set status = 'processing',
         attempts = e.attempts + 1,
         locked_at = now()
   where e.id in (
     select id
       from public.email_outbox
      where (status = 'pending' and next_attempt_at <= now())
         or (status = 'processing' and locked_at < now() - interval '10 minutes')
      order by created_at
      for update skip locked
      limit greatest(1, least(batch_size, 50))
   )
  returning e.*;
$$;

revoke all on function public.claim_email_outbox(integer) from public, anon, authenticated;
grant execute on function public.claim_email_outbox(integer) to service_role;
