import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import type { Issue } from '@/lib/issues'
import { ISSUE_STATUSES } from '@/lib/issues'
import { PageHeader } from '@/components/page-header'
import { StatusIcon } from '@/components/status-icon'
import { PriorityIcon } from '@/components/priority-icon'
import { Badge } from '@/components/ui/badge'
import { IssueMenu } from './issue-menu'

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

export default async function BoardPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // RLS does the scoping: no org/role filter on purpose. A guest gets back
  // exactly the issues inside projects shared with them — same query.
  const supabase = await createClient()
  const { data } = await supabase
    .from('issues')
    .select('id, number, title, status, priority, assignee, project_id, project:projects(name, client_visible)')
    .order('number', { ascending: true })
  const issues = (data ?? []) as unknown as Issue[]

  const key = ctx.org.slug.slice(0, 3).toUpperCase()

  return (
    <>
      <PageHeader
        title="Board"
        meta={
          <span data-testid="board-scope">
            {ctx.role === 'guest'
              ? `Issues shared with you by ${ctx.org.name} — the rows are RLS, not a filter.`
              : `${issues.length} issues · every row is what row-level security says you may see.`}
          </span>
        }
      />

      {issues.length === 0 ? (
        <div className="grid flex-1 place-items-center" data-testid="board-empty">
          <div className="text-center">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 grid size-10 place-items-center rounded-lg border border-dashed text-muted-foreground"
            >
              <StatusIcon status="todo" className="size-4" />
            </div>
            <h2 className="text-sm font-medium">No issues yet</h2>
            <p className="mt-1 max-w-56 text-xs text-muted-foreground">
              This workspace is a blank slate. The first issue starts the board.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 gap-1 overflow-x-auto p-2" data-testid="board">
          {ISSUE_STATUSES.map((col) => {
            const rows = issues.filter((i) => i.status === col.id)
            return (
              <section
                key={col.id}
                aria-label={col.label}
                data-testid={`column-${col.id}`}
                className="flex w-60 shrink-0 flex-col rounded-md bg-secondary/60 dark:bg-secondary/30"
              >
                <header className="flex items-center gap-2 px-3 py-2.5">
                  <StatusIcon status={col.id} />
                  <span className="text-[13px] font-medium">{col.label}</span>
                  <span className="text-xs text-muted-foreground" data-testid="column-count">
                    {rows.length}
                  </span>
                </header>
                <ol className="flex flex-col gap-1.5 overflow-y-auto px-1.5 pb-2">
                  {rows.map((issue) => (
                    <li
                      key={issue.id}
                      data-testid="issue-card"
                      className="group/card rounded-md border bg-card p-2.5 shadow-xs transition-shadow hover:shadow-sm"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium tabular-nums text-muted-foreground">
                          {key}-{issue.number}
                        </span>
                        {ctx.can.moveIssues ? (
                          <IssueMenu issueId={issue.id} status={issue.status} canDelete={ctx.can.deleteIssues} />
                        ) : null}
                        {issue.assignee ? (
                          <span
                            title={issue.assignee}
                            className="ml-auto grid size-4.5 shrink-0 place-items-center rounded-full bg-accent text-[9px] font-semibold text-accent-foreground"
                          >
                            {initials(issue.assignee)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[13px] font-medium leading-snug">{issue.title}</p>
                      <div className="mt-2 flex items-center gap-1.5">
                        <PriorityIcon priority={issue.priority} />
                        {issue.project ? (
                          <Badge
                            variant="outline"
                            className="h-[18px] max-w-36 rounded px-1.5 text-[10px] font-normal text-muted-foreground"
                          >
                            <span className="truncate">{issue.project.name}</span>
                          </Badge>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
