import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { capabilities, type Capabilities, type Plan, type Role } from '@/lib/roles'

export interface OrgContext {
  userEmail: string
  userId: string
  role: Role
  plan: Plan
  can: Capabilities
  org: { id: string; slug: string; name: string }
}

interface MembershipRow {
  role: string
  org: {
    id: string
    slug: string
    name: string
    // One-to-one embed (billing_state.org_id is its PK) — PostgREST returns
    // an object, but stay defensive in case detection degrades to an array.
    billing_state: { plan: string } | Array<{ plan: string }> | null
  } | null
}

/**
 * Current user + their workspace membership (personas belong to exactly one
 * workspace). React-cached: layout, page, and server actions in the same
 * request share one resolution instead of re-querying. The billing plan rides
 * the same query — billing_state reads are membership-scoped (only invoices
 * are role-gated), so every role can resolve its plan.
 */
export const getOrgContext = cache(async (): Promise<OrgContext | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data } = await supabase
    .from('members')
    .select('role, org:orgs(id, slug, name, billing_state(plan))')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  const membership = data as MembershipRow | null
  if (!membership?.org) return null

  const { billing_state, ...org } = membership.org
  const role = membership.role as Role
  const billing = Array.isArray(billing_state) ? billing_state[0] : billing_state
  const plan = ((billing?.plan as Plan | undefined) ?? 'pro') satisfies Plan

  return {
    userEmail: user.email ?? user.id,
    userId: user.id,
    role,
    plan,
    can: capabilities(role, plan),
    org,
  }
})
