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

/** Current user + their org membership (personas belong to exactly one org). */
export async function getOrgContext(): Promise<OrgContext | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: membership } = await supabase
    .from('members')
    .select('role, org:orgs(id, slug, name)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  if (!membership?.org) return null

  const org = membership.org as unknown as OrgContext['org']
  const role = membership.role as Role

  // Plan drives feature gating. billing_state reads are membership-scoped
  // (only invoices are role-gated), so every role can resolve its plan.
  const { data: billing } = await supabase
    .from('billing_state')
    .select('plan')
    .eq('org_id', org.id)
    .maybeSingle()
  const plan = ((billing?.plan as Plan | undefined) ?? 'pro') satisfies Plan

  return {
    userEmail: user.email ?? user.id,
    userId: user.id,
    role,
    plan,
    can: capabilities(role, plan),
    org,
  }
}
