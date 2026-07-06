'use client'
import { createClient } from '@/lib/supabase/client'
import styles from './shell.module.scss'

export function SignOutButton() {
  async function signOut() {
    await createClient().auth.signOut()
    window.location.assign('/login')
  }
  return (
    <button type="button" className={styles.signOut} onClick={() => void signOut()}>
      Sign out
    </button>
  )
}
