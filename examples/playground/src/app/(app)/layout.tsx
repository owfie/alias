import type { ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { SignOutButton } from './SignOutButton'
import styles from './shell.module.scss'

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // Owners/admins with an unfinished onboarding wizard land back in it —
  // progress is server-side state, which is why mid-wizard personas exist.
  // (/onboarding lives outside this layout group; no redirect loop.)
  if (ctx.can.manageTeam) {
    const supabase = await createClient()
    const { data: onboarding } = await supabase
      .from('org_onboarding')
      .select('completed_at')
      .eq('org_id', ctx.org.id)
      .maybeSingle()
    if (onboarding && onboarding.completed_at === null) redirect('/onboarding')
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true" />
          <span className={styles.name}>Backlot</span>
          <span className={styles.org} data-testid="org-name">
            {ctx.org.name}
          </span>
          <span className={styles.role} data-testid="org-role">
            {ctx.role}
          </span>
        </div>
        <nav className={styles.nav} aria-label="Primary">
          <Link href="/projects" data-testid="nav-productions">
            Productions
          </Link>
          {ctx.can.seeApprovals ? (
            <Link href="/approvals" data-testid="nav-approvals">
              Approvals
            </Link>
          ) : null}
          {ctx.can.seeTeam ? (
            <Link href="/team" data-testid="nav-team">
              Team
            </Link>
          ) : null}
          {ctx.can.seeBilling ? (
            <Link href="/settings/billing" data-testid="nav-billing">
              Billing
            </Link>
          ) : null}
        </nav>
        <div className={styles.session}>
          <span className={styles.user} data-testid="session-email">
            {ctx.userEmail}
          </span>
          <SignOutButton />
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  )
}
