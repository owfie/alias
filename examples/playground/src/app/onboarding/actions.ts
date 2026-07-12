'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'

/**
 * Wizard writes run as the USER (not service role): RLS's owner/admin gate on
 * org_onboarding is the enforcement, the buttons are just chrome.
 */
async function requireCtx() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')
  return ctx
}

async function patch(orgId: string, values: Record<string, unknown>) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('org_onboarding')
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq('org_id', orgId)
  if (error) throw new Error(`onboarding update: ${error.message}`)
  revalidatePath('/onboarding')
}

export async function saveStudioProfile(formData: FormData) {
  const ctx = await requireCtx()
  await patch(ctx.org.id, {
    studio_profile: {
      name: String(formData.get('name') ?? '').trim(),
      kind: String(formData.get('kind') ?? 'indie'),
    },
    current_step: 2,
  })
}

export async function saveFirstProduction(formData: FormData) {
  const ctx = await requireCtx()
  await patch(ctx.org.id, {
    first_production: String(formData.get('first_production') ?? '').trim() || null,
    current_step: 3,
  })
}

export async function saveInvites(formData: FormData) {
  const ctx = await requireCtx()
  const raw = String(formData.get('invited_emails') ?? '')
  const emails = raw
    .split(/[\n,]/)
    .map((e) => e.trim())
    .filter(Boolean)
  await patch(ctx.org.id, { invited_emails: emails, current_step: 4 })
}

export async function goBack() {
  const ctx = await requireCtx()
  const supabase = await createClient()
  const { data } = await supabase
    .from('org_onboarding')
    .select('current_step')
    .eq('org_id', ctx.org.id)
    .maybeSingle()
  const step = Math.max(1, (data?.current_step ?? 2) - 1)
  await patch(ctx.org.id, { current_step: step })
}

export async function finish() {
  const ctx = await requireCtx()
  const supabase = await createClient()

  // Stage the first production named in step 2 (idempotent by name).
  const { data: onboarding } = await supabase
    .from('org_onboarding')
    .select('first_production')
    .eq('org_id', ctx.org.id)
    .maybeSingle()
  const name = onboarding?.first_production
  if (name) {
    const { data: existing } = await supabase
      .from('projects')
      .select('id')
      .eq('org_id', ctx.org.id)
      .eq('name', name)
      .maybeSingle()
    if (!existing) {
      await supabase
        .from('projects')
        .insert({ org_id: ctx.org.id, name, status: 'development' })
    }
  }

  await patch(ctx.org.id, { completed_at: new Date().toISOString() })
  redirect('/projects')
}
