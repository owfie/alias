-- Deterministic base world. `supabase db reset` (migrations + this file) is
-- the canonical reset — every run starts from an identical state.
--
-- Per-switch scenario data is NOT seeded here; alias calls the app-owned seed
-- hook in src/alias.config.ts on every switch (idempotent, identity-scoped).

-- ── The one human dev login ──────────────────────────────────────────────────
-- dev@polynomial.local / polynomial-dev  (documented in README and .env.example)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  email_change_token_current, last_sign_in_at
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'dev@polynomial.local',
  extensions.crypt('polynomial-dev', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}', '{"name":"Polynomial Dev"}',
  now(), now(), '', '', '', '', '', now()
);

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
) values (
  gen_random_uuid(),
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  jsonb_build_object(
    'sub', '00000000-0000-4000-8000-000000000001',
    'email', 'dev@polynomial.local',
    'email_verified', true
  ),
  'email', now(), now(), now()
);

-- ── The persona cast: fixed-UUID fixture users ──────────────────────────────
-- Scenario seeds attribute rows across identities (issues.created_by etc.),
-- which needs deterministic user ids BEFORE anyone switches. The
-- adapter finds these by email and reconciles password/metadata on every
-- switch, so pre-seeding them is exactly equivalent to a first switch having
-- happened. Passwords here are placeholders — rotated on first mint.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  email_change_token_current, last_sign_in_at
)
select
  '00000000-0000-0000-0000-000000000000',
  c.id, 'authenticated', 'authenticated', c.email,
  extensions.crypt('rotated-on-first-switch', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"],"alias":true}',
  jsonb_build_object('alias_persona', c.persona),
  now(), now(), '', '', '', '', '', now()
from (values
  ('00000000-0000-4000-8000-000000000002'::uuid, 'meridian-crew@personas.local',     'meridian-crew'),
  ('00000000-0000-4000-8000-000000000003'::uuid, 'meridian-producer@personas.local', 'meridian-producer'),
  ('00000000-0000-4000-8000-000000000004'::uuid, 'enterprise-admin@personas.local',  'enterprise-admin'),
  ('00000000-0000-4000-8000-000000000005'::uuid, 'meridian-client@personas.local',   'meridian-client'),
  ('00000000-0000-4000-8000-000000000006'::uuid, 'founder@personas.local',           'founder')
) as c(id, email, persona);

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(), u.id, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email like '%@personas.local';

-- ── The dev's own workspace ─────────────────────────────────────────────────
insert into public.orgs (id, slug, name) values
  ('00000000-0000-4000-8000-0000000000a1', 'polynomial-hq', 'Polynomial HQ');

insert into public.members (org_id, user_id, role) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'owner');

insert into public.projects (org_id, name, status) values
  ('00000000-0000-4000-8000-0000000000a1', 'Mobile app', 'in_progress'),
  ('00000000-0000-4000-8000-0000000000a1', 'API v2', 'planned');

insert into public.issues (org_id, number, title, status, priority, assignee) values
  ('00000000-0000-4000-8000-0000000000a1', 1, 'Set up CI for the mobile repo', 'done', 'medium', 'Polynomial Dev'),
  ('00000000-0000-4000-8000-0000000000a1', 2, 'Fix OAuth redirect loop on Safari', 'in_progress', 'urgent', 'Polynomial Dev'),
  ('00000000-0000-4000-8000-0000000000a1', 3, 'Empty state for search results', 'todo', 'low', null),
  ('00000000-0000-4000-8000-0000000000a1', 4, 'Rate-limit the webhooks endpoint', 'backlog', 'high', null);

insert into public.billing_state (org_id, plan, card_status, seats) values
  ('00000000-0000-4000-8000-0000000000a1', 'pro', 'valid', 5);
