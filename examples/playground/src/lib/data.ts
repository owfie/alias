import { createClient } from '@/lib/supabase/server'

export interface OrgContext {
  userEmail: string
  role: 'owner' | 'admin' | 'member'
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

  return {
    userEmail: user.email ?? user.id,
    role: membership.role as OrgContext['role'],
    org: membership.org as unknown as OrgContext['org'],
  }
}
