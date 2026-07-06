import type { ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getOrgContext } from '@/lib/data'
import { SignOutButton } from './SignOutButton'
import styles from './shell.module.scss'

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true" />
          <span className={styles.name}>Backlot</span>
          <span className={styles.org} data-testid="org-name">
            {ctx.org.name}
          </span>
        </div>
        <nav className={styles.nav} aria-label="Primary">
          <Link href="/projects">Productions</Link>
          <Link href="/settings/billing">Billing</Link>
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
