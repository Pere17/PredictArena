-- PredictArena: payment log (Paystack TEST MODE). Run once in the SQL Editor.
-- Stores no card or bank details: Paystack keeps those. Only what the admin page needs.
create table if not exists public.payments (
    reference     text primary key,              -- our random payment id, e.g. pa_3f9c...
    user_id       uuid not null references auth.users(id) on delete cascade,
    amount_kobo   integer not null,               -- 200000 = NGN 2,000
    currency      text not null default 'NGN',
    status        text not null default 'pending' check (status in ('pending', 'success', 'failed')),
    created_at    timestamptz not null default now(),
    verified_at   timestamptz
);

-- Only the server (secret key) can read or write payments. Users have no access at all.
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select, insert, update, delete on public.payments to service_role;
