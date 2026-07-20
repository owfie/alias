'use client'

import { useState, useTransition } from 'react'
import { Dialog } from 'radix-ui'
import { Plus } from 'lucide-react'
import type { IssuePriority, IssueStatus } from '@/lib/issues'
import { ISSUE_STATUSES, PRIORITY_LABELS } from '@/lib/issues'
import { StatusIcon } from '@/components/status-icon'
import { PriorityIcon } from '@/components/priority-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createIssue } from './actions'

const PRIORITIES = Object.keys(PRIORITY_LABELS) as IssuePriority[]

/**
 * Minimal issue composer. The action is RLS-enforced, so this button being
 * rendered at all already means the persona is staff — a guest never sees it,
 * and even if they forged the insert Postgres would refuse it.
 */
export function NewIssue() {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<IssueStatus>('todo')
  const [priority, setPriority] = useState<IssuePriority>('none')
  const [pending, startTransition] = useTransition()

  function reset() {
    setTitle('')
    setStatus('todo')
    setPriority('none')
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    startTransition(async () => {
      await createIssue({ title, status, priority })
      reset()
      setOpen(false)
    })
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <Dialog.Trigger asChild>
        <Button size="xs" variant="outline" data-testid="new-issue">
          <Plus aria-hidden="true" />
          New issue
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          data-testid="new-issue-dialog"
          className="fixed left-1/2 top-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-card p-4 shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <Dialog.Title className="text-[13px] font-semibold">New issue</Dialog.Title>
          <Dialog.Description className="sr-only">
            Create an issue in this workspace.
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-3">
            <Input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Issue title"
              aria-label="Issue title"
              data-testid="new-issue-title"
            />
            <div className="flex gap-2">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label className="text-xs text-muted-foreground">Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as IssueStatus)}>
                  <SelectTrigger size="sm" className="w-full" data-testid="new-issue-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ISSUE_STATUSES.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        <StatusIcon status={s.id} />
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label className="text-xs text-muted-foreground">Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as IssuePriority)}>
                  <SelectTrigger size="sm" className="w-full" data-testid="new-issue-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        <PriorityIcon priority={p} />
                        {PRIORITY_LABELS[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="mt-1 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" size="sm" variant="ghost">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" size="sm" disabled={pending || !title.trim()}>
                {pending ? 'Creating…' : 'Create issue'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
