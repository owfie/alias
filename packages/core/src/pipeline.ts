import type {
  AdapterCtx,
  AliasEnv,
  AuditAction,
  AuditRecord,
  CookieArtifact,
  Identity,
  Persona,
  ResolvedConfig,
} from './types.js'
import { ACTIVE_COOKIE, ACTIVE_STATE_COOKIE, AliasError } from './types.js'
import { resolvePersonaState } from './config.js'
import { expireCookie, getCookie } from './cookies.js'
import {
  expireReturnCookies,
  hasReturnCookie,
  openReturnCookie,
  sealReturnCookie,
} from './returnCookie.js'

export interface PipelineCtx {
  req: Request
  config: ResolvedConfig
  env: AliasEnv
}

export interface SwitchOutcome {
  setCookies: CookieArtifact[]
  persona: Persona
  identity: Identity
  audit: AuditRecord
}

export interface ExitOutcome {
  setCookies: CookieArtifact[]
  audit: AuditRecord
}

function requireSecret(env: AliasEnv): string {
  // Guards run before the pipeline; this is a defense-in-depth invariant.
  if (!env.secret) throw new AliasError(500, 'ALIAS_SECRET missing', 'misconfigured')
  return env.secret
}

function isSecureRequest(req: Request): boolean {
  return req.url.startsWith('https:') || req.headers.get('x-forwarded-proto') === 'https'
}

async function resolveActor(ctx: PipelineCtx): Promise<string | null> {
  const { adapter } = ctx.config
  if (!adapter.identifyActor) return null
  try {
    return (await adapter.identifyActor(ctx.req)) ?? null
  } catch {
    return null
  }
}

export function activePersonaId(req: Request): string | null {
  return getCookie(req, ACTIVE_COOKIE)
}

/**
 * The switch pipeline (§6.4). One reusable function: the HTTP handler, the
 * call-sheet handler, and (later) MCP all call this. Guards MUST have already
 * passed — this function performs the swap, it does not authorize it.
 */
export async function performSwitch(
  ctx: PipelineCtx,
  opts: { personaId: string; stateId?: string | null; route?: string | null; action?: AuditAction },
): Promise<SwitchOutcome> {
  const { config, env, req } = ctx
  const secret = requireSecret(env)
  const action = opts.action ?? 'switch'

  const persona = config.personas.find((p) => p.id === opts.personaId)
  if (!persona) {
    throw new AliasError(404, `Unknown persona '${opts.personaId}'`, 'unknown-persona')
  }
  const { state, scenario } = resolvePersonaState(persona, opts.stateId)

  const setCookies: CookieArtifact[] = []
  let actor: string | null

  if (!hasReturnCookie(req)) {
    // First switch: capture SELF. Even a logged-out self is captured (empty
    // cookie list) so exit restores "logged out", not the previous persona.
    actor = await resolveActor(ctx)
    const captured = config.adapter.captureSession(req) ?? { cookies: [] }
    setCookies.push(
      ...(await sealReturnCookie(
        secret,
        { cookies: captured.cookies, actor, ts: new Date().toISOString() },
        { secure: isSecureRequest(req) },
      )),
    )
  } else {
    // Already swapped: keep the original return cookie; actor comes from it.
    const payload = await openReturnCookie(secret, req)
    actor = payload?.actor ?? null
  }

  const adapterCtx: AdapterCtx = { req, config, env }
  const identity = await config.adapter.ensureIdentity(persona, adapterCtx)

  // Seeding runs AFTER ensureIdentity: scenario data attaches to a resolved
  // user/org. The seed hook is developer-owned and contractually idempotent.
  if (scenario && config.seed) {
    await config.seed(scenario, { ...identity, persona })
  }

  const session = await config.adapter.mintSession(identity, persona, adapterCtx)
  setCookies.push(...session.cookies)
  const activeCookieOptions = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isSecureRequest(req),
    maxAge: 8 * 60 * 60,
  }
  setCookies.push({ name: ACTIVE_COOKIE, value: persona.id, options: activeCookieOptions })
  setCookies.push(
    state
      ? { name: ACTIVE_STATE_COOKIE, value: state.id, options: activeCookieOptions }
      : expireCookie(ACTIVE_STATE_COOKIE, { httpOnly: true, sameSite: 'lax' }),
  )

  const audit: AuditRecord = {
    ts: new Date().toISOString(),
    actor,
    action,
    personaId: persona.id,
    scenario,
    route: opts.route ?? null,
    env: env.name,
  }
  await config.onAudit(audit)

  return { setCookies, persona, identity, audit }
}

/** Exit-to-self: restore the captured return session, clear alias cookies, audit. */
export async function performExit(
  ctx: PipelineCtx,
  opts: { route?: string | null } = {},
): Promise<ExitOutcome> {
  const { config, env, req } = ctx
  const secret = requireSecret(env)

  const payload = await openReturnCookie(secret, req)

  // Expire every session cookie the CURRENT (persona) session put on the
  // request — a persona session may have more chunks than the restored one,
  // and stale chunks would corrupt the recombined value.
  const byName = new Map<string, CookieArtifact>()
  const current = config.adapter.captureSession(req)
  for (const c of config.adapter.clearSession().cookies) byName.set(c.name, c)
  if (current) {
    for (const c of current.cookies) byName.set(c.name, expireCookie(c.name, c.options))
  }

  // Restore self exactly (or leave everything cleared if self was logged out
  // or the cookie was tampered with — fail closed, never fail into a persona).
  if (payload) {
    for (const c of payload.cookies) byName.set(c.name, c)
  }

  const setCookies = [
    ...byName.values(),
    ...expireReturnCookies(req),
    expireCookie(ACTIVE_COOKIE, { httpOnly: true, sameSite: 'lax' }),
    expireCookie(ACTIVE_STATE_COOKIE, { httpOnly: true, sameSite: 'lax' }),
  ]

  const audit: AuditRecord = {
    ts: new Date().toISOString(),
    actor: payload?.actor ?? null,
    action: 'exit',
    personaId: activePersonaId(req),
    scenario: null,
    route: opts.route ?? null,
    env: env.name,
  }
  await config.onAudit(audit)

  return { setCookies, audit }
}
