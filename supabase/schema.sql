-- PredictArena: accounts and the daily free limit.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run again (it replaces what it created before).

-- 1. One row per user. Privacy: only username, flags and the counter.
--    The hashed password lives in Supabase Auth, never in this table.
create table if not exists public.profiles (
    id                 uuid primary key references auth.users(id) on delete cascade,
    username           text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
    is_premium         boolean not null default false,
    is_admin           boolean not null default false,
    predictions_today  integer not null default 0,
    counter_date       date not null default (now() at time zone 'utc')::date,
    created_at         timestamptz not null default now()
);

-- 2. Row-level security: a user can READ only their own row and can never
--    write to the table directly (so nobody can make themselves premium or
--    reset their own counter). All changes go through the functions below.
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
    for select to authenticated using (auth.uid() = id);
revoke insert, update, delete on public.profiles from anon, authenticated;
-- Newer Supabase projects grant nothing on new tables, so grant explicitly:
-- logged-in users may SELECT (the policy above limits them to their own row);
-- the server's secret key (service_role) manages rows for payments and the admin page.
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

-- 3. When an account is created, make its profile row automatically.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    insert into public.profiles (id, username)
    values (new.id, lower(new.raw_user_meta_data ->> 'username'));
    return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users for each row execute function public.handle_new_user();

-- 4. Use one prediction. Checks the limit and counts in one step, inside the
--    database, so the limit cannot be skipped by changing the website.
--    The counter resets automatically on the first prediction of a new day (UTC).
create or replace function public.use_prediction()
returns json language plpgsql security definer set search_path = public as $$
declare
    free_limit constant integer := 3;
    today date := (now() at time zone 'utc')::date;
    p public.profiles%rowtype;
    used integer;
begin
    select * into p from public.profiles where id = auth.uid() for update;
    if not found then
        raise exception 'not logged in';
    end if;
    used := case when p.counter_date < today then 0 else p.predictions_today end;

    if not p.is_premium and used >= free_limit then
        return json_build_object('allowed', false, 'used', used, 'limit', free_limit, 'premium', false);
    end if;

    update public.profiles set predictions_today = used + 1, counter_date = today where id = p.id;
    return json_build_object('allowed', true, 'used', used + 1, 'limit', free_limit, 'premium', p.is_premium);
end;
$$;

-- 5. Read your status without using a prediction.
create or replace function public.my_status()
returns json language plpgsql security definer set search_path = public as $$
declare
    free_limit constant integer := 3;
    today date := (now() at time zone 'utc')::date;
    p public.profiles%rowtype;
begin
    select * into p from public.profiles where id = auth.uid();
    if not found then
        raise exception 'not logged in';
    end if;
    return json_build_object(
        'username', p.username, 'premium', p.is_premium, 'admin', p.is_admin, 'limit', free_limit,
        'used', case when p.counter_date < today then 0 else p.predictions_today end);
end;
$$;

-- Only logged-in users may call the functions.
revoke all on function public.use_prediction() from public, anon;
revoke all on function public.my_status() from public, anon;
grant execute on function public.use_prediction() to authenticated;
grant execute on function public.my_status() to authenticated;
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
-- PredictArena: admin dashboard (Phase 6B). Run once in the SQL Editor. Safe to run again.
--
-- Every admin function checks INSIDE the database that the caller is an admin,
-- and writes to admin_log in the same step. So the checks and the log cannot be
-- skipped, even by someone who changes the website's code.

-- 1. Count all predictions ever used (for the stats), not just today's.
alter table public.profiles add column if not exists predictions_total integer not null default 0;

-- 2. Log of every manual admin action: who, what, when.
create table if not exists public.admin_log (
    id              bigint generated always as identity primary key,
    admin_id        uuid references auth.users(id) on delete set null,
    admin_username  text not null,
    action          text not null,          -- promote, demote, reset_counter
    target_username text not null,
    created_at      timestamptz not null default now()
);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;
grant select, insert, delete on public.admin_log to service_role;  -- delete: lets tests tidy up

