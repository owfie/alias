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
  'trial-co': 'Trial Co Pictures',
  meridian: 'Meridian Studios',
  sunset: 'Sunset Features',
  'blank-slate': 'Blank Slate Films',
  halcyon: 'Halcyon Post',
  'first-light': 'First Light Films',
  gaffer: 'Gaffer & Grip Co',
}

/**
 * Fixed-UUID cast users, pre-seeded in supabase/seed.sql, so scenarios can
 * attribute rows across identities (who submitted, who reviewed) before those
 * personas have ever been switched to.
 */
export const CAST = {
  crew: '00000000-0000-4000-8000-000000000002',
  producer: '00000000-0000-4000-8000-000000000003',
  owner: '00000000-0000-4000-8000-000000000004', // enterprise-admin
  client: '00000000-0000-4000-8000-000000000005',
  founder: '00000000-0000-4000-8000-000000000006',
} as const

/** Adapter hook: resolve the persona's org by slug and reconcile membership. */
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

/** Replace-set semantics: converge the org's projects to exactly these rows. */
async function setProjects(
  db: SupabaseClient,
  orgId: string,
  rows: Array<{ name: string; status: string; client_visible?: boolean }>,
): Promise<void> {
  const { error: delError } = await db.from('projects').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed projects (clear): ${delError.message}`)
  if (rows.length > 0) {
    // PostgREST bulk inserts null missing keys (not column defaults) when any
    // row in the batch carries them — make client_visible explicit.
    const { error } = await db
      .from('projects')
      .insert(rows.map((r) => ({ org_id: orgId, client_visible: false, ...r })))
    if (error) throw new Error(`seed projects (insert): ${error.message}`)
  }
}

/** Replace-set: converge the org's change requests to exactly these rows. */
async function setChangeRequests(
  db: SupabaseClient,
  orgId: string,
  rows: Array<{
    kind: 'budget' | 'schedule'
    title: string
    body?: string
    amount_cents?: number
    status: 'submitted' | 'reviewed' | 'approved' | 'rejected'
    submitted_by: string
    reviewed_by?: string
    approved_by?: string
  }>,
): Promise<void> {
  const { error: delError } = await db.from('change_requests').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed change_requests (clear): ${delError.message}`)
  if (rows.length > 0) {
    // Same PostgREST batch caveat as setProjects: body is NOT NULL DEFAULT ''.
    const { error } = await db
      .from('change_requests')
      .insert(rows.map((r) => ({ org_id: orgId, body: '', ...r })))
    if (error) throw new Error(`seed change_requests (insert): ${error.message}`)
  }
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

/** Scenarios that predate the flow tables converge those to empty. */
async function clearFlows(db: SupabaseClient, orgId: string): Promise<void> {
  await setChangeRequests(db, orgId, [])
  await setInvoices(db, orgId, [])
  await setTeammates(db, orgId, [])
  await setWizard(db, orgId, null)
}

