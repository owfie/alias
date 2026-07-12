import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { planHasApprovals } from '@/lib/roles'
import styles from './billing.module.scss'

interface BillingState {
  plan: 'trial' | 'pro' | 'enterprise'
  trial_ends_at: string | null
  card_status: 'none' | 'valid' | 'expired'
  seats: number
}

const TRIAL_DAYS = 14

function trialDay(trialEndsAt: string | null): number {
  if (!trialEndsAt) return 1
  const msLeft = new Date(trialEndsAt).getTime() - Date.now()
  const daysLeft = Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)))
  return Math.min(TRIAL_DAYS, Math.max(1, TRIAL_DAYS - daysLeft + 1))
}

export default async function BillingPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  const supabase = await createClient()
  const [{ data: billing }, { count: memberCount }] = await Promise.all([
    supabase.from('billing_state').select('*').eq('org_id', ctx.org.id).maybeSingle<BillingState>(),
    supabase.from('members').select('*', { count: 'exact', head: true }).eq('org_id', ctx.org.id),
  ])

  return (
    <section>
      <header className={styles.head}>
        <h1>Billing</h1>
        <p className={styles.sub}>
          {ctx.org.name} · you are <strong data-testid="billing-role">{ctx.role}</strong>
        </p>
      </header>

      {!billing ? (
        <div className={styles.card} data-testid="billing-none">
          <p>No billing record yet for this company.</p>
        </div>
      ) : billing.card_status === 'expired' ? (
        <DunningView billing={billing} />
      ) : billing.plan === 'enterprise' ? (
        <EnterpriseView billing={billing} memberCount={memberCount ?? 0} isOwner={ctx.role === 'owner'} orgName={ctx.org.name} />
      ) : billing.plan === 'trial' ? (
        <TrialView billing={billing} />
      ) : (
        <ProView billing={billing} />
      )}

      {billing ? <PlanFeatures billing={billing} showInvoices={ctx.can.seeInvoices} /> : null}
    </section>
  )
}

function PlanFeatures({ billing, showInvoices }: { billing: BillingState; showInvoices: boolean }) {
  const approvals = planHasApprovals(billing.plan)
  return (
    <div className={styles.card} data-testid="plan-features">
      <h2>What this plan includes</h2>
      <ul className={styles.features}>
        <li data-included="true">Productions board</li>
        <li data-included={approvals} data-testid="feature-approvals">
          Approval chains {approvals ? '' : '— Pro and up'}
        </li>
        <li data-included="true">{billing.seats} seat{billing.seats === 1 ? '' : 's'}</li>
        <li data-included="true">Row-level security on every query</li>
      </ul>
      {showInvoices ? (
        <Link href="/settings/invoices" className={styles.invoicesLink} data-testid="invoices-link">
          View invoice history →
        </Link>
      ) : null}
    </div>
  )
}

function TrialView({ billing }: { billing: BillingState }) {
  const day = trialDay(billing.trial_ends_at)
  return (
    <div data-testid="billing-trial">
      <div className={styles.banner} data-tone="warn" data-testid="trial-banner">
        <strong>
          Trial — day <span data-testid="trial-day">{day}</span> of {TRIAL_DAYS}.
        </strong>{' '}
        {day >= TRIAL_DAYS - 1 ? 'Last call: your trial wraps tomorrow.' : 'Enjoy the run.'}
      </div>
      <div className={styles.card}>
        <h2>Your plan</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Plan</dt>
            <dd data-testid="plan-name">Trial</dd>
          </div>
          <div>
            <dt>Payment method</dt>
            <dd data-testid="card-status">No card on file</dd>
          </div>
        </dl>
        <button type="button" className={styles.primary} data-testid="upgrade-cta">
          Upgrade to Pro
        </button>
      </div>
    </div>
  )
}

function ProView({ billing }: { billing: BillingState }) {
  return (
    <div data-testid="billing-pro">
      <div className={styles.card}>
        <h2>Your plan</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Plan</dt>
            <dd data-testid="plan-name">Pro</dd>
          </div>
          <div>
            <dt>Payment method</dt>
            <dd data-testid="card-status">Card on file · valid</dd>
          </div>
          <div>
            <dt>Seats</dt>
            <dd>{billing.seats}</dd>
          </div>
        </dl>
        <button type="button" className={styles.ghost}>
          Manage plan
        </button>
      </div>
    </div>
  )
}

function DunningView({ billing }: { billing: BillingState }) {
  return (
    <div data-testid="billing-dunning">
      <div className={styles.banner} data-tone="danger" data-testid="dunning-banner">
        <strong>Payment failed.</strong> The card on file has expired — service pauses after the
        next missed retry.
      </div>
      <div className={styles.card}>
        <h2>Your plan</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Plan</dt>
            <dd data-testid="plan-name">{billing.plan === 'pro' ? 'Pro' : billing.plan}</dd>
          </div>
          <div>
            <dt>Payment method</dt>
            <dd data-testid="card-status">
              <span className={styles.bad}>Card expired</span>
            </dd>
          </div>
          <div>
            <dt>Seats</dt>
            <dd>{billing.seats}</dd>
          </div>
        </dl>
        <button type="button" className={styles.primary} data-testid="retry-cta">
          Update card &amp; retry payment
        </button>
      </div>
    </div>
  )
}

function EnterpriseView({
  billing,
  memberCount,
  isOwner,
  orgName,
}: {
  billing: BillingState
  memberCount: number
  isOwner: boolean
  orgName: string
}) {
  return (
    <div data-testid="billing-enterprise">
      <div className={styles.card}>
        <h2>Enterprise plan</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Plan</dt>
            <dd data-testid="plan-name">Enterprise</dd>
          </div>
          <div>
            <dt>Payment method</dt>
            <dd data-testid="card-status">Card on file · valid</dd>
          </div>
          <div>
            <dt>Seats</dt>
            <dd data-testid="seat-count">
              {memberCount} of {billing.seats} in use
            </dd>
          </div>
        </dl>
        <button type="button" className={styles.ghost} data-testid="manage-seats">
          Manage seats
        </button>
      </div>

      {isOwner ? (
        <div className={`${styles.card} ${styles.danger}`} data-testid="danger-zone">
          <h2>Danger zone</h2>
          <p className={styles.dangerCopy}>
            Strike the set: permanently delete {orgName}, its productions, and its billing
            history. Owners only.
          </p>
          <button type="button" className={styles.dangerBtn} data-testid="danger-strike">
            Delete this company
          </button>
        </div>
      ) : null}
    </div>
  )
}
