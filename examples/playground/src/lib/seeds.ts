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
}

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
  rows: Array<{ name: string; status: string }>,
): Promise<void> {
  const { error: delError } = await db.from('projects').delete().eq('org_id', orgId)
  if (delError) throw new Error(`seed projects (clear): ${delError.message}`)
  if (rows.length > 0) {
    const { error } = await db.from('projects').insert(rows.map((r) => ({ org_id: orgId, ...r })))
    if (error) throw new Error(`seed projects (insert): ${error.message}`)
  }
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
  },

  /** Full enterprise: seats, valid card, owner-only danger zone. */
  enterprise: async (ctx) => {
    const db = service()
    const orgId = requireOrg(ctx)
    await setBilling(db, orgId, {
      plan: 'enterprise',
      trial_ends_at: null,
      card_status: 'valid',
      seats: 250,
    })
    await setProjects(db, orgId, [
      { name: 'Meridian Slate 2026', status: 'in-production' },
      { name: 'Northern Light', status: 'post-production' },
      { name: 'The Second Unit', status: 'in-production' },
      { name: 'Wrap Party', status: 'wrapped' },
    ])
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
  },
}
