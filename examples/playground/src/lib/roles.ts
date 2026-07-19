export type Role = 'owner' | 'admin' | 'lead' | 'member' | 'guest'
export type Plan = 'trial' | 'pro' | 'enterprise'

/**
 * Single source of truth for what each role's UI shows. This derives CHROME
 * only — the enforcement lives in RLS (see the polynomial migration): a
 * forged request past any of these flags still gets zero rows / a refused
 * write from Postgres.
 */
export interface Capabilities {
  seeBilling: boolean
  seeInvoices: boolean
  seeMembers: boolean
  manageMembers: boolean
  /** Insights is a paid-plan feature — the plan-gating demo. */
  seeInsights: boolean
  /** Staff move issues across the board; guests are read-only. */
  moveIssues: boolean
  /** Leads and up delete issues. */
  deleteIssues: boolean
  /** Owner-only: delete the workspace. */
  dangerZone: boolean
}

export function planHasInsights(plan: Plan): boolean {
  return plan !== 'trial'
}

export function capabilities(role: Role, plan: Plan): Capabilities {
  const staff = role !== 'guest'
  const managers = role === 'owner' || role === 'admin'
  return {
    seeBilling: managers,
    seeInvoices: managers,
    seeMembers: staff,
    manageMembers: managers,
    seeInsights: staff && planHasInsights(plan),
    moveIssues: staff,
    deleteIssues: managers || role === 'lead',
    dangerZone: role === 'owner',
  }
}