function requireOrg(ctx: SeedCtx): string {
  if (!ctx.orgId) throw new Error(`scenario for persona '${ctx.persona.id}' needs an org`)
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
    // Two calendar days on the clock == you are on day 13 of 14.
    await setBilling(db, orgId, {
      plan: 'trial',
      trial_ends_at: daysFromNow(2),
      card_status: 'none',
      seats: 1,
    })
    await setProjects(db, orgId, [
      { name: 'First Feature', status: 'development' },
      { name: 'Sizzle Reel', status: 'pre-production' },
    ])
    await clearFlows(db, orgId)
  },

  /**
   * The rich shared world: FOUR personas (owner/producer/crew/client-viewer)
   * run this same scenario against the same org. What differs per identity is
   * pure RLS — same queries, different rows.
   */
  'meridian-full': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await setBilling(db, orgId, {
      plan: 'enterprise',
      trial_ends_at: null,
      card_status: 'valid',
      seats: 250,
    })
    await setProjects(db, orgId, [
      { name: 'Meridian Slate 2026', status: 'in-production', client_visible: true },
      { name: 'Northern Light', status: 'post-production', client_visible: true },
      { name: 'The Second Unit', status: 'in-production' },
      { name: 'Wrap Party', status: 'wrapped' },
    ])
    await setChangeRequests(db, orgId, [
      {
        kind: 'budget',
        title: 'Night-shoot overtime for The Second Unit',
        body: 'Two extra nights on the dockside location. Crew turnaround forces overtime rates.',
        amount_cents: 1840000,
        status: 'submitted',
        submitted_by: CAST.crew,
      },
      {
        kind: 'schedule',
        title: 'Reshoot window: Northern Light finale',
        body: 'Weather cover collapsed; finale needs a 4-day slip into the color pass window.',
        status: 'reviewed',
        submitted_by: CAST.crew,
        reviewed_by: CAST.producer,
      },
      // History attributed to the producer so the crew persona's RLS view
      // (own submissions only) is visibly smaller than the producer's queue.
      {
        kind: 'budget',
        title: 'Stunt rigging upgrade',
        amount_cents: 620000,
        status: 'approved',
        submitted_by: CAST.producer,
        reviewed_by: CAST.producer,
        approved_by: CAST.owner,
      },
      {
        kind: 'budget',
        title: 'Second catering truck',
        amount_cents: 410000,
        status: 'approved',
        submitted_by: CAST.producer,
        reviewed_by: CAST.producer,
        approved_by: CAST.owner,
      },
      {
        kind: 'schedule',
        title: 'Move wrap party up a week',
        status: 'rejected',
        submitted_by: CAST.producer,
        reviewed_by: CAST.producer,
        approved_by: CAST.owner,
      },
    ])
    await setInvoices(
      db,
      orgId,
      [1, 2, 3, 4, 5, 6].map((m) => ({
        number: `MER-2026-${String(m).padStart(3, '0')}`,
        amount_cents: 1250000,
        status: 'paid' as const,
        issued_at: `2026-${String(m).padStart(2, '0')}-01`,
      })),
    )
    await setTeammates(db, orgId, [
      { email: 'enterprise-admin@personas.local', display_name: 'Alex Meridian', role: 'owner' },
      { email: 'meridian-producer@personas.local', display_name: 'Priya Kapoor', role: 'producer' },
      { email: 'meridian-crew@personas.local', display_name: 'Sam Okafor', role: 'crew' },
      { email: 'meridian-client@personas.local', display_name: 'Financier LLP', role: 'client-viewer' },
      { email: 'gaffer@meridian.example', display_name: 'Lee Tran', role: 'crew' },
      { email: 'sound@meridian.example', display_name: 'Nia Vance', role: 'crew' },
      { email: 'post@meridian.example', display_name: 'Marco Reyes', role: 'producer' },
      { email: 'ops@meridian.example', display_name: 'Dana Whit', role: 'admin' },
    ])
    await setWizard(db, orgId, null)
  },

  /** Dunning: paid plan, card expired, payment retry pending. */
  'expired-card': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await setBilling(db, orgId, {
      plan: 'pro',
      trial_ends_at: null,
      card_status: 'expired',
      seats: 12,
    })
    await setProjects(db, orgId, [
      { name: 'Sunset Boulevard Redux', status: 'in-production' },
      { name: 'Last Light', status: 'development' },
    ])
    // Dunning with receipts: a paid history ending in the failed retry.
    await setInvoices(db, orgId, [
      { number: 'SUN-2026-014', amount_cents: 490000, status: 'paid', issued_at: '2026-04-01' },
      { number: 'SUN-2026-015', amount_cents: 490000, status: 'paid', issued_at: '2026-05-01' },
      { number: 'SUN-2026-016', amount_cents: 490000, status: 'paid', issued_at: '2026-06-01' },
      { number: 'SUN-2026-017', amount_cents: 490000, status: 'failed', issued_at: '2026-07-01' },
    ])
    await setChangeRequests(db, orgId, [])
    await setTeammates(db, orgId, [])
    await setWizard(db, orgId, null)
  },

  /** Brand-new org, nothing seeded — the most under-QA'd surface. */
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
    await setBilling(db, orgId, { plan: 'pro', trial_ends_at: null, card_status: 'valid', seats: 5 })
    await setProjects(db, orgId, [
      { name: 'Halcyon Days', status: 'in-production' },
      { name: 'Afterglow', status: 'post-production' },
    ])
    await setTeammates(db, orgId, [
      { email: 'seats-full@personas.local', display_name: 'Jordan Hale', role: 'admin' },
      { email: 'colorist@halcyon.example', display_name: 'Ana Duarte', role: 'crew' },
      { email: 'online@halcyon.example', display_name: 'Kim Seo', role: 'crew' },
      { email: 'audio@halcyon.example', display_name: 'Ravi Nair', role: 'crew' },
      { email: 'super@halcyon.example', display_name: 'Beth Cole', role: 'producer' },
    ])
    await setChangeRequests(db, orgId, [])
    await setInvoices(db, orgId, [])
    await setWizard(db, orgId, null)
  },

  /** Frozen mid-onboarding: step 2 of 4, progress persisted server-side. */
  'wizard-step-2': async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await setBilling(db, orgId, {
      plan: 'trial',
      trial_ends_at: daysFromNow(14),
      card_status: 'none',
      seats: 1,
    })
    await setProjects(db, orgId, [])
    await setWizard(db, orgId, {
      current_step: 2,
      completed_at: null,
      studio_profile: { name: 'First Light Films', kind: 'indie' },
      first_production: null,
      invited_emails: [],
    })
    await setChangeRequests(db, orgId, [])
    await setInvoices(db, orgId, [])
    await setTeammates(db, orgId, [])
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
    await setBilling(db, orgId, { plan: 'pro', trial_ends_at: null, card_status: 'valid', seats: 10 })
    await setProjects(db, orgId, [
      { name: 'Gaffer Reel Vol. 1', status: 'wrapped' },
      { name: 'The Rig', status: 'wrapped' },
      { name: 'Blackout', status: 'post-production' },
      { name: 'Overtime', status: 'in-production' },
      { name: 'Best Boy', status: 'in-production' },
      { name: 'Dolly Shot', status: 'pre-production' },
      { name: 'Key Light', status: 'development' },
      { name: 'Magic Hour II', status: 'development' },
    ])
    await setInvoices(
      db,
      orgId,
      [2, 3, 4, 5, 6, 7].map((m) => ({
        number: `GAF-2026-${String(m).padStart(3, '0')}`,
        amount_cents: 240000,
        status: 'paid' as const,
        issued_at: `2026-${String(m).padStart(2, '0')}-01`,
      })),
    )
    await setTeammates(db, orgId, [
      { email: 'founder@personas.local', display_name: 'Rowan Ashe', role: 'owner' },
      { email: 'ops@gaffer.example', display_name: 'Casey Bloom', role: 'admin' },
      { email: 'edit@gaffer.example', display_name: 'Toni Vega', role: 'crew' },
      { email: 'cam@gaffer.example', display_name: 'Jo Barnes', role: 'crew' },
      { email: 'sound@gaffer.example', display_name: 'Max Ito', role: 'crew' },
      { email: 'client@gaffer.example', display_name: 'Northbank Capital', role: 'client-viewer' },
    ])
    await setChangeRequests(db, orgId, [
      {
        kind: 'budget',
        title: 'Camera package upgrade for Overtime',
        amount_cents: 380000,
        status: 'approved',
        submitted_by: CAST.founder,
        reviewed_by: CAST.founder,
        approved_by: CAST.founder,
      },
    ])
    await setWizard(db, orgId, null)
  },
}
