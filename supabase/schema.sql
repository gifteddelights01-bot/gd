-- Gifted Delights CRM — Supabase schema + Auth roles + RLS
-- Run this whole file once in Supabase Dashboard > SQL Editor.
-- It is safe to re-run. It removes the earlier public/anon access to leads.

create extension if not exists pgcrypto;

-- ---------- Leads (matches the live table) ----------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  enquiry_date date,
  cake_date date,
  cake_time time,
  status text not null default 'New'
    check (status in ('New','Qualified','Price Sent','Follow-up','Booked','Lost')),
  assignee text,
  cake_type text,
  flavour text,
  size text,
  price numeric not null default 0,
  advance numeric not null default 0,
  balance numeric generated always as (price - advance) stored,
  next_follow_up date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_next_follow_up_idx on public.leads(next_follow_up);
create index if not exists leads_cake_date_idx on public.leads(cake_date);
create index if not exists leads_status_idx on public.leads(status);

-- ---------- Employee profiles / roles ----------
-- id is linked automatically when the employee first sets a password.
-- Admin can pre-add a row (email + role) before the employee ever logs in.
create table if not exists public.profiles (
  id uuid unique references auth.users(id) on delete set null,
  email text primary key,
  full_name text not null,
  role text not null default 'sales' check (role in ('admin','manager','sales','operator')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Link a new Auth user to the profile the admin pre-added for that email.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set id = new.id, updated_at = now()
   where lower(email) = lower(new.email);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helpers (security definer avoids RLS recursion on profiles).
create or replace function public.is_active_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and is_active);
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and is_active and role = 'admin');
$$;
create or replace function public.is_manager_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and is_active and role in ('admin','manager'));
$$;

-- ---------- RLS: drop every old policy, then add locked-down ones ----------
alter table public.leads enable row level security;
alter table public.profiles enable row level security;
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('leads','profiles')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Leads: active employees only. Sales can view/add/edit; delete is manager/admin.
create policy "staff can view leads"   on public.leads for select to authenticated
  using (public.is_active_staff());
create policy "staff can add leads"    on public.leads for insert to authenticated
  with check (public.is_active_staff());
create policy "staff can edit leads"   on public.leads for update to authenticated
  using (public.is_active_staff()) with check (public.is_active_staff());
create policy "managers can delete leads" on public.leads for delete to authenticated
  using (public.is_manager_or_admin());
-- (No anon policy = nobody can read leads with just the link / publishable key.)

-- Profiles: see your own row; admin sees and manages everyone.
create policy "see own or admin sees all" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "admin adds employees"    on public.profiles for insert to authenticated
  with check (public.is_admin());
create policy "admin edits employees"   on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin removes employees" on public.profiles for delete to authenticated
  using (public.is_admin());

-- ---------- First three employees ----------
-- Replace Himani's / Nitin bhai's emails with their real emails before running,
-- or add them later from the CRM Admin panel. Passwords are NOT set here.
insert into public.profiles (email, full_name, role, is_active) values
  ('gifteddelights01@gmail.com', 'Kunal',      'admin',   true),
  ('himani@example.com',         'Himani',     'sales',   true),
  ('nitin@example.com',          'Nitin bhai', 'manager', true),
  ('sujal@example.com',          'Sujal',      'operator', true)
on conflict (email) do update
  set full_name = excluded.full_name, role = excluded.role, is_active = true;

-- If Kunal's Auth user already exists, link it now:
update public.profiles p set id = u.id
  from auth.users u
 where lower(u.email) = lower(p.email) and p.id is null;

-- Table privileges (RLS above still decides row access).
revoke all on table public.leads, public.profiles from anon;
grant select, insert, update, delete on table public.leads, public.profiles to authenticated;
