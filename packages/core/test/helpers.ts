import type {
  AliasEnv,
  AuthAdapter,
  CookieArtifact,
  ResolvedConfig,
  SessionArtifacts,
} from '../src/index.js'
import { resolveConfig } from '../src/index.js'

export const SECRET = 'unit-test-secret-with-plenty-of-entropy'

export function makeEnv(overrides: Partial<AliasEnv> = {}): AliasEnv {
  return { name: 'development', enabled: true, secret: SECRET, ...overrides }
}

export function makeRequest(opts: {
  url?: string
  method?: string
  headers?: Record<string, string>
  cookies?: Record<string, string>
} = {}): Request {
  const headers = new Headers(opts.headers ?? {})
  if (opts.cookies) {
    headers.set(
      'cookie',
      Object.entries(opts.cookies)
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('; '),
    )
  }
  return new Request(opts.url ?? 'http://app.local/api/__alias__/switch', {
    method: opts.method ?? 'POST',
    headers,
  })
}

export interface FakeAdapterLog {
  calls: string[]
}

/** Deterministic fake provider: session cookie is `fake-session=<personaId>`. */
export function makeFakeAdapter(log: FakeAdapterLog = { calls: [] }): {
  adapter: AuthAdapter
  log: FakeAdapterLog
} {
  const adapter: AuthAdapter = {
    async ensureIdentity(persona) {
      log.calls.push(`ensureIdentity:${persona.id}`)
      return { userId: `user-${persona.id}`, email: persona.identity.email, orgId: 'org-1' }
    },
    async mintSession(_identity, persona) {
      log.calls.push(`mintSession:${persona.id}`)
      return {
        cookies: [
          {
            name: 'fake-session',
            value: persona.id,
            options: { path: '/', sameSite: 'lax' },
          },
        ],
      }
    },
    captureSession(req): SessionArtifacts | null {
      log.calls.push('captureSession')
      const cookie = req.headers.get('cookie') ?? ''
      const match = /(?:^|;\s*)fake-session=([^;]+)/.exec(cookie)
      if (!match) return null
      const artifact: CookieArtifact = {
        name: 'fake-session',
        value: decodeURIComponent(match[1]!),
        options: { path: '/', sameSite: 'lax' },
      }
      return { cookies: [artifact] }
    },
    clearSession() {
      log.calls.push('clearSession')
      return {
        cookies: [{ name: 'fake-session', value: '', options: { path: '/', maxAge: 0 } }],
      }
    },
    identifyActor(req) {
      const cookie = req.headers.get('cookie') ?? ''
      return cookie.includes('fake-session=self') ? 'dev@example.test' : null
    },
  }
  return { adapter, log }
}

export function makeConfig(adapter: AuthAdapter, seedLog?: string[]): ResolvedConfig {
  return resolveConfig({
    adapter,
    onAudit: () => {},
    personas: [
      {
        id: 'p-one',
        label: 'Persona One',
        identity: { email: 'p-one@personas.local', orgRole: 'member' },
        scenario: 'scenario-one',
      },
      {
        id: 'p-two',
        label: 'Persona Two',
        identity: { email: 'p-two@personas.local', orgRole: 'owner' },
      },
      {
        id: 'p-multi',
        label: 'Persona Multi',
        identity: { email: 'p-multi@personas.local', orgRole: 'admin' },
        states: [
          { id: 'state-a', label: 'State A', scenario: 'scenario-a' },
          { id: 'state-b', label: 'State B', scenario: 'scenario-b' },
        ],
      },
    ],
    seed: async (scenario, ctx) => {
      seedLog?.push(`seed:${scenario}:${ctx.userId}:${ctx.orgId}`)
    },
  })
}
