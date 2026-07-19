'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'

/** Runs as the user: teammates_insert RLS (owner/admin) is the enforcement. */
export async function inviteMember(formData: FormData) {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  const email = String(formData.get('email') ?? '').trim()
  const supabase = await createClient()
  const { error } = await supabase.from('teammates').insert({
    org_id: ctx.org.id,
    email,
    display_name: String(formData.get('display_name') ?? '').trim() || email.split('@')[0],
    role: String(formData.get('role') ?? 'member'),
  })
  if (error) throw new Error(`teammates insert: ${error.message}`)
  revalidatePath('/members')
}
