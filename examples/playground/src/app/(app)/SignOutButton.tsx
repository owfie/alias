'use client'
import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'

export function SignOutButton() {
  async function signOut() {
    await createClient().auth.signOut()
    window.location.assign('/login')
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="ml-auto size-6 shrink-0 text-muted-foreground"
      onClick={() => void signOut()}
      title="Sign out"
    >
      <LogOut className="size-3.5" aria-hidden="true" />
      <span className="sr-only">Sign out</span>
    </Button>
  )
}
