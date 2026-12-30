import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type {
  AdapterCtx,
  AuthAdapter,
  CookieArtifact,
  CookieOptions,
  Identity,
  Persona,
  SessionArtifacts,
} from '@alias-is/core'
import { AliasError, parseCookieHeader } from '@alias-is/core'

export interface SupabaseAdapterOptions {
  /** Defaults to NEXT_PUBLIC_SUPABASE_URL. */
  url?: string
  /** Defaults to NEXT_PUBLIC_SUPABASE_ANON_KEY. */
  anonKey?: string
  /** Defaults to SUPABASE_SERVICE_ROLE_KEY. Server-only — never expose. */
  serviceRoleKey?: string
  /**
   * Reserved domain for fixture users (default 'personas.local'). Every
   * persona email MUST use it — alias never mints sessions for identities
   * that could belong to real end users.
   */
  personaEmailDomain?: string
  /**
   * App-owned hook: resolve/create the persona's org and upsert its
   * membership row(s). Runs inside ensureIdentity with the service-role
   * client; must be idempotent. Return the orgId for the seed ctx.
   */
  ensureMembership?: (args: {
    admin: SupabaseClient
    persona: Persona
    userId: string
    email: string
  }) => Promise<{ orgId?: string } | void>
}

interface ResolvedOptions {
  url: string
  anonKey: string
  serviceRoleKey: string
  personaEmailDomain: string
  ensureMembership: SupabaseAdapterOptions['ensureMembership']
}

function resolveOptions(options: SupabaseAdapterOptions): ResolvedOptions {
  const url = options.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = options.anonKey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const serviceRoleKey = options.serviceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url) throw new Error('[alias/supabase] missing url (NEXT_PUBLIC_SUPABASE_URL)')
  if (!anonKey) throw new Error('[alias/supabase] missing anonKey (NEXT_PUBLIC_SUPABASE_ANON_KEY)')
  if (!serviceRoleKey) {
    throw new Error('[alias/supabase] missing serviceRoleKey (SUPABASE_SERVICE_ROLE_KEY)')
  }
  return {
    url,
    anonKey,
    serviceRoleKey,
    personaEmailDomain: options.personaEmailDomain ?? 'personas.local',
    ensureMembership: options.ensureMembership,
  }
}

/**
 * Default supabase-js storage key for a project URL — `sb-<ref>-auth-token`,
 * where <ref> is the first hostname label (verified against supabase-js:
 * `sb-${baseUrl.hostname.split('.')[0]}-auth-token`). On the local stack this
 * is `sb-127-auth-token`.
 */
export function storageKeyForUrl(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
}

/** Never capture or restore another Supabase project's session. */
export function isSupabaseAuthCookie(name: string, storageKey: string): boolean {
  if (!name.startsWith(storageKey)) return false
  return /^(?:-code-verifier)?(?:\.\d+)?$/.test(name.slice(storageKey.length))
}

/** Combine base + numbered chunks the way @supabase/ssr does. */
function combineChunkedValue(jar: Map<string, string>, key: string): string | null {
  const single = jar.get(key)
  if (single) return single
  let combined = ''
  for (let i = 0; i < 16; i++) {
    const chunk = jar.get(`${key}.${i}`)
    if (chunk === undefined) break
    combined += chunk
  }
  return combined || null
}

function base64UrlDecode(value: string): string {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4))
  return Buffer.from(b64 + pad, 'base64').toString('utf8')
}

