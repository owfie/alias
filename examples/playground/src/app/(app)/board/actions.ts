'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import type { IssueStatus } from '@/lib/issues'
import { ISSUE_STATUSES } from '@/lib/issues'

/**
 * Board writes run as the USER (not service role): issues_update/delete RLS
 * is the enforcement — the menu items are just chrome. A guest forging this
 * action gets zero updated rows from Postgres.
 */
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
