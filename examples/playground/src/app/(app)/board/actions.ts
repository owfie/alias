'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import type { IssuePriority, IssueStatus } from '@/lib/issues'
import { ISSUE_STATUSES, PRIORITY_LABELS } from '@/lib/issues'

/**
 * Board writes run as the USER (not service role): issues_update/delete RLS
 * is the enforcement — the menu items are just chrome. A guest forging this
 * action gets zero updated rows from Postgres.
 */
/**
 * Create runs as the USER too: issues_insert RLS requires a staff role AND
 * created_by = auth.uid(), so a guest forging this insert is refused by
 * Postgres — the "New issue" button being hidden for them is just chrome.
 */
export async function createIssue(input: {
  title: string
  status: IssueStatus
  priority: IssuePriority
}) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  const title = input.title.trim()
  if (!title) throw new Error('title required')
  if (!ISSUE_STATUSES.some((s) => s.id === input.status)) throw new Error(`bad status '${input.status}'`)
  if (!(input.priority in PRIORITY_LABELS)) throw new Error(`bad priority '${input.priority}'`)

  const supabase = await createClient()

  // Next number in this workspace. RLS scopes the read to the user's org, so
  // the max is over exactly the rows they own — same query for every persona.
  const { data: last } = await supabase
    .from('issues')
    .select('number')
    .eq('org_id', ctx.org.id)
    .order('number', { ascending: false })
    .limit(1)
    .maybeSingle()
  const number = (last?.number ?? 0) + 1

  const { error } = await supabase.from('issues').insert({
    org_id: ctx.org.id,
    number,
    title,
    status: input.status,
    priority: input.priority,
    created_by: ctx.userId,
  })
  if (error) throw new Error(`issues insert: ${error.message}`)
  revalidatePath('/board')
}

export async function moveIssue(id: string, status: IssueStatus) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')
  if (!ISSUE_STATUSES.some((s) => s.id === status)) throw new Error(`bad status '${status}'`)

  const supabase = await createClient()
  const { error } = await supabase
    .from('issues')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw new Error(`issues update: ${error.message}`)
  revalidatePath('/board')
}

export async function deleteIssue(id: string) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  const supabase = await createClient()
  const { error } = await supabase.from('issues').delete().eq('id', id)
  if (error) throw new Error(`issues delete: ${error.message}`)
  revalidatePath('/board')
}
