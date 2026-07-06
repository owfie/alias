-- Backlot: orgs, members(role), projects, billing_state — with RLS policies
-- that scope rows by org membership and gate mutations by role. The swap must
-- provably change *data*, not just chrome.

create table public.orgs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.members (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null,
  status text not null default 'in-production'
    check (status in ('development', 'pre-production', 'in-production', 'post-production', 'wrapped')),
  created_at timestamptz not null default now()
);

create table public.billing_state (
  org_id uuid primary key references public.orgs(id) on delete cascade,
  plan text not null default 'trial' check (plan in ('trial', 'pro', 'enterprise')),
  trial_ends_at timestamptz,
  card_status text not null default 'none' check (card_status in ('none', 'valid', 'expired')),
  seats int not null default 1,
  updated_at timestamptz not null default now()
);

-- Membership helpers as SECURITY DEFINER so policies on members can consult
-- members without recursing into their own RLS.
create schema if not exists private;

create or replace function private.org_ids_of(uid uuid)
returns setof uuid
language sql security definer set search_path = ''
stable
as $$
  select org_id from public.members where user_id = uid
$$;

create or replace function private.role_in(org uuid, uid uuid)
returns text
language sql security definer set search_path = ''
stable
as $$
  select role from public.members where org_id = org and user_id = uid
$$;

-- Explicit grants: newer CLI/postgres images do not auto-grant on
-- migration-created tables (default privileges are per-creating-role), and
-- service_role bypasses RLS but NOT table ACLs. RLS below still gates
-- everything `authenticated` can actually see.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete
  on public.orgs, public.members, public.projects, public.billing_state
  to authenticated, service_role;
grant usage on schema private to anon, authenticated, service_role;
grant execute on all functions in schema private to authenticated, service_role;

alter table public.orgs enable row level security;
alter table public.members enable row level security;
alter table public.projects enable row level security;
alter table public.billing_state enable row level security;

-- Reads: only rows in orgs you belong to.
create policy orgs_select on public.orgs
  for select to authenticated
  using (id in (select private.org_ids_of((select auth.uid()))));

create policy members_select on public.members
  for select to authenticated
  using (org_id in (select private.org_ids_of((select auth.uid()))));

create policy projects_select on public.projects
  for select to authenticated
  using (org_id in (select private.org_ids_of((select auth.uid()))));

create policy billing_select on public.billing_state
  for select to authenticated
  using (org_id in (select private.org_ids_of((select auth.uid()))));

-- Mutations: gated by role.
create policy projects_insert on public.projects
  for insert to authenticated
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

create policy projects_update on public.projects
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

create policy projects_delete on public.projects
  for delete to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

create policy billing_update on public.billing_state
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

-- The org-owner-only danger action.
create policy orgs_delete on public.orgs
  for delete to authenticated
  using (private.role_in(id, (select auth.uid())) = 'owner');