-- 3. use_prediction now also counts the all-time total.
create or replace function public.use_prediction()
returns json language plpgsql security definer set search_path = public as $$
declare
    free_limit constant integer := 3;
    today date := (now() at time zone 'utc')::date;
    p public.profiles%rowtype;
    used integer;
begin
    select * into p from public.profiles where id = auth.uid() for update;
    if not found then
        raise exception 'not logged in';
    end if;
    used := case when p.counter_date < today then 0 else p.predictions_today end;
    if not p.is_premium and used >= free_limit then
        return json_build_object('allowed', false, 'used', used, 'limit', free_limit, 'premium', false);
    end if;
    update public.profiles
       set predictions_today = used + 1, counter_date = today, predictions_total = predictions_total + 1
     where id = p.id;
    return json_build_object('allowed', true, 'used', used + 1, 'limit', free_limit, 'premium', p.is_premium);
end;
$$;

-- 4. Helper: stop unless the caller is an admin. Returns the admin's username.
create or replace function public._require_admin()
returns text language plpgsql security definer set search_path = public as $$
declare
    name text;
begin
    select username into name from public.profiles where id = auth.uid() and is_admin;
    if name is null then
        raise exception 'admins only' using errcode = '42501';
    end if;
    return name;
end;
$$;

-- 5. User list. Never includes passwords (they are not in this table at all).
create or replace function public.admin_list_users()
returns table (username text, is_premium boolean, is_admin boolean, predictions_today integer,
               predictions_total integer, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
    perform public._require_admin();
    return query
        select p.username, p.is_premium, p.is_admin,
               case when p.counter_date < (now() at time zone 'utc')::date then 0 else p.predictions_today end,
               p.predictions_total, p.created_at
          from public.profiles p order by p.created_at;
end;
$$;

-- 6. Manual actions. Each one is logged.
create or replace function public.admin_set_premium(target text, premium boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
    me text := public._require_admin();
begin
    update public.profiles set is_premium = premium where username = lower(target);
    if not found then
        raise exception 'no such user';
    end if;
    insert into public.admin_log (admin_id, admin_username, action, target_username)
    values (auth.uid(), me, case when premium then 'promote' else 'demote' end, lower(target));
end;
$$;

create or replace function public.admin_reset_counter(target text)
returns void language plpgsql security definer set search_path = public as $$
declare
    me text := public._require_admin();
begin
    update public.profiles set predictions_today = 0 where username = lower(target);
    if not found then
        raise exception 'no such user';
    end if;
    insert into public.admin_log (admin_id, admin_username, action, target_username)
    values (auth.uid(), me, 'reset_counter', lower(target));
end;
$$;

-- 7. Payment log and admin log, newest first.
create or replace function public.admin_payments()
returns table (reference text, username text, amount_kobo integer, currency text, status text,
               created_at timestamptz, verified_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
    perform public._require_admin();
    return query
        select pay.reference, coalesce(p.username, '(deleted user)'), pay.amount_kobo, pay.currency,
               pay.status, pay.created_at, pay.verified_at
          from public.payments pay left join public.profiles p on p.id = pay.user_id
         order by pay.created_at desc limit 500;
end;
$$;

create or replace function public.admin_actions()
returns table (created_at timestamptz, admin_username text, action text, target_username text)
language plpgsql security definer set search_path = public as $$
begin
    perform public._require_admin();
    return query
        select l.created_at, l.admin_username, l.action, l.target_username
          from public.admin_log l order by l.created_at desc limit 500;
end;
$$;

-- 8. Only logged-in users can call these; the functions themselves check for admin.
revoke all on function public._require_admin() from public, anon, authenticated;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_premium(text, boolean) from public, anon;
revoke all on function public.admin_reset_counter(text) from public, anon;
revoke all on function public.admin_payments() from public, anon;
revoke all on function public.admin_actions() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_premium(text, boolean) to authenticated;
grant execute on function public.admin_reset_counter(text) to authenticated;
grant execute on function public.admin_payments() to authenticated;
grant execute on function public.admin_actions() to authenticated;
