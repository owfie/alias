'use client'
import { useTransition } from 'react'
import { Ellipsis } from 'lucide-react'
import type { IssueStatus } from '@/lib/issues'
import { ISSUE_STATUSES } from '@/lib/issues'
import { StatusIcon } from '@/components/status-icon'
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

export function IssueMenu({
  issueId,
  status,
  canDelete,
}: {
  issueId: string
  status: IssueStatus
  canDelete: boolean
}) {
  const [pending, startTransition] = useTransition()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={pending}
          data-testid="issue-menu"
          className="size-5 text-muted-foreground opacity-0 transition-opacity group-hover/card:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
        >
          <Ellipsis className="size-3.5" aria-hidden="true" />
          <span className="sr-only">Issue actions</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Move to</DropdownMenuLabel>
        {ISSUE_STATUSES.filter((s) => s.id !== status).map((s) => (
          <DropdownMenuItem
            key={s.id}
            className="gap-2 text-[13px]"
            data-testid={`move-to-${s.id}`}
            onSelect={() => startTransition(() => moveIssue(issueId, s.id))}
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
              onSelect={() => startTransition(() => deleteIssue(issueId))}
            >
              Delete issue
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
