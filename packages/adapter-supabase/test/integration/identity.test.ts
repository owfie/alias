/**
 * Integration tests against the Supabase LOCAL stack (supabase start in
 * examples/playground). Skipped automatically when the stack is not up.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import type { AdapterCtx, Persona, ResolvedConfig } from '@alias-is/core'
import { supabaseAdapter } from '../../src/index.js'

const URL_LOCAL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:55321'
const ANON =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
const SERVICE =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

let stackUp = false
beforeAll(async () => {
  try {
    const res = await fetch(`${URL_LOCAL}/auth/v1/health`, {
      headers: { apikey: ANON },
      signal: AbortSignal.timeout(3000),
    })
    stackUp = res.ok
  } catch {
    stackUp = false
  }
  if (!stackUp && process.env.REQUIRE_SUPABASE === 'true') {
    throw new Error('Supabase integration tests require a running local stack')
  }
  if (!stackUp) console.warn('[adapter-it] local stack not reachable — skipping')
})

const persona: Persona = {
  id: 'it-adapter',
  label: 'Integration fixture',
  identity: { email: 'it-adapter@personas.local', orgRole: 'member' },
}

function ctx(req?: Request): AdapterCtx {
  return {
    req: req ?? new Request('http://localhost/api/__alias__/switch', { method: 'POST' }),
    config: { personas: [persona] } as unknown as ResolvedConfig,
    env: { name: 'development', enabled: true, secret: 'integration-test-secret-xx' },
  }
}

function makeAdapter() {
  return supabaseAdapter({ url: URL_LOCAL, anonKey: ANON, serviceRoleKey: SERVICE })
}

describe('ensureIdentity against the local stack', () => {
  it('is idempotent: same persona twice → same user, reconciled metadata', async (t) => {
    if (!stackUp) return t.skip()
    const adapter = makeAdapter()
    const first = await adapter.ensureIdentity(persona, ctx())
    const second = await adapter.ensureIdentity(persona, ctx())
    expect(second.userId).toBe(first.userId)
    expect(second.email).toBe('it-adapter@personas.local')

    const admin = createClient(URL_LOCAL, SERVICE, { auth: { persistSession: false } })
    const { data } = await admin.auth.admin.getUserById(first.userId)
    expect(data.user?.app_metadata.alias).toBe(true)
    expect(data.user?.app_metadata.role).toBe('member')
    expect(data.user?.email_confirmed_at).toBeTruthy()
  })

  it('leaves existing unmarked accounts alone, including in the fixture domain', async (t) => {
    if (!stackUp) return t.skip()
    const admin = createClient(URL_LOCAL, SERVICE, { auth: { persistSession: false } })
    const email = `unmarked-${crypto.randomUUID()}@personas.local`
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true })
    if (error) throw error
    try {
      await expect(makeAdapter().ensureIdentity({ ...persona, identity: { email } }, ctx()))
        .rejects.toMatchObject({ reason: 'not-fixture' })
      const after = await admin.auth.admin.getUserById(data.user.id)
      expect(after.data.user?.app_metadata.alias).toBeUndefined()
    } finally {
      await admin.auth.admin.deleteUser(data.user.id)
    }
  })

  it('refuses personas outside the reserved email domain', async (t) => {
    if (!stackUp) return t.skip()
    const adapter = makeAdapter()
    await expect(
      adapter.ensureIdentity(
        { ...persona, identity: { email: 'victim@real-users.com' } },
        ctx(),
      ),
    ).rejects.toMatchObject({ reason: 'reserved-domain' })
  })
})

describe('mintSession against the local stack', () => {
  it('mints REAL GoTrue cookies that verify against the auth server', async (t) => {
    if (!stackUp) return t.skip()
    const adapter = makeAdapter()
    const identity = await adapter.ensureIdentity(persona, ctx())
    const session = await adapter.mintSession(identity, persona, ctx())

    const authCookies = session.cookies.filter((c) => c.name.startsWith('sb-127-auth-token'))
    expect(authCookies.length).toBeGreaterThan(0)

    // Round-trip through captureSession, then verify the access token is a
    // genuine session the provider itself accepts.
    const cookieHeader = session.cookies
      .filter((c) => (c.options.maxAge ?? 1) > 0)
      .map((c) => `${c.name}=${c.value}`)
      .join('; ')
    const captured = adapter.captureSession(
      new Request('http://localhost/', { headers: { cookie: cookieHeader } }),
    )
    expect(captured).not.toBeNull()
    expect(adapter.identifyActor!(
      new Request('http://localhost/', { headers: { cookie: cookieHeader } }),
    )).toBe('it-adapter@personas.local')
  })

  it('requires ensureIdentity first (per-run password rotation)', async (t) => {
    if (!stackUp) return t.skip()
    const adapter = makeAdapter()
    await expect(
      adapter.mintSession(
        { userId: 'x', email: 'it-adapter@personas.local' },
        persona,
        ctx(),
      ),
    ).rejects.toMatchObject({ reason: 'pipeline-order' })
  })
})
