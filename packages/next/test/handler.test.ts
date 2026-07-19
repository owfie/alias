import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthAdapter } from '@alias-is/core'
import { createAliasHandler } from '../src/handler.js'

const adapter: AuthAdapter = {
  ensureIdentity: async () => ({ userId: 'u', email: 'p@personas.local' }),
  mintSession: async () => ({ cookies: [{ name: 's', value: 'v', options: {} }] }),
  captureSession: () => null,
  clearSession: () => ({ cookies: [] }),
}

const config = {
  adapter,
  personas: [
    {
      id: 'p',
      label: 'P',
      identity: { email: 'p@personas.local' },
      states: [{ id: 's1', label: 'State one', scenario: 'sc-1' }],
    },
  ],
  onAudit: () => {},
}

function makeReq(path: string, method = 'GET'): Request {
  return new Request(`http://app.local${path}`, { method })
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('createAliasHandler environment gating', () => {
  it('is an inert 404 when ALIAS_ENABLED is unset', async () => {
    vi.stubEnv('ALIAS_ENABLED', '')
    const { GET } = createAliasHandler(config)
    const res = await GET(makeReq('/api/__alias__/state'))
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not Found')
  })

  it('is an inert 404 in production even when enabled', async () => {
    vi.stubEnv('ALIAS_ENABLED', 'true')
    vi.stubEnv('ALIAS_SECRET', 'a-long-enough-secret-for-tests')
    vi.stubEnv('VERCEL_ENV', 'production')
    const { GET, POST } = createAliasHandler(config)
    expect((await GET(makeReq('/api/__alias__/state'))).status).toBe(404)
    expect((await POST(makeReq('/api/__alias__/switch', 'POST'))).status).toBe(404)
  })

  it('serves state (with intent token) in development', async () => {
    vi.stubEnv('ALIAS_ENABLED', 'true')
    vi.stubEnv('ALIAS_SECRET', 'a-long-enough-secret-for-tests')
    vi.stubEnv('VERCEL_ENV', '')
    vi.stubEnv('NODE_ENV', 'development')
    const { GET } = createAliasHandler(config)
    const res = await GET(makeReq('/api/__alias__/state'))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      personas: { states: unknown }[]
      intentToken: string
      activeStateId: string | null
    }
    expect(body.personas).toHaveLength(1)
    expect(body.personas[0]!.states).toEqual([{ id: 's1', label: 'State one' }])
    expect(body.activeStateId).toBeNull()
    expect(body.intentToken).toBeTruthy()
  })

  it('refuses mutating ops without an intent token', async () => {
    vi.stubEnv('ALIAS_ENABLED', 'true')
    vi.stubEnv('ALIAS_SECRET', 'a-long-enough-secret-for-tests')
    vi.stubEnv('NODE_ENV', 'development')
    const { POST } = createAliasHandler(config)
    const res = await POST(
      new Request('http://app.local/api/__alias__/switch', {
        method: 'POST',
        body: JSON.stringify({ personaId: 'p' }),
      }),
    )
    expect(res.status).toBe(403)
  })

  it('rejects garbage call-sheet tokens', async () => {
    vi.stubEnv('ALIAS_ENABLED', 'true')
    vi.stubEnv('ALIAS_SECRET', 'a-long-enough-secret-for-tests')
    vi.stubEnv('NODE_ENV', 'development')
    const { GET } = createAliasHandler(config)
    const res = await GET(makeReq('/api/__alias__/enter?token=garbage'))
    expect(res.status).toBe(403)
  })
})