/** Decode a stored session value (handles the `base64-` cookieEncoding prefix). */
function decodeSessionValue(value: string): Record<string, unknown> | null {
  try {
    const json = value.startsWith('base64-') ? base64UrlDecode(value.slice(7)) : value
    const parsed: unknown = JSON.parse(json)
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

type SsrCookieOptions = Omit<CookieOptions, 'sameSite'> & {
  sameSite?: boolean | 'lax' | 'strict' | 'none'
}

function normalizeCookieOptions(options: SsrCookieOptions | undefined): CookieOptions {
  const { sameSite, ...rest } = options ?? {}
  return {
    ...rest,
    ...(sameSite === true
      ? { sameSite: 'strict' as const }
      : sameSite === false || sameSite === undefined
        ? {}
        : { sameSite }),
  }
}

const RESTORE_OPTIONS: CookieOptions = {
  path: '/',
  sameSite: 'lax',
  httpOnly: false,
  maxAge: 400 * 24 * 60 * 60,
}

export function supabaseAdapter(options: SupabaseAdapterOptions = {}): AuthAdapter {
  // Resolved lazily so importing alias.config in a context without env vars
  // (e.g. the client bundle would fail the build anyway) doesn't throw.
  let resolved: ResolvedOptions | null = null
  let admin: SupabaseClient | null = null
  // Per-run passwords: ensureIdentity rotates the fixture password on every
  // switch; mintSession (same pipeline run) signs in with it.
  const passwords = new WeakMap<Identity, string>()

  function opts(): ResolvedOptions {
    resolved ??= resolveOptions(options)
    return resolved
  }

  function adminClient(): SupabaseClient {
    admin ??= createClient(opts().url, opts().serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    return admin
  }

  async function findUserByEmail(email: string): Promise<User | null> {
    const client = adminClient()
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 })
      if (error) throw new AliasError(500, `listUsers failed: ${error.message}`, 'provider-error')
      const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
      if (hit) return hit
      if (data.users.length < 200) return null
    }
    return null
  }

  return {
    async ensureIdentity(persona: Persona, _ctx: AdapterCtx): Promise<Identity> {
      const { personaEmailDomain, ensureMembership } = opts()
      const email = persona.identity.email.toLowerCase()
      if (!email.endsWith(`@${personaEmailDomain}`)) {
        throw new AliasError(
          400,
          `Persona '${persona.id}' email must use the reserved domain @${personaEmailDomain}; ` +
            `alias never mints sessions for identities that could belong to real users.`,
          'reserved-domain',
        )
      }

      const client = adminClient()
      const password = crypto.randomUUID() + crypto.randomUUID()
      const appMetadata = {
        ...(persona.identity.orgRole ? { role: persona.identity.orgRole } : {}),
        ...(persona.identity.org ? { org: persona.identity.org } : {}),
        ...persona.identity.appMetadata,
        alias: true,
      }

      let user = await findUserByEmail(email)
      if (!user) {
        const { data, error } = await client.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          app_metadata: appMetadata,
          user_metadata: { alias_persona: persona.id },
        })
        if (error) {
          // Lost a create race — reconcile the existing user instead.
          user = await findUserByEmail(email)
          if (!user) {
            throw new AliasError(500, `createUser failed: ${error.message}`, 'provider-error')
          }
        } else {
          user = data.user
        }
      }
      if (!user) throw new AliasError(500, 'could not resolve fixture user', 'provider-error')

      if (user.app_metadata?.alias !== true) {
        throw new AliasError(
          409,
          'The configured email already belongs to an account outside Alias.',
          'not-fixture',
        )
      }

      // Self-healing: reconcile password + metadata to spec on EVERY switch.
      const { error: updateError } = await client.auth.admin.updateUserById(user.id, {
        password,
        email_confirm: true,
        app_metadata: appMetadata,
        user_metadata: { ...user.user_metadata, alias_persona: persona.id },
      })
      if (updateError) {
        throw new AliasError(500, `updateUserById failed: ${updateError.message}`, 'provider-error')
      }

      let orgId: string | undefined
      if (ensureMembership) {
        const result = await ensureMembership({ admin: client, persona, userId: user.id, email })
        orgId = result?.orgId
      }

      const identity = { userId: user.id, email, ...(orgId ? { orgId } : {}) }
      passwords.set(identity, password)
      return identity
    },

    async mintSession(
      identity: Identity,
      persona: Persona,
      ctx: AdapterCtx,
    ): Promise<SessionArtifacts> {
      const { url, anonKey } = opts()
      const password = passwords.get(identity)
      if (!password) {
        throw new AliasError(
          500,
          'mintSession called without a prior ensureIdentity in this run',
          'pipeline-order',
        )
      }

      // A REAL password grant through @supabase/ssr's own cookie writer:
      // naming, chunking (3180 bytes) and base64url encoding are exactly what
      // the host app's middleware expects, at whatever version it runs.
      const recorded: CookieArtifact[] = []
      const requestCookies = parseCookieHeader(ctx.req.headers.get('cookie'))
      const client = createServerClient(url, anonKey, {
        cookies: {
          getAll() {
            return [...requestCookies].map(([name, value]) => ({ name, value }))
          },
          setAll(cookies) {
            for (const cookie of cookies) {
              recorded.push({
                name: cookie.name,
                value: cookie.value,
                options: normalizeCookieOptions(cookie.options as SsrCookieOptions),
              })
            }
          },
        },
      })

      const { error } = await client.auth.signInWithPassword({ email: identity.email, password })
      passwords.delete(identity)
      if (error) {
        throw new AliasError(500, `password grant failed: ${error.message}`, 'provider-error')
      }
      if (recorded.length === 0) {
        throw new AliasError(
          500,
          'sign-in succeeded but @supabase/ssr wrote no session cookies',
          'provider-error',
        )
      }
      return { cookies: recorded }
    },

    captureSession(req: Request): SessionArtifacts | null {
      const storageKey = storageKeyForUrl(opts().url)
      const jar = parseCookieHeader(req.headers.get('cookie'))
      const cookies: CookieArtifact[] = []
      for (const [name, value] of jar) {
        if (isSupabaseAuthCookie(name, storageKey)) {
          cookies.push({ name, value, options: { ...RESTORE_OPTIONS } })
        }
      }
      return cookies.length > 0 ? { cookies } : null
    },

    clearSession(): SessionArtifacts {
      const storageKey = storageKeyForUrl(opts().url)
      const names = [
        storageKey,
        `${storageKey}-code-verifier`,
        ...Array.from({ length: 8 }, (_, i) => `${storageKey}.${i}`),
      ]
      return {
        cookies: names.map((name) => ({
          name,
          value: '',
          options: { path: '/', sameSite: 'lax', maxAge: 0 },
        })),
      }
    },

    identifyActor(req: Request): string | null {
      const storageKey = storageKeyForUrl(opts().url)
      const jar = parseCookieHeader(req.headers.get('cookie'))
      const raw = combineChunkedValue(jar, storageKey)
      if (!raw) return null
      const session = decodeSessionValue(raw)
      const user = session?.user as { email?: string; id?: string } | undefined
      return user?.email ?? user?.id ?? null
    },
  }
}
