export type IssueStatus = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done'
export type IssuePriority = 'none' | 'low' | 'medium' | 'high' | 'urgent'

export interface Issue {
  id: string
  number: number
  title: string
  status: IssueStatus
  priority: IssuePriority
  assignee: string | null
  project_id: string | null
  project: { name: string; client_visible: boolean } | null
}

/** Board column order — Linear's canonical flow. */
export const ISSUE_STATUSES: Array<{ id: IssueStatus; label: string }> = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'Todo' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'in_review', label: 'In Review' },
  { id: 'done', label: 'Done' },
]

export const PRIORITY_LABELS: Record<IssuePriority, string> = {
  none: 'No priority',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}
