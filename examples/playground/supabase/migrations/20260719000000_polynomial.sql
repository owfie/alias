-- Polynomial: the demo app sheds its film skin for an issue tracker. Same
-- auth spine — orgs (now "workspaces" in copy), members, RLS role ladder —
-- with Linear vocabulary and a new issues table as the board content.
--
-- Role map: owner, admin stay; producer→lead, crew→member, client-viewer→guest.
-- Table names stay (they are invisible to the demo); role VALUES are visible
-- chrome and must read like a tracker, so those change.

-- ── Roles: owner | admin | lead | member | guest ────────────────────────────
alter table public.members drop constraint members_role_check;
update public.members set role = 'lead' where role = 'producer';
update public.members set role = 'member' where role = 'crew';
update public.members set role = 'guest' where role = 'client-viewer';
alter table public.members add constraint members_role_check
  check (role in ('owner', 'admin', 'lead', 'member', 'guest'));

alter table public.teammates drop constraint teammates_role_check;
update public.teammates set role = 'lead' where role = 'producer';
update public.teammates set role = 'member' where role = 'crew';
update public.teammates set role = 'guest' where role = 'client-viewer';
alter table public.teammates add constraint teammates_role_check
  check (role in ('owner', 'admin', 'lead', 'member', 'guest'));

-- ── Project statuses: tracker vocabulary ────────────────────────────────────
alter table public.projects drop constraint projects_status_check;
update public.projects set status = case status
  when 'development' then 'planned'
  when 'pre-production' then 'planned'
  when 'in-production' then 'in_progress'
  when 'post-production' then 'in_progress'
  when 'wrapped' then 'completed'
  else status end;
alter table public.projects add constraint projects_status_check
  check (status in ('planned', 'in_progress', 'paused', 'completed'));

-- ── Recreate the policies that name the old roles ───────────────────────────
-- Guests still read their OWN membership row (getOrgContext) but not the roster.
drop policy members_select on public.members;
create policy members_select on public.members
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and (
      private.role_in(org_id, (select auth.uid())) <> 'guest'
      or user_id = (select auth.uid())
    )
  );

drop policy projects_select on public.projects;
create policy projects_select on public.projects
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and (
      private.role_in(org_id, (select auth.uid())) <> 'guest'
      or client_visible
    )
  );

drop policy projects_insert on public.projects;
create policy projects_insert on public.projects
  for insert to authenticated
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead'));

drop policy projects_update on public.projects;
create policy projects_update on public.projects
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead'));

drop policy projects_delete on public.projects;
create policy projects_delete on public.projects
  for delete to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead'));

drop policy teammates_select on public.teammates;
create policy teammates_select on public.teammates
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and private.role_in(org_id, (select auth.uid())) <> 'guest'
  );

-- ── The approval chain retires with the film theme ──────────────────────────
drop table public.change_requests;

-- ── Issues: the board content ───────────────────────────────────────────────
create table public.issues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  number int not null,
  title text not null,
  status text not null default 'todo'
    check (status in ('backlog', 'todo', 'in_progress', 'in_review', 'done')),
  priority text not null default 'none'
    check (priority in ('none', 'low', 'medium', 'high', 'urgent')),
  assignee text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, number)
);

grant select, insert, update, delete on public.issues to authenticated, service_role;
alter table public.issues enable row level security;

-- Reads: staff see the workspace's issues; guests only issues in projects
-- shared with them. The projects subquery runs under projects RLS, so a
-- guest cannot use it to probe private projects.
create policy issues_select on public.issues
  for select to authenticated
  using (
    org_id in (select private.org_ids_of((select auth.uid())))
    and (
      private.role_in(org_id, (select auth.uid())) <> 'guest'
      or exists (
        select 1 from public.projects p
        where p.id = issues.project_id and p.client_visible
      )
    )
  );

-- Writes: any staff role creates and moves issues; guests are read-only.
create policy issues_insert on public.issues
  for insert to authenticated
  with check (
    private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead', 'member')
    and created_by = (select auth.uid())
  );

create policy issues_update on public.issues
  for update to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead', 'member'))
  with check (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead', 'member'));

-- Deletes: leads and up.
create policy issues_delete on public.issues
  for delete to authenticated
  using (private.role_in(org_id, (select auth.uid())) in ('owner', 'admin', 'lead'));
