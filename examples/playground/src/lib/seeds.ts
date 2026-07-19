import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Persona, SeedCtx } from '@alias-is/core'

/**
 * Scenario seeds — developer-owned (inversion of control). alias never touches
 * the database itself; it calls these with the RESOLVED identity after
 * ensureIdentity.
 *
 * CONTRACT: idempotent (they run on EVERY switch), scoped to the ctx identity,
 * server-only. They use the service-role client so they can write across RLS.
 */

function service(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
}

const ORG_NAMES: Record<string, string> = {
  'trial-co': 'Helix Labs',
  meridian: 'Meridian',
  sunset: 'Sunset Systems',
  'blank-slate': 'Blank Slate',
  'first-light': 'First Light',
  gaffer: 'Gradient',
}

/**
 * Fixed-UUID cast users, pre-seeded in supabase/seed.sql, so scenarios can
 * attribute rows across identities (issues.created_by) before those personas
 * have ever been switched to.
 */
export const CAST = {
  member: '00000000-0000-4000-8000-000000000002',
  lead: '00000000-0000-4000-8000-000000000003',
  owner: '00000000-0000-4000-8000-000000000004', // enterprise-admin
  guest: '00000000-0000-4000-8000-000000000005',
  founder: '00000000-0000-4000-8000-000000000006',
} as const

/** Adapter hook: resolve the persona's workspace by slug and reconcile membership. */
export async function ensureOrgMembership({
  admin,
  persona,
  userId,
}: {
  admin: SupabaseClient
  persona: Persona
  userId: string
}): Promise<{ orgId?: string }> {
  const slug = persona.identity.org
  if (!slug) return {}

  const { data: org, error: orgError } = await admin
    .from('orgs')
    .upsert({ slug, name: ORG_NAMES[slug] ?? slug }, { onConflict: 'slug' })
    .select('id')
    .single()
  if (orgError) throw new Error(`ensureOrgMembership orgs upsert: ${orgError.message}`)

  const { error: memberError } = await admin
    .from('members')
    .upsert(
      { org_id: org.id, user_id: userId, role: persona.identity.orgRole ?? 'member' },
      { onConflict: 'org_id,user_id' },
    )
  if (memberError) throw new Error(`ensureOrgMembership members upsert: ${memberError.message}`)

  return { orgId: org.id as string }
}

interface BillingPatch {
  plan: 'trial' | 'pro' | 'enterprise'
  trial_ends_at?: string | null
  card_status: 'none' | 'valid' | 'expired'
  seats: number
}

async function setBilling(db: SupabaseClient, orgId: string, patch: BillingPatch): Promise<void> {
  const { error } = await db
    .from('billing_state')
    .upsert({ org_id: orgId, ...patch, updated_at: new Date().toISOString() })
  if (error) throw new Error(`seed billing_state: ${error.message}`)
}

type ProjectStatus = 'planned' | 'in_progress' | 'paused' | 'completed'

/**
 * Replace-set semantics: converge the workspace's projects to exactly these
 * rows. Returns name→id so issue seeds can attach to projects.
 */
