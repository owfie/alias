import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import { ISSUE_STATUSES, type Issue } from '@/lib/issues'
import { PageHeader } from '@/components/page-header'
import { StatusIcon } from '@/components/status-icon'
import { Button } from '@/components/ui/button'

/** Insights is the plan-gating demo: a PLAN property, not a role property. */
export default async function InsightsPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  if (!ctx.can.seeInsights) {
    return (
      <>
        <PageHeader title="Insights" />
        <div className="grid flex-1 place-items-center" data-testid="plan-gate-upsell">
          <div className="max-w-72 text-center">
            <h2 className="text-sm font-semibold">Insights is a Pro feature</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Throughput, review load, and per-project counts across the whole workspace. Upgrade
              from your trial to turn it on.
            </p>
            <Button asChild size="sm" className="mt-4 h-8">
              <Link href="/settings/billing">See plans</Link>
            </Button>
          </div>
        </div>
      </>
    )
  }

  const supabase = await createClient()
  const [{ data: issueRows }, { count: projectCount }] = await Promise.all([
    supabase.from('issues').select('status'),
    supabase.from('projects').select('*', { count: 'exact', head: true }),
  ])
  const issues = (issueRows ?? []) as Array<Pick<Issue, 'status'>>
  const byStatus = Object.fromEntries(
    ISSUE_STATUSES.map((s) => [s.id, issues.filter((i) => i.status === s.id).length]),
  )
  const open = issues.length - (byStatus.done ?? 0)

  const tiles = [
    { label: 'Open issues', value: open },
    { label: 'In review', value: byStatus.in_review ?? 0 },
    { label: 'Completed', value: byStatus.done ?? 0 },
    { label: 'Projects', value: projectCount ?? 0 },
  ]

  return (
    <>
      <PageHeader title="Insights" meta={<span>{ctx.org.name}</span>} />

      <div className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-4" data-testid="insights-tiles">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{t.value}</p>
          </div>
        ))}
      </div>

      <div className="px-4 pb-4">
        <div className="rounded-lg border p-4">
          <p className="text-xs font-medium text-muted-foreground">Issues by status</p>
          <ul className="mt-3 flex flex-col gap-2">
            {ISSUE_STATUSES.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-[13px]">
                <StatusIcon status={s.id} />
                <span className="w-24">{s.label}</span>
                <span className="tabular-nums text-muted-foreground">{byStatus[s.id]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}
