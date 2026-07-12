-- Backlot depth: five roles, client-visible projects, onboarding wizard state,
-- an approval chain with DB-enforced status transitions, invoices, and a
-- teammates roster for seat accounting.
--
-- Policy discipline: permissive policies OR together across USING and
-- WITH CHECK *independently*, so every UPDATE policy repeats its role
-- predicate on BOTH sides — otherwise e.g. a producer could pass cr_review's
-- USING and cr_approve's WITH CHECK in one update.

-- ── Roles: owner | admin | producer | crew | client-viewer ──────────────────
alter table public.members drop constraint members_role_check;
update public.members set role = 'crew' where role = 'member'; -- stale dev DBs
alter table public.members add constraint members_role_check
  check (role in ('owner', 'admin', 'producer', 'crew', 'client-viewer'));

-- client-viewer must still read their OWN membership row (getOrgContext needs
-- it) but not the rest of the roster.
drop policy members_select on public.members;
create policy members_select on public.members
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and (
      private.role_in(org_id, (select auth.uid())) <> 'client-viewer'
      or user_id = (select auth.uid())
    )
  );

-- ── Projects: client visibility + producer writes ───────────────────────────
alter table public.projects add column client_visible boolean not null default false;

drop policy projects_select on public.projects;
create policy projects_select on public.projects
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and (
      private.role_in(org_id, (select auth.uid())) <> 'client-viewer'
      or client_visible
    )
  );

drop policy projects_insert on public.projects;
create policy projects_insert on public.projects
  for insert to authenticated
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer'));

drop policy projects_update on public.projects;
create policy projects_update on public.projects
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer'));

drop policy projects_delete on public.projects;
create policy projects_delete on public.projects
  for delete to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer'));

-- ── Onboarding wizard: server-side progress so personas can exist mid-flow ──
create table public.org_onboarding (
  org_id uuid primary key references public.orgs(id) on delete cascade,
  current_step int not null default 1 check (current_step between 1 and 4),
  completed_at timestamptz,
  studio_profile jsonb not null default '{}'::jsonb, -- step 1 {name, kind}
  first_production text,                             -- step 2
  invited_emails text[] not null default '{}',       -- step 3
  updated_at timestamptz not null default now()
);

-- ── Approval chain: crew submit → producer review → owner approve ───────────
create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  kind text not null check (kind in ('budget', 'schedule')),
  title text not null,
  body text not null default '',
  amount_cents int,
  status text not null default 'submitted'
    check (status in ('submitted', 'reviewed', 'approved', 'rejected')),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  reviewed_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Invoices: seed-written only; visible to owner/admin alone ───────────────
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  number text not null,
  amount_cents int not null,
  status text not null check (status in ('paid', 'open', 'failed')),
  issued_at date not null,
  unique (org_id, number)
);

-- ── Teammates roster: seat usage = count(*) vs billing_state.seats ──────────
create table public.teammates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  email text not null,
  display_name text not null,
  role text not null check (role in ('owner', 'admin', 'producer', 'crew', 'client-viewer')),
  invited_at timestamptz not null default now(),
  unique (org_id, email)
);

-- ── Grants (CLI 2.x images don't auto-grant; service_role bypasses RLS, not ACLs)
grant select, insert, update, delete
  on public.org_onboarding, public.change_requests, public.invoices, public.teammates
  to authenticated, service_role;

alter table public.org_onboarding enable row level security;
alter table public.change_requests enable row level security;
alter table public.invoices enable row level security;
alter table public.teammates enable row level security;

-- ── org_onboarding policies ──────────────────────────────────────────────────
create policy onboarding_select on public.org_onboarding
  for select to authenticated
  using (org_id in (select private.org_ids_of((select auth.uid()))));

create policy onboarding_insert on public.org_onboarding
  for insert to authenticated
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

create policy onboarding_update on public.org_onboarding
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

-- ── change_requests policies ─────────────────────────────────────────────────
-- Reads: staff see the org's queue; crew see only their own; client-viewer none.
create policy cr_select on public.change_requests
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and (
      private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer')
      or submitted_by = (select auth.uid())
    )
  );

-- Submit: any non-client member, self-attributed, must enter at 'submitted'.
create policy cr_insert on public.change_requests
  for insert to authenticated
  with check (
    private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer', 'crew')
    and submitted_by = (select auth.uid())
    and status = 'submitted'
  );

-- Review: producer/admin/owner move submitted → reviewed | rejected.
create policy cr_review on public.change_requests
  for update to authenticated
  using (
    private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer')
    and status = 'submitted'
  )
  with check (
    private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'producer')
    and status in ('reviewed', 'rejected')
    and reviewed_by = (select auth.uid())
  );

-- Approve: the OWNER alone moves reviewed → approved | rejected. This is the
-- second owner-only danger capability (alongside orgs_delete).
create policy cr_approve on public.change_requests
  for update to authenticated
  using (
    private.role_in(org_id, (select auth.uid())) = 'owner'
    and status = 'reviewed'
  )
  with check (
    private.role_in(org_id, (select auth.uid())) = 'owner'
    and status in ('approved', 'rejected')
    and approved_by = (select auth.uid())
  );

-- ── invoices policies: no authenticated writes at all (seed-only) ────────────
create policy invoices_select on public.invoices
  for select to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

-- ── teammates policies ────────────────────────────────────────────────────────
create policy teammates_select on public.teammates
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and private.role_in(org_id, (select auth.uid())) <> 'client-viewer'
  );

create policy teammates_insert on public.teammates
  for insert to authenticated
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

create policy teammates_update on public.teammates
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));

create policy teammates_delete on public.teammates
  for delete to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin'));
