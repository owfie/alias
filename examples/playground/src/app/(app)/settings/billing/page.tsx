import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { planHasInsights } from '@/lib/roles'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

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

function Facts({ rows }: { rows: Array<[string, React.ReactNode, string?]> }) {
  return (
    <dl className="mt-3 divide-y">
      {rows.map(([dt, dd, testId]) => (
        <div key={dt} className="flex items-center justify-between py-2 text-[13px]">
          <dt className="text-muted-foreground">{dt}</dt>
          <dd data-testid={testId}>{dd}</dd>
        </div>
      ))}
    </dl>
  )
}

function PlanCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-4 mt-4 max-w-xl rounded-lg border p-4', className)}>{children}</div>
}

function Banner({
  tone,
  testId,
  children,
}: {
  tone: 'warn' | 'danger'
  testId: string
  children: React.ReactNode
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'mx-4 mt-4 max-w-xl rounded-md border px-3 py-2.5 text-[13px]',
        tone === 'warn' && 'border-orange-500/30 bg-orange-500/5',
        tone === 'danger' && 'border-destructive/30 bg-destructive/5',
      )}
    >
      {children}
    </div>
  )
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
    <>
      <PageHeader
        title="Billing"
        meta={
          <span>
            {ctx.org.name} · you are <strong data-testid="billing-role">{ctx.role}</strong>
          </span>
        }
      />

      <div className="flex-1 overflow-y-auto pb-6">
        {!billing ? (
          <PlanCard>
            <p className="text-[13px] text-muted-foreground" data-testid="billing-none">
              No billing record yet for this workspace.
            </p>
          </PlanCard>
        ) : billing.card_status === 'expired' ? (
          <div data-testid="billing-dunning">
            <Banner tone="danger" testId="dunning-banner">
              <strong className="font-medium">Payment failed.</strong>{' '}
              <span className="text-muted-foreground">
                The card on file has expired — service pauses after the next missed retry.
              </span>
            </Banner>
            <PlanCard>
              <h2 className="text-[13px] font-semibold">Your plan</h2>
              <Facts
                rows={[
                  ['Plan', billing.plan === 'pro' ? 'Pro' : billing.plan, 'plan-name'],
                  ['Payment method', <span key="c" className="text-destructive">Card expired</span>, 'card-status'],
                  ['Seats', billing.seats],
                ]}
              />
              <Button size="sm" className="mt-3 h-8" data-testid="retry-cta">
                Update card &amp; retry payment
              </Button>
            </PlanCard>
          </div>
        ) : billing.plan === 'enterprise' ? (
          <div data-testid="billing-enterprise">
            <PlanCard>
              <h2 className="text-[13px] font-semibold">Enterprise plan</h2>
              <Facts
                rows={[
                  ['Plan', 'Enterprise', 'plan-name'],
                  ['Payment method', 'Card on file · valid', 'card-status'],
                  [
                    'Seats',
                    <span key="s" data-testid="seat-count">
                      {memberCount ?? 0} of {billing.seats} in use
                    </span>,
                  ],
                ]}
              />
              <Button size="sm" variant="outline" className="mt-3 h-8" data-testid="manage-seats">
                Manage seats
              </Button>
            </PlanCard>

            {ctx.role === 'owner' ? (
              <PlanCard className="border-destructive/40">
                <div data-testid="danger-zone">
                  <h2 className="text-[13px] font-semibold text-destructive">Danger zone</h2>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    Permanently delete {ctx.org.name}, its projects, issues, and billing history.
                    Owners only.
                  </p>
                  <Button size="sm" variant="destructive" className="mt-3 h-8" data-testid="danger-strike">
                    Delete this workspace
                  </Button>
                </div>
              </PlanCard>
            ) : null}
          </div>
        ) : billing.plan === 'trial' ? (
          <div data-testid="billing-trial">
            <Banner tone="warn" testId="trial-banner">
              <strong className="font-medium">
                Trial — day <span data-testid="trial-day">{trialDay(billing.trial_ends_at)}</span> of{' '}
                {TRIAL_DAYS}.
              </strong>{' '}
              <span className="text-muted-foreground">
                {trialDay(billing.trial_ends_at) >= TRIAL_DAYS - 1
                  ? 'Last call: your trial ends tomorrow.'
                  : 'Enjoy the run.'}
              </span>
            </Banner>
            <PlanCard>
              <h2 className="text-[13px] font-semibold">Your plan</h2>
              <Facts
                rows={[
                  ['Plan', 'Trial', 'plan-name'],
                  ['Payment method', 'No card on file', 'card-status'],
                ]}
              />
              <Button size="sm" className="mt-3 h-8" data-testid="upgrade-cta">
                Upgrade to Pro
              </Button>
            </PlanCard>
          </div>
        ) : (
          <div data-testid="billing-pro">
            <PlanCard>
              <h2 className="text-[13px] font-semibold">Your plan</h2>
              <Facts
                rows={[
                  ['Plan', 'Pro', 'plan-name'],
                  ['Payment method', 'Card on file · valid', 'card-status'],
                  ['Seats', billing.seats],
                ]}
              />
              <Button size="sm" variant="outline" className="mt-3 h-8">
                Manage plan
              </Button>
            </PlanCard>
          </div>
        )}

        {billing ? (
          <PlanCard>
            <div data-testid="plan-features">
              <h2 className="text-[13px] font-semibold">What this plan includes</h2>
              <ul className="mt-2 flex flex-col gap-1.5 text-[13px]">
                <li data-included="true">Issue board</li>
                <li
                  data-included={planHasInsights(billing.plan)}
                  data-testid="feature-insights"
                  className={planHasInsights(billing.plan) ? '' : 'text-muted-foreground'}
                >
                  Insights {planHasInsights(billing.plan) ? '' : '— Pro and up'}
                </li>
                <li data-included="true">
                  {billing.seats} seat{billing.seats === 1 ? '' : 's'}
                </li>
                <li data-included="true">Row-level security on every query</li>
              </ul>
              {ctx.can.seeInvoices ? (
                <Link
                  href="/settings/invoices"
                  className="mt-3 inline-block text-[13px] text-primary underline-offset-2 hover:underline"
                  data-testid="invoices-link"
                >
                  View invoice history →
                </Link>
              ) : null}
            </div>
          </PlanCard>
        ) : null}
      </div>
    </>
  )
}
