import type { AliasConfig, AuditAction, CookieArtifact } from './types.js'
import { ACTIVE_COOKIE, ACTIVE_STATE_COOKIE, AliasError } from './types.js'
import { applyCookies, getCookie } from './cookies.js'
import { isSafeRoute, mintCallSheetToken, verifyCallSheetToken } from './callSheet.js'
import { mintIntentToken, runGuards } from './guards.js'
import { performExit, performSwitch } from './pipeline.js'
import { resolveAliasEnv } from './env.js'
import { resolveConfig, resolvePersonaState } from './config.js'

export interface AliasHandler {
  GET: (req: Request) => Promise<Response>
  POST: (req: Request) => Promise<Response>
}

const JSON_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' }

function json(body: unknown, status = 200, cookies: CookieArtifact[] = []): Response {
  const res = new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
  applyCookies(res, cookies)
  return res
}

function inert404(): Response {
  // Disabled / production: indistinguishable from a route that does not exist.
  return new Response('Not Found', { status: 404 })
}

async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json()
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/**
 * Mount GET and POST under the configured basePath (default /api/__alias__).
 * Pass the original Fetch Request and return the Response with all Set-Cookie
 * headers intact. Runs on the app's server and reads process.env per request.
 */
export function createAliasHandler(config: AliasConfig): AliasHandler {
  const resolved = resolveConfig(config)
  const prefix = resolved.basePath.replace(/\/+$/, '') + '/'

  async function handle(req: Request): Promise<Response> {
    const env = resolveAliasEnv()
    const url = new URL(req.url)
    if (!url.pathname.startsWith(prefix)) return inert404()
    const op = url.pathname.slice(prefix.length)
    const ctx = { req, config: resolved, env }

    try {
      if (req.method === 'GET' && op === 'state') {
        const refusal = await runGuards(req, env)
        if (refusal) throw refusal
        return json({
          env: env.name,
          activePersonaId: getCookie(req, ACTIVE_COOKIE),
          activeStateId: getCookie(req, ACTIVE_STATE_COOKIE),
          intentToken: await mintIntentToken(env.secret!),
          personas: resolved.personas.map((p) => ({
            id: p.id,
            label: p.label,
            group: p.group ?? null,
            role: p.identity.orgRole ?? null,
            scenario: p.scenario ?? null,
            states: (p.states ?? []).map((s) => ({ id: s.id, label: s.label })),
          })),
        })
      }

      if (req.method === 'POST' && op === 'switch') {
        const refusal = await runGuards(req, env, { requireIntent: true })
        if (refusal) throw refusal
        const body = await readJsonBody(req)
        if (typeof body.personaId !== 'string') {
          throw new AliasError(400, 'personaId required', 'bad-request')
        }
        const route = isSafeRoute(body.route) ? body.route : null
        const stateId = typeof body.stateId === 'string' ? body.stateId : null
        const outcome = await performSwitch(ctx, { personaId: body.personaId, stateId, route })
        return json({ ok: true, personaId: outcome.persona.id }, 200, outcome.setCookies)
      }

      if (req.method === 'POST' && op === 'exit') {
        const refusal = await runGuards(req, env, { requireIntent: true })
        if (refusal) throw refusal
        const body = await readJsonBody(req)
        const route = isSafeRoute(body.route) ? body.route : null
        const outcome = await performExit(ctx, { route })
        return json({ ok: true }, 200, outcome.setCookies)
      }

      if (req.method === 'POST' && op === 'callsheet') {
        const refusal = await runGuards(req, env, { requireIntent: true })
        if (refusal) throw refusal
        const body = await readJsonBody(req)
        const personaId =
          typeof body.personaId === 'string' ? body.personaId : getCookie(req, ACTIVE_COOKIE)
        const persona = resolved.personas.find((p) => p.id === personaId)
        if (!persona) throw new AliasError(404, 'Unknown persona', 'unknown-persona')
        if (!isSafeRoute(body.route)) {
          throw new AliasError(400, 'route must be a same-app path', 'bad-request')
        }
        // Freeze the CURRENT state into the link: an explicit stateId wins
        // (and must exist); else the minting session's active state, ignored
        // if it doesn't belong to this persona (stale cookie).
        const cookieStateId = getCookie(req, ACTIVE_STATE_COOKIE)
        const stateId =
          typeof body.stateId === 'string'
            ? body.stateId
            : cookieStateId && persona.states?.some((s) => s.id === cookieStateId)
              ? cookieStateId
              : null
        const { state, scenario } = resolvePersonaState(persona, stateId)
        const token = await mintCallSheetToken(
          env.secret!,
          {
            route: body.route,
            personaId: persona.id,
            ...(state ? { stateId: state.id } : {}),
            ...(scenario ? { scenarioId: scenario } : {}),
          },
          resolved.callSheetTtlSeconds,
        )
        const enterUrl = `${url.origin}${prefix}enter?token=${encodeURIComponent(token)}`
        return json({ url: enterUrl, expiresInSeconds: resolved.callSheetTtlSeconds })
      }

      if (req.method === 'GET' && op === 'enter') {
        // Shareable link (often literally cross-site): the signed short-lived
        // token is the credential; everything else in the gauntlet still runs.
        const refusal = await runGuards(req, env, { allowCrossSiteNavigation: true })
        if (refusal) throw refusal
        const token = url.searchParams.get('token')
        const claims = token ? await verifyCallSheetToken(env.secret!, token) : null
        if (!claims) {
          throw new AliasError(403, 'Invalid or expired call-sheet token.', 'bad-callsheet')
        }
        const outcome = await performSwitch(ctx, {
          personaId: claims.personaId,
          stateId: claims.stateId ?? null,
          route: claims.route,
          action: 'enter' satisfies AuditAction,
        })
        const res = new Response(null, {
          status: 303,
          headers: { location: claims.route, 'cache-control': 'no-store' },
        })
        applyCookies(res, outcome.setCookies)
        return res
      }

      return inert404()
    } catch (err) {
      if (err instanceof AliasError) {
        if (err.reason === 'disabled' || err.reason === 'environment') return inert404()
        if (err.status >= 500) console.error(`[alias] ${err.reason}: ${err.message}`)
        return json({ error: err.reason, message: err.message }, err.status)
      }
      console.error('[alias] unexpected error', err)
      return json({ error: 'internal', message: 'alias internal error' }, 500)
    }
  }

  return { GET: handle, POST: handle }
}
