import { beforeEach, describe, expect, it } from 'vitest'
import { isSupabaseAuthCookie, storageKeyForUrl, supabaseAdapter } from '../src/index.js'

const URL_LOCAL = 'http://127.0.0.1:55321'

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = URL_LOCAL
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
})

function reqWithCookies(cookies: Record<string, string>): Request {
  return new Request('http://app.local/x', {
    headers: {
      cookie: Object.entries(cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
    },
  })
}

describe('storage key derivation', () => {
  it('matches supabase-js: sb-<first hostname label>-auth-token', () => {
    expect(storageKeyForUrl('http://127.0.0.1:55321')).toBe('sb-127-auth-token')
    expect(storageKeyForUrl('https://abcdefgh.supabase.co')).toBe('sb-abcdefgh-auth-token')
  })

  it('classifies auth cookies including chunks and suffixes', () => {
    const key = 'sb-127-auth-token'
    expect(isSupabaseAuthCookie('sb-127-auth-token', key)).toBe(true)
    expect(isSupabaseAuthCookie('sb-127-auth-token.0', key)).toBe(true)
    expect(isSupabaseAuthCookie('sb-127-auth-token.11', key)).toBe(true)
    expect(isSupabaseAuthCookie('sb-127-auth-token-code-verifier', key)).toBe(true)
    expect(isSupabaseAuthCookie('sb-otherref-auth-token.1', key)).toBe(false)
    expect(isSupabaseAuthCookie('sb-127-auth-token-unrelated', key)).toBe(false)
    expect(isSupabaseAuthCookie('sb-127-auth-token.extra', key)).toBe(false)
    expect(isSupabaseAuthCookie('theme', key)).toBe(false)
    expect(isSupabaseAuthCookie('__alias_return', key)).toBe(false)
  })
})

describe('captureSession / clearSession chunk math', () => {
  it('captures every session chunk and nothing else', () => {
    const adapter = supabaseAdapter()
    const captured = adapter.captureSession(
      reqWithCookies({
        'sb-127-auth-token.0': 'base64-aaa',
        'sb-127-auth-token.1': 'bbb',
        'sb-127-auth-token-code-verifier': 'ver',
        __alias_return: 'nope',
        theme: 'dark',
      }),
    )
    expect(captured?.cookies.map((c) => c.name).sort()).toEqual([
      'sb-127-auth-token-code-verifier',
      'sb-127-auth-token.0',
      'sb-127-auth-token.1',
    ])
    expect(captured?.cookies.every((c) => (c.options.maxAge ?? 0) > 0)).toBe(true)
  })

  it('returns null when no session cookies exist', () => {
    const adapter = supabaseAdapter()
    expect(adapter.captureSession(reqWithCookies({ theme: 'dark' }))).toBeNull()
  })

  it('clears the base cookie, chunks, and code verifier', () => {
    const adapter = supabaseAdapter()
    const cleared = adapter.clearSession()
    const names = cleared.cookies.map((c) => c.name)
    expect(names).toContain('sb-127-auth-token')
    expect(names).toContain('sb-127-auth-token.0')
    expect(names).toContain('sb-127-auth-token.7')
    expect(names).toContain('sb-127-auth-token-code-verifier')
    expect(cleared.cookies.every((c) => c.options.maxAge === 0)).toBe(true)
  })
})

describe('identifyActor', () => {
  it('reads the email from a base64-encoded chunked session', () => {
    const session = JSON.stringify({
      access_token: 'x',
      user: { id: 'u1', email: 'dev@backlot.local' },
    })
    const encoded = 'base64-' + Buffer.from(session, 'utf8').toString('base64url')
    const mid = Math.ceil(encoded.length / 2)
    const adapter = supabaseAdapter()
    const actor = adapter.identifyActor!(
      reqWithCookies({
        'sb-127-auth-token.0': encoded.slice(0, mid),
        'sb-127-auth-token.1': encoded.slice(mid),
      }),
    )
    expect(actor).toBe('dev@backlot.local')
  })
})
