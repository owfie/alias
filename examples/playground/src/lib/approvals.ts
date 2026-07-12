export interface ChangeRequest {
  id: string
  kind: 'budget' | 'schedule'
  title: string
  body: string
  amount_cents: number | null
  status: 'submitted' | 'reviewed' | 'approved' | 'rejected'
  submitted_by: string
  reviewed_by: string | null
  approved_by: string | null
  created_at: string
}

export function money(cents: number | null): string {
  if (cents === null) return '—'
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}
