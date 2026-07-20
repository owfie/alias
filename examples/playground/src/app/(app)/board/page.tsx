import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import type { Issue } from '@/lib/issues'
import { PageHeader } from '@/components/page-header'
import { StatusIcon } from '@/components/status-icon'
import { BoardView } from './board-view'
import { NewIssue } from './new-issue'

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

  return (
    <>
      <PageHeader
        title="Board"
        meta={
          <>
            <span data-testid="board-scope">
              {ctx.role === 'guest'
                ? `Issues shared with you by ${ctx.org.name} — the rows are RLS, not a filter.`
                : `${issues.length} issues · every row is what row-level security says you may see.`}
            </span>
            {ctx.can.moveIssues ? <NewIssue /> : null}
          </>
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
            {ctx.can.moveIssues ? (
              <div className="mt-4 flex justify-center">
                <NewIssue />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <BoardView
          issues={issues}
          orgKey={ctx.org.slug.slice(0, 3).toUpperCase()}
          canMove={ctx.can.moveIssues}
          canDelete={ctx.can.deleteIssues}
        />
      )}
    </>
  )
}