async function setProjects(
  db: SupabaseClient,
  orgId: string,
  rows: Array<{ name: string; status: ProjectStatus; client_visible?: boolean }>,
): Promise<Record<string, string>> {
  const { error: delError } = await db.from('projects').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed projects (clear): ${delError.message}`)
  if (rows.length === 0) return {}
  // PostgREST bulk inserts null missing keys (not column defaults) when any
  // row in the batch carries them — make client_visible explicit.
  const { data, error } = await db
    .from('projects')
    .insert(rows.map((r) => ({ org_id: orgId, client_visible: false, ...r })))
    .select('id, name')
  if (error) throw new Error(`seed projects (insert): ${error.message}`)
  return Object.fromEntries((data ?? []).map((p) => [p.name as string, p.id as string]))
}

type IssueStatus = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done'
type IssuePriority = 'none' | 'low' | 'medium' | 'high' | 'urgent'

interface IssueSeed {
  title: string
  status: IssueStatus
  priority?: IssuePriority
  assignee?: string
  /** Project NAME (resolved via the setProjects map); undefined = no project. */
  project?: string
  created_by?: string
}

/** Replace-set: converge the workspace's issues to exactly these rows, numbered 1..n. */
async function setIssues(
  db: SupabaseClient,
  orgId: string,
  projectIds: Record<string, string>,
  rows: IssueSeed[],
): Promise<void> {
  const { error: delError } = await db.from('issues').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed issues (clear): ${delError.message}`)
  if (rows.length === 0) return
  const { error } = await db.from('issues').insert(
    rows.map((r, i) => ({
      org_id: orgId,
      number: i + 1,
      title: r.title,
      status: r.status,
      priority: r.priority ?? 'none',
      assignee: r.assignee ?? null,
      project_id: r.project ? (projectIds[r.project] ?? null) : null,
      created_by: r.created_by ?? null,
    })),
  )
  if (error) throw new Error(`seed issues (insert): ${error.message}`)
}

async function setInvoices(
  db: SupabaseClient,
  orgId: string,
  rows: Array<{ number: string; amount_cents: number; status: 'paid' | 'open' | 'failed'; issued_at: string }>,
): Promise<void> {
  const { error: delError } = await db.from('invoices').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed invoices (clear): ${delError.message}`)
  if (rows.length > 0) {
    const { error } = await db.from('invoices').insert(rows.map((r) => ({ org_id: orgId, ...r })))
    if (error) throw new Error(`seed invoices (insert): ${error.message}`)
  }
}

async function setTeammates(
  db: SupabaseClient,
  orgId: string,
  rows: Array<{ email: string; display_name: string; role: string }>,
): Promise<void> {
  const { error: delError } = await db.from('teammates').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed teammates (clear): ${delError.message}`)
  if (rows.length > 0) {
    const { error } = await db.from('teammates').insert(rows.map((r) => ({ org_id: orgId, ...r })))
    if (error) throw new Error(`seed teammates (insert): ${error.message}`)
  }
}

async function setWizard(
  db: SupabaseClient,
  orgId: string,
  patch: {
    current_step: number
    completed_at?: string | null
    studio_profile?: Record<string, unknown>
    first_production?: string | null
    invited_emails?: string[]
  } | null,
): Promise<void> {
  if (patch === null) {
    const { error } = await db.from('org_onboarding').delete().eq('org_id', orgId)
    if (error) throw new Error(`seed org_onboarding (clear): ${error.message}`)
    return
  }
  const { error } = await db
    .from('org_onboarding')
    .upsert({ org_id: orgId, ...patch, updated_at: new Date().toISOString() })
  if (error) throw new Error(`seed org_onboarding: ${error.message}`)
}

async function clearFlows(db: SupabaseClient, orgId: string): Promise<void> {
  await Promise.all([
    setIssues(db, orgId, {}, []),
    setInvoices(db, orgId, []),
    setTeammates(db, orgId, []),
    setWizard(db, orgId, null),
  ])
}

