'use client'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PolynomialWordmark } from '@/components/logo'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('dev@polynomial.local')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const supabase = createClient()
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) {
      setError(signInError.message)
      setPending(false)
      return
    }
    router.push('/board')
    router.refresh()
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-secondary px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-[22.5rem] rounded-xl border bg-card p-8 shadow-sm"
      >
        <PolynomialWordmark className="h-6 w-auto text-foreground" />
        <h1 className="mt-4 text-base font-semibold">Log in to your workspace</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Issue tracking for teams that ship.
        </p>

        <div className="mt-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email" className="text-xs">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
              className="h-8 text-[13px]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password" className="text-xs">
              Password
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="h-8 text-[13px]"
            />
          </div>

          {error ? <p className="text-xs text-destructive">{error}</p> : null}

          <Button type="submit" disabled={pending} className="h-8 w-full">
            {pending ? 'Signing in…' : 'Sign in'}
          </Button>
        </div>

        <p className="mt-6 border-t pt-4 text-center text-xs text-muted-foreground">
          Local dev login: <code className="rounded bg-secondary px-1 py-0.5">dev@polynomial.local</code>{' '}
          / <code className="rounded bg-secondary px-1 py-0.5">polynomial-dev</code>
        </p>
      </form>
    </main>
  )
}
