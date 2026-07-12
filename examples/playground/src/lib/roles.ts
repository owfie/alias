export type Role = 'owner' | 'admin' | 'producer' | 'crew' | 'client-viewer'
export type Plan = 'trial' | 'pro' | 'enterprise'

/**
 * Single source of truth for what each role's UI shows. This derives CHROME
 * only — the enforcement lives in RLS (see the roles_and_flows migration):
 * a forged request past any of these flags still gets zero rows / a refused
 * write from Postgres.
 */
export interface Capabilities {
  seeBilling: boolean
  seeInvoices: boolean
  seeTeam: boolean
  manageTeam: boolean
  seeApprovals: boolean
  review: boolean
  /** Owner-only: final approval on the change-request chain. */
  approve: boolean
  /** Owner-only: delete the org. */
  dangerZone: boolean
}

/** Approvals are a paid-plan feature — the plan-gating demo. */
export function planHasApprovals(plan: Plan): boolean {
  return plan !== 'trial'
}

export function capabilities(role: Role, plan: Plan): Capabilities {
  const staff = role !== 'client-viewer'
  const managers = role === 'owner' || role === 'admin'
  return {
    seeBilling: managers,
    seeInvoices: managers,
    seeTeam: staff,
    manageTeam: managers,
    seeApprovals: staff && planHasApprovals(plan),
    review: managers || role === 'producer',
    approve: role === 'owner',
    dangerZone: role === 'owner',
  }
}
