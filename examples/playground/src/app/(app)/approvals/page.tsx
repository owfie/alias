import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { castName } from '@/lib/cast'
import { money, type ChangeRequest } from '@/lib/approvals'
import { submitRequest } from './actions'
import styles from './approvals.module.scss'

export default async function ApprovalsPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // Feature gating is a PLAN property, not a role property.
  if (!ctx.can.seeApprovals) {
    return (
      <section>
        <header className={styles.head}>
          <h1>Approvals</h1>
        </header>
        <div className={styles.upsell} data-testid="plan-gate-upsell">
          <h2>Approvals are a Pro feature</h2>
          <p>
            Budget and schedule change requests with a producer review step and owner sign-off.
            Upgrade from your trial to turn on the chain.
          </p>
          <Link href="/settings/billing" className={styles.primaryLink}>
            See plans
          </Link>
        </div>
      </section>
    )
  }

  // No org/role filters: RLS decides what a crew member vs a producer sees.
  const supabase = await createClient()
  const { data: requests } = await supabase
    .from('change_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .returns<ChangeRequest[]>()

  const open = (requests ?? []).filter((r) => r.status === 'submitted' || r.status === 'reviewed')
  const closed = (requests ?? []).filter((r) => r.status === 'approved' || r.status === 'rejected')

  return (
    <section>
      <header className={styles.head}>
        <h1>Approvals</h1>
        <p className={styles.sub}>
          Crew submit, producers review, the owner signs. The queue below is whatever row-level
          security says <em>you</em> may see.
        </p>
      </header>

      {open.length + closed.length > 0 ? (
        <ul className={styles.list} data-testid="approvals-list">
          {[...open, ...closed].map((r) => (
            <li key={r.id}>
              <Link href={`/approvals/${r.id}`} className={styles.row} data-testid="approval-row">
                <span className={styles.kind} data-kind={r.kind}>
                  {r.kind}
                </span>
                <span className={styles.title}>{r.title}</span>
                <span className={styles.amount}>{money(r.amount_cents)}</span>
                <span className={styles.by}>{castName(r.submitted_by, ctx.userId)}</span>
                <span className={styles.status} data-status={r.status} data-testid="approval-status">
                  {r.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty} data-testid="approvals-empty">
          <h2>Queue&apos;s clear</h2>
          <p>No change requests yet{ctx.role === 'crew' ? ' from you' : ''}.</p>
        </div>
      )}

      <div className={styles.card}>
        <h2>Submit a change request</h2>
        <form action={submitRequest} className={styles.form}>
          <div className={styles.formRow}>
            <label>
              Type
              <select name="kind" defaultValue="budget">
                <option value="budget">Budget</option>
                <option value="schedule">Schedule</option>
              </select>
            </label>
            <label className={styles.grow}>
              Title
              <input name="title" required placeholder="What needs to change?" />
            </label>
            <label>
              Amount (USD, optional)
              <input name="amount" type="number" min="0" step="0.01" />
            </label>
          </div>
          <label>
            Details
            <textarea name="body" rows={2} placeholder="Why, and what does it cost if we don't?" />
          </label>
          <button type="submit" className={styles.primary} data-testid="submit-request">
            Submit for review
          </button>
        </form>
      </div>
    </section>
  )
}