function requireOrg(ctx: SeedCtx): string {
  if (!ctx.orgId) throw new Error(`scenario for persona '${ctx.persona.id}' needs a workspace`)
  return ctx.orgId
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

export const seeds: Record<string, (ctx: SeedCtx) => Promise<void>> = {
  /** Day 13 of a 14-day trial, no card on file — one day before the cliff. */
  'trial-13-no-card': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    // Two calendar days on the clock == you are on day 13 of 14. Independent
    // tables converge in parallel (issues chain behind projects for the ids);
    // replace-set semantics make ordering within each table irrelevant.
    await Promise.all([
      setBilling(db, orgId, {
        plan: 'trial',
        trial_ends_at: daysFromNow(2),
        card_status: 'none',
        seats: 1,
      }),
      setProjects(db, orgId, [
        { name: 'MVP', status: 'in_progress' },
        { name: 'Landing page', status: 'planned' },
      ]).then((projects) =>
        setIssues(db, orgId, projects, [
          { title: 'Wire up Stripe test mode', status: 'in_progress', priority: 'urgent', assignee: 'You', project: 'MVP' },
          { title: 'Auth: magic-link emails land in spam', status: 'todo', priority: 'high', project: 'MVP' },
          { title: 'Waitlist form on the landing page', status: 'todo', priority: 'medium', project: 'Landing page' },
          { title: 'Pick a logo (again)', status: 'backlog', priority: 'low' },
          { title: 'Deploy preview environment', status: 'done', priority: 'medium', assignee: 'You', project: 'MVP' },
        ]),
      ),
      setInvoices(db, orgId, []),
      setTeammates(db, orgId, []),
      setWizard(db, orgId, null),
    ])
  },

  /**
   * The rich shared world: FOUR personas (owner/lead/member/guest) run this
   * same scenario against the same workspace. What differs per identity is
   * pure RLS — same queries, different rows.
   */
  'meridian-full': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    const billingDone = setBilling(db, orgId, {
      plan: 'enterprise',
      trial_ends_at: null,
      card_status: 'valid',
      seats: 250,
    })
    const projects = await setProjects(db, orgId, [
      { name: 'Platform 2.0', status: 'in_progress', client_visible: true },
      { name: 'Customer portal', status: 'in_progress', client_visible: true },
      { name: 'Internal tools', status: 'in_progress' },
      { name: 'Legacy migration', status: 'completed' },
    ])
    // Issues split across shared and private projects: the guest persona sees
    // exactly the client_visible slice — same query, fewer rows.
    const issuesDone = setIssues(db, orgId, projects, [
      { title: 'SSO: Okta group mapping drops nested groups', status: 'in_progress', priority: 'urgent', assignee: 'Priya Kapoor', project: 'Platform 2.0', created_by: CAST.lead },
      { title: 'Portal uploads fail over 100 MB', status: 'in_review', priority: 'high', assignee: 'Sam Okafor', project: 'Customer portal', created_by: CAST.member },
      { title: 'Audit log export to CSV', status: 'todo', priority: 'medium', project: 'Platform 2.0', created_by: CAST.lead },
      { title: 'Dark mode for the portal', status: 'backlog', priority: 'low', project: 'Customer portal', created_by: CAST.member },
      { title: 'Rotate the staging DB credentials', status: 'todo', priority: 'urgent', assignee: 'Dana Whit', project: 'Internal tools', created_by: CAST.owner },
      { title: 'Deploy bot posts to the wrong channel', status: 'in_progress', priority: 'medium', assignee: 'Sam Okafor', project: 'Internal tools', created_by: CAST.member },
      { title: 'On-call runbook is out of date', status: 'backlog', priority: 'medium', project: 'Internal tools', created_by: CAST.lead },
      { title: 'Decommission the v1 API gateway', status: 'done', priority: 'high', assignee: 'Priya Kapoor', project: 'Legacy migration', created_by: CAST.lead },
      { title: 'Archive the old admin console', status: 'done', priority: 'medium', project: 'Legacy migration', created_by: CAST.owner },
      { title: 'Portal: empty state for zero invoices', status: 'todo', priority: 'low', project: 'Customer portal', created_by: CAST.member },
    ])
    const invoicesDone = setInvoices(
      db,
      orgId,
      [1, 2, 3, 4, 5, 6].map((m) => ({
        number: `MER-2026-${String(m).padStart(3, '0')}`,
        amount_cents: 1250000,
        status: 'paid' as const,
        issued_at: `2026-${String(m).padStart(2, '0')}-01`,
      })),
    )
    const teammatesDone = setTeammates(db, orgId, [
      { email: 'enterprise-admin@personas.local', display_name: 'Alex Meridian', role: 'owner' },
      { email: 'meridian-producer@personas.local', display_name: 'Priya Kapoor', role: 'lead' },
      { email: 'meridian-crew@personas.local', display_name: 'Sam Okafor', role: 'member' },
      { email: 'meridian-client@personas.local', display_name: 'Northbank Capital', role: 'guest' },
      { email: 'infra@meridian.example', display_name: 'Lee Tran', role: 'member' },
      { email: 'design@meridian.example', display_name: 'Nia Vance', role: 'member' },
      { email: 'platform@meridian.example', display_name: 'Marco Reyes', role: 'lead' },
      { email: 'ops@meridian.example', display_name: 'Dana Whit', role: 'admin' },
    ])
    await Promise.all([billingDone, issuesDone, invoicesDone, teammatesDone, setWizard(db, orgId, null)])
  },

  /** Dunning: paid plan, card expired, payment retry pending. */
  'expired-card': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await Promise.all([
      setBilling(db, orgId, {
        plan: 'pro',
        trial_ends_at: null,
        card_status: 'expired',
        seats: 12,
      }),
      setProjects(db, orgId, [
        { name: 'Q3 roadmap', status: 'in_progress' },
        { name: 'Mobile rewrite', status: 'planned' },
      ]).then((projects) =>
        setIssues(db, orgId, projects, [
          { title: 'Ship the usage-based billing page', status: 'in_progress', priority: 'high', project: 'Q3 roadmap' },
          { title: 'Spike: React Native vs native rewrite', status: 'todo', priority: 'medium', project: 'Mobile rewrite' },
          { title: 'Churn email sequence', status: 'backlog', priority: 'low', project: 'Q3 roadmap' },
        ]),
      ),
      // Dunning with receipts: a paid history ending in the failed retry.
      setInvoices(db, orgId, [
        { number: 'SUN-2026-014', amount_cents: 490000, status: 'paid', issued_at: '2026-04-01' },
        { number: 'SUN-2026-015', amount_cents: 490000, status: 'paid', issued_at: '2026-05-01' },
        { number: 'SUN-2026-016', amount_cents: 490000, status: 'paid', issued_at: '2026-06-01' },
        { number: 'SUN-2026-017', amount_cents: 490000, status: 'failed', issued_at: '2026-07-01' },
      ]),
      setTeammates(db, orgId, []),
      setWizard(db, orgId, null),
    ])
  },

  /** Brand-new workspace, nothing seeded — the most under-QA'd surface. */
  'empty-state': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await setBilling(db, orgId, {
      plan: 'trial',
      trial_ends_at: daysFromNow(14),
      card_status: 'none',
      seats: 1,
    })
    await setProjects(db, orgId, [])
    await clearFlows(db, orgId)
  },

  /** Pro plan at its seat ceiling: the invite path is visibly blocked. */
  'seats-full': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await Promise.all([
      setBilling(db, orgId, { plan: 'pro', trial_ends_at: null, card_status: 'valid', seats: 5 }),
      setProjects(db, orgId, [
        { name: 'Console', status: 'in_progress' },
        { name: 'Docs site', status: 'in_progress' },
      ]).then((projects) =>
        setIssues(db, orgId, projects, [
          { title: 'Command palette can lose focus', status: 'in_progress', priority: 'high', assignee: 'Ana Duarte', project: 'Console' },
          { title: 'Versioned docs for the v3 SDK', status: 'todo', priority: 'medium', assignee: 'Kim Seo', project: 'Docs site' },
          { title: 'Search index rebuild is slow', status: 'in_review', priority: 'medium', assignee: 'Ravi Nair', project: 'Docs site' },
        ]),
      ),
      setTeammates(db, orgId, [
        { email: 'pro@personas.local', display_name: 'Jordan Hale', role: 'admin' },
        { email: 'frontend@console.example', display_name: 'Ana Duarte', role: 'member' },
        { email: 'docs@console.example', display_name: 'Kim Seo', role: 'member' },
        { email: 'backend@console.example', display_name: 'Ravi Nair', role: 'member' },
        { email: 'eng-lead@console.example', display_name: 'Beth Cole', role: 'lead' },
      ]),
      setInvoices(db, orgId, []),
      setWizard(db, orgId, null),
    ])
  },

  /** Frozen mid-onboarding: step 2 of 4, progress persisted server-side. */
  'wizard-step-2': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await Promise.all([
      setBilling(db, orgId, {
        plan: 'trial',
        trial_ends_at: daysFromNow(14),
        card_status: 'none',
        seats: 1,
      }),
      setProjects(db, orgId, []),
      setWizard(db, orgId, {
        current_step: 2,
        completed_at: null,
        studio_profile: { name: 'First Light', kind: 'startup' },
        first_production: null,
        invited_emails: [],
      }),
      setIssues(db, orgId, {}, []),
      setInvoices(db, orgId, []),
      setTeammates(db, orgId, []),
    ])
  },

  /** Day zero for the founder identity — same email as org-established. */
  'org-empty': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await setBilling(db, orgId, {
      plan: 'trial',
      trial_ends_at: daysFromNow(14),
      card_status: 'none',
      seats: 1,
    })
    await setProjects(db, orgId, [])
    await clearFlows(db, orgId)
  },

  /** Year one for the SAME founder identity: scenario is a separate axis. */
  'org-established': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    const billingDone = setBilling(db, orgId, { plan: 'pro', trial_ends_at: null, card_status: 'valid', seats: 10 })
    const projects = await setProjects(db, orgId, [
      { name: 'Gradient v1', status: 'completed' },
      { name: 'Billing revamp', status: 'completed' },
      { name: 'Design system', status: 'in_progress' },
      { name: 'API v2', status: 'in_progress' },
      { name: 'Mobile app', status: 'in_progress' },
      { name: 'Self-serve onboarding', status: 'planned' },
      { name: 'EU data residency', status: 'planned' },
      { name: 'Growth experiments', status: 'paused' },
    ])
    const issuesDone = setIssues(db, orgId, projects, [
      { title: 'Token names drifted from Figma', status: 'in_progress', priority: 'medium', assignee: 'Toni Vega', project: 'Design system' },
      { title: 'Cursor pagination for /events', status: 'in_review', priority: 'high', assignee: 'Jo Barnes', project: 'API v2' },
      { title: 'Push notifications: Android channel setup', status: 'todo', priority: 'medium', project: 'Mobile app' },
      { title: 'Deprecate the v1 webhook signatures', status: 'todo', priority: 'high', project: 'API v2' },
      { title: 'Offline mode spike', status: 'backlog', priority: 'low', project: 'Mobile app' },
      { title: 'Invoice PDFs render blank in Safari', status: 'done', priority: 'urgent', assignee: 'Rowan Ashe', project: 'Billing revamp', created_by: CAST.founder },
      { title: 'Proration credits round the wrong way', status: 'done', priority: 'high', assignee: 'Rowan Ashe', project: 'Billing revamp', created_by: CAST.founder },
      { title: 'Component docs: empty-state gallery', status: 'backlog', priority: 'low', project: 'Design system' },
    ])
    const invoicesDone = setInvoices(
      db,
      orgId,
      [2, 3, 4, 5, 6, 7].map((m) => ({
        number: `GRA-2026-${String(m).padStart(3, '0')}`,
        amount_cents: 240000,
        status: 'paid' as const,
        issued_at: `2026-${String(m).padStart(2, '0')}-01`,
      })),
    )
    const teammatesDone = setTeammates(db, orgId, [
      { email: 'founder@personas.local', display_name: 'Rowan Ashe', role: 'owner' },
      { email: 'ops@gradient.example', display_name: 'Casey Bloom', role: 'admin' },
      { email: 'design@gradient.example', display_name: 'Toni Vega', role: 'member' },
      { email: 'api@gradient.example', display_name: 'Jo Barnes', role: 'member' },
      { email: 'mobile@gradient.example', display_name: 'Max Ito', role: 'member' },
      { email: 'northbank@clients.example', display_name: 'Northbank Capital', role: 'guest' },
    ])
    await Promise.all([billingDone, issuesDone, invoicesDone, teammatesDone, setWizard(db, orgId, null)])
  },
}
