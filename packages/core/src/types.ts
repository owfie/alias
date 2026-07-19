/**
 * @alias-is/core — shared types.
 *
 * Vocabulary note: code uses the plain layer only (`persona`, `scenario`,
 * `scene`). Brand terms (Stand-in, Cast, Setup, Call sheet) live in UI copy.
 */

export type AliasEnvName = 'development' | 'preview' | 'staging' | 'production' | 'unknown'

/** Environments in which alias is permitted to operate. Production is never allowed. */
export const ALLOWED_ENVS: ReadonlySet<AliasEnvName> = new Set([
  'development',
  'preview',
  'staging',
])

export interface AliasEnv {
  /** Resolved deployment environment (VERCEL_ENV > ALIAS_ENV > NODE_ENV). */
  name: AliasEnvName
  /** `ALIAS_ENABLED === 'true'`. */
  enabled: boolean
  /** `ALIAS_SECRET` — encrypts the return cookie, signs intent + call-sheet tokens. */
  secret: string | undefined
}

export interface CookieOptions {
  domain?: string
  expires?: Date
  httpOnly?: boolean
  maxAge?: number
  path?: string
  sameSite?: 'lax' | 'strict' | 'none'
  secure?: boolean
}

export interface CookieArtifact {
  name: string
  value: string
  options: CookieOptions
}

/** Real session material as the provider's own middleware expects it. */
export interface SessionArtifacts {
  cookies: CookieArtifact[]
}

/** Resolved provider identity for a persona (output of ensureIdentity). */
export interface Identity {
  userId: string
  orgId?: string
  email: string
}

/** Declarative identity spec on a persona — providers reconcile to this on every switch. */
export interface PersonaIdentitySpec {
  email: string
  /** App-defined org key (e.g. a slug); resolved to an orgId by the adapter/app hook. */
  org?: string
  /** Role within the org (app-defined, e.g. 'owner' | 'admin' | 'member'). */
  orgRole?: string
  /** Extra provider app_metadata merged onto the fixture user. */
  appMetadata?: Record<string, unknown>
}

/**
 * A named data state a persona can be switched into (§5 two-step picker).
 * Labels are state descriptors (`Day 13 · no card`, `Year one`) — the persona
 * label itself names only a user type.
 */
export interface PersonaState {
  id: string
  label: string
  /** Named data scenario; passed to the config seed hook after identity resolution. */
  scenario: string
}

export interface Persona {
  id: string
  label: string
  /** Optional grouping in the switcher UI. */
  group?: string
  identity: PersonaIdentitySpec
  /**
   * Single-scenario shorthand — the persona's default state. Passed to the
   * config seed hook after identity resolution.
   */
  scenario?: string
  /**
   * Alternate data states (each with its own scenario). If `scenario` is
   * absent, the FIRST state is the persona's default, so switching to the
   * persona without naming a state never lands on unseeded data.
   */
  states?: PersonaState[]
}

export interface AdapterCtx {
  req: Request
  config: ResolvedConfig
  env: AliasEnv
}

export interface AuthAdapter {
  /**
   * Idempotently create/reconcile the provider user this persona describes.
   * Self-healing: every switch reconciles role/org/metadata to spec.
   */
  ensureIdentity(persona: Persona, ctx: AdapterCtx): Promise<Identity>

  /** Produce REAL session artifacts the provider's own middleware accepts. */
  mintSession(identity: Identity, persona: Persona, ctx: AdapterCtx): Promise<SessionArtifacts>

  /** Read the caller's current session cookies (for exit-to-self). */
  captureSession(req: Request): SessionArtifacts | null

  /** Expired/cleared cookie versions. */
  clearSession(): SessionArtifacts

  /**
   * Optional: best-effort identifier (e.g. email) of the CURRENT session's
   * user, for the audit trail. Unverified decode is acceptable here — audit
   * metadata, not authorization.
   */
  identifyActor?(req: Request): Promise<string | null> | string | null
}

/** Context handed to the developer-owned seed hook — the RESOLVED identity. */
export interface SeedCtx extends Identity {
  persona: Persona
}

export type AuditAction = 'switch' | 'exit' | 'enter'

export interface AuditRecord {
  ts: string
  /** Best-effort identifier of the human developer driving the switch. */
  actor: string | null
  action: AuditAction
  personaId: string | null
  scenario: string | null
  route: string | null
  env: AliasEnvName
}

export interface AliasConfig {
  adapter: AuthAdapter
  personas: Persona[]
  /**
   * Developer-owned scenario seeding. CONTRACT: idempotent (runs on EVERY
   * switch), scoped to the ctx identity, server-only.
   */
  seed?: (scenario: string, ctx: SeedCtx) => void | Promise<void>
  /** Audit sink. Default: structured console line. Every mint and exit is audited. */
  onAudit?: (record: AuditRecord) => void | Promise<void>
  /** Mount point of the route handler. Default '/api/__alias__'. */
  basePath?: string
  /** Call-sheet token TTL in seconds. Default 900 (15 minutes). */
  callSheetTtlSeconds?: number
}

export interface ResolvedConfig {
  adapter: AuthAdapter
  personas: Persona[]
  seed?: (scenario: string, ctx: SeedCtx) => void | Promise<void>
  onAudit: (record: AuditRecord) => void | Promise<void>
  basePath: string
  callSheetTtlSeconds: number
}

/** Cookie names owned by alias itself. */
export const RETURN_COOKIE = '__alias_return'
export const ACTIVE_COOKIE = '__alias_active'
export const ACTIVE_STATE_COOKIE = '__alias_active_state'

/** Error carrying an HTTP status; the handler maps it onto the response. */
export class AliasError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Machine-readable reason, safe to return to the (same-origin, dev-only) client. */
    public readonly reason: string = 'error',
  ) {
    super(message)
    this.name = 'AliasError'
  }
}
