'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'

/**
 * Every transition runs as the USER: the cr_review / cr_approve RLS policies
 * are the state machine. A forged request from the wrong role or the wrong
 * status updates zero rows — the buttons only decide what's on screen.
 */

async function requireCtx() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')
  return ctx
}

async function transition(
  id: string,
  from: string,
  values: Record<string, unknown>,
): Promise<void> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('change_requests')
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', from)
    .select('id')
  if (error) throw new Error(`change_requests transition: ${error.message}`)
  if (!data || data.length === 0) {
    // RLS refused (wrong role / wrong status) — surface it honestly.
    throw new Error('transition refused by row-level security')
  }
  revalidatePath('/approvals')
  revalidatePath(`/approvals/${id}`)
}

export async function reviewRequest(formData: FormData) {
  const ctx = await requireCtx()
  await transition(String(formData.get('id')), 'submitted', {
    status: 'reviewed',
    reviewed_by: ctx.userId,
  })
}

export async function rejectAtReview(formData: FormData) {
  const ctx = await requireCtx()
  await transition(String(formData.get('id')), 'submitted', {
    status: 'rejected',
    reviewed_by: ctx.userId,
  })
}

export async function approveRequest(formData: FormData) {
  const ctx = await requireCtx()
  await transition(String(formData.get('id')), 'reviewed', {
    status: 'approved',
    approved_by: ctx.userId,
  })
}

export async function rejectAtApproval(formData: FormData) {
  const ctx = await requireCtx()
  await transition(String(formData.get('id')), 'reviewed', {
    status: 'rejected',
    approved_by: ctx.userId,
  })
}

export async function submitRequest(formData: FormData) {
  const ctx = await requireCtx()
  const supabase = await createClient()
  const amount = String(formData.get('amount') ?? '').trim()
  const { error } = await supabase.from('change_requests').insert({
    org_id: ctx.org.id,
    kind: String(formData.get('kind') ?? 'budget'),
    title: String(formData.get('title') ?? '').trim(),
    body: String(formData.get('body') ?? '').trim(),
    amount_cents: amount ? Math.round(Number(amount) * 100) : null,
    status: 'submitted',
    submitted_by: ctx.userId,
  })
  if (error) throw new Error(`change_requests submit: ${error.message}`)
  revalidatePath('/approvals')
}
