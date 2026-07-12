import type {
  AuthAdapter,
  CookieArtifact,
  SessionArtifacts,
} from '@alias-is/core'
import { AliasError } from '@alias-is/core'

const COOKIE = 'alias-mock-session'

export interface MockAdapterOptions {
  /** Artificial delay (ms) applied to ensureIdentity + mintSession — lets a UI
   *  hold its in-flight state long enough to see. */
  latencyMs?: number
  /** Throw from mintSession with this message — exercises error paths. */
  failWith?: string
  /** What identifyActor reports for a non-persona session. */
  actorEmail?: string
  /** Cookie name, if the default collides with the host app. */
  cookieName?: string
}

export interface MockCallLog {
  calls: string[]
}

/**
 * An AuthAdapter with no provider behind it: the "session" is a single
 * readable cookie `alias-mock-session=<personaId>`. Every method is
 * deterministic and synchronous apart from the opt-in latency.
 *
 * This exists for overlay/UI iteration, examples, and tests — anywhere the
 * point is the pipeline, not the provider. It intentionally provides no
 * security: nothing verifies the cookie. The alias env gates (default-off,
 * prod refusal) still apply above it, but do not ship this adapter in an app
 * whose sessions matter.
 */
export function mockAdapter(
  options: MockAdapterOptions = {},
  log: MockCallLog = { calls: [] },
): AuthAdapter & { log: MockCallLog } {
  const cookieName = options.cookieName ?? COOKIE
  const wait = () =>
    options.latencyMs ? new Promise((r) => setTimeout(r, options.latencyMs)) : undefined

  const sessionCookie = (value: string): CookieArtifact => ({
    name: cookieName,
    value,
    options: { path: '/', sameSite: 'lax' },
  })

  return {
    log,

    async ensureIdentity(persona) {
      log.calls.push(`ensureIdentity:${persona.id}`)
      await wait()
      return {
        userId: `mock-user-${persona.id}`,
        orgId: persona.identity.org ? `mock-org-${persona.identity.org}` : undefined,
        email: persona.identity.email,
      }
    },

    async mintSession(_identity, persona) {
      log.calls.push(`mintSession:${persona.id}`)
      await wait()
      if (options.failWith) {
        throw new AliasError(500, options.failWith, 'provider-error')
      }
      return { cookies: [sessionCookie(persona.id)] }
    },

    captureSession(req): SessionArtifacts | null {
      log.calls.push('captureSession')
      const cookie = req.headers.get('cookie') ?? ''
      const match = new RegExp(`(?:^|;\\s*)${cookieName}=([^;]+)`).exec(cookie)
      if (!match) return null
      return { cookies: [sessionCookie(decodeURIComponent(match[1]!))] }
    },

    clearSession() {
      log.calls.push('clearSession')
      return {
        cookies: [{ name: cookieName, value: '', options: { path: '/', maxAge: 0 } }],
      }
    },

    identifyActor(req) {
      const cookie = req.headers.get('cookie') ?? ''
      const isPersona = new RegExp(`(?:^|;\\s*)${cookieName}=`).test(cookie)
      return isPersona ? null : (options.actorEmail ?? 'dev@mock.local')
    },
  }
}
