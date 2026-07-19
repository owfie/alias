'use client'
import { useOptimistic, useTransition } from 'react'
import { Ellipsis } from 'lucide-react'
import type { Issue, IssueStatus } from '@/lib/issues'
import { ISSUE_STATUSES } from '@/lib/issues'
import { StatusIcon } from '@/components/status-icon'
import { PriorityIcon } from '@/components/priority-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { deleteIssue, moveIssue } from './actions'

type BoardAction = { type: 'move'; id: string; status: IssueStatus } | { type: 'delete'; id: string }

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

/**
 * Optimistic board: a move re-columns the card immediately; the server action
 * (RLS-enforced) confirms behind it and the revalidated RSC payload
 * reconciles. A refused write (forged role) simply snaps the card back.
 */
export function BoardView({
  issues,
  orgKey,
  canMove,
  canDelete,
}: {
  issues: Issue[]
  orgKey: string
  canMove: boolean
  canDelete: boolean
}) {
  const [optimisticIssues, apply] = useOptimistic(
    issues,
    (state: Issue[], action: BoardAction): Issue[] =>
      action.type === 'move'
        ? state.map((i) => (i.id === action.id ? { ...i, status: action.status } : i))
        : state.filter((i) => i.id !== action.id),
  )
  const [, startTransition] = useTransition()

  function onMove(id: string, status: IssueStatus) {
    startTransition(async () => {
      apply({ type: 'move', id, status })
      await moveIssue(id, status)
    })
  }

  function onDelete(id: string) {
    startTransition(async () => {
      apply({ type: 'delete', id })
      await deleteIssue(id)
    })
  }

  return (
    <div className="flex flex-1 gap-1 overflow-x-auto p-2" data-testid="board">
      {ISSUE_STATUSES.map((col) => {
        const rows = optimisticIssues.filter((i) => i.status === col.id)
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
                      {orgKey}-{issue.number}
                    </span>
                    {canMove ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            data-testid="issue-menu"
                            className="size-5 text-muted-foreground opacity-0 transition-opacity group-hover/card:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                          >
                            <Ellipsis className="size-3.5" aria-hidden="true" />
                            <span className="sr-only">Issue actions</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-44">
                          <DropdownMenuLabel className="text-xs text-muted-foreground">
                            Move to
                          </DropdownMenuLabel>
                          {ISSUE_STATUSES.filter((s) => s.id !== issue.status).map((s) => (
                            <DropdownMenuItem
                              key={s.id}
                              className="gap-2 text-[13px]"
                              data-testid={`move-to-${s.id}`}
                              onSelect={() => onMove(issue.id, s.id)}
                            >
                              <StatusIcon status={s.id} />
                              {s.label}
                            </DropdownMenuItem>
                          ))}
                          {canDelete ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                className="text-[13px]"
                                data-testid="issue-delete"
                                onSelect={() => onDelete(issue.id)}
                              >
                                Delete issue
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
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
  )
}
