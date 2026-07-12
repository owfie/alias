import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { inviteTeammate } from './actions'
import styles from './team.module.scss'

interface Teammate {
  id: string
  email: string
  display_name: string
  role: string
  invited_at: string
}

export default async function TeamPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  if (!ctx.can.seeTeam) {
    return (
      <section>
        <header className={styles.head}>
          <h1>Team</h1>
        </header>
        <div className={styles.blocked} data-testid="team-not-available">
          <p>The roster isn&apos;t part of your view of this workspace.</p>
        </div>
      </section>
    )
  }

  const supabase = await createClient()
  const [{ data: teammates }, { data: billing }] = await Promise.all([
    supabase.from('teammates').select('*').order('invited_at').returns<Teammate[]>(),
    supabase.from('billing_state').select('seats, plan').eq('org_id', ctx.org.id).maybeSingle(),
  ])

  const used = teammates?.length ?? 0
  const seats = billing?.seats ?? 1
  const full = used >= seats

  return (
    <section>
      <header className={styles.head}>
        <h1>Team</h1>
        <p className={styles.sub}>
          {ctx.org.name} · <span data-testid="seat-meter">{used} of {seats} seats in use</span>
        </p>
      </header>

      <div className={styles.meter} aria-hidden="true">
        <span style={{ width: `${Math.min(100, (used / Math.max(1, seats)) * 100)}%` }} data-full={full} />
      </div>

      {teammates && teammates.length > 0 ? (
        <ul className={styles.list} data-testid="team-list">
          {teammates.map((t) => (
            <li key={t.id} className={styles.row}>
              <span className={styles.name}>{t.display_name}</span>
              <span className={styles.email}>{t.email}</span>
              <span className={styles.roleChip} data-role={t.role}>
                {t.role}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty} data-testid="team-empty">
          <p>Nobody on the call sheet yet.</p>
        </div>
      )}

      {ctx.can.manageTeam ? (
        full ? (
          <div className={styles.banner} data-tone="warn" data-testid="invite-blocked">
            <strong>All seats are in use.</strong> Free a seat or{' '}
            <Link href="/settings/billing">upgrade the plan</Link> to invite more people.
          </div>
        ) : (
          <div className={styles.card}>
            <h2>Invite someone</h2>
            <form action={inviteTeammate} className={styles.form}>
              <input name="email" type="email" required placeholder="email@example.com" />
              <input name="display_name" placeholder="Name (optional)" />
              <select name="role" defaultValue="crew">
                <option value="admin">admin</option>
                <option value="producer">producer</option>
                <option value="crew">crew</option>
                <option value="client-viewer">client-viewer</option>
              </select>
              <button type="submit" data-testid="invite-cta">
                Invite
              </button>
            </form>
          </div>
        )
      ) : (
        <p className={styles.readOnly}>Read-only: only owners and admins manage the roster.</p>
      )}
    </section>
  )
}
