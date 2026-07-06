import type { CookieArtifact } from './types.js'
import { RETURN_COOKIE } from './types.js'
import { decryptPayload, encryptPayload } from './crypto.js'
import { expireCookie, parseCookieHeader } from './cookies.js'

/**
 * The developer's real session, captured on the FIRST switch and restored on
 * exit — always exit to self, never to the previous persona.
 *
 * The sealed JWE can exceed the ~4096-byte browser cookie limit (a captured
 * Supabase session is itself chunked at 3180 bytes), so the return cookie is
 * chunked the same way: `__alias_return` when it fits, else
 * `__alias_return.0`, `__alias_return.1`, …
 */

export interface ReturnPayload {
  cookies: CookieArtifact[]
  actor: string | null
  ts: string
}

const CHUNK_SIZE = 3180
const MAX_CHUNKS = 8
const RETURN_TTL_SECONDS = 8 * 60 * 60

function chunkNames(): string[] {
  return [RETURN_COOKIE, ...Array.from({ length: MAX_CHUNKS }, (_, i) => `${RETURN_COOKIE}.${i}`)]
}

/** Raw presence check — is a return cookie (any chunk) on the request? */
export function hasReturnCookie(req: Request): boolean {
  const jar = parseCookieHeader(req.headers.get('cookie'))
  return jar.has(RETURN_COOKIE) || jar.has(`${RETURN_COOKIE}.0`)
}

function readReturnValue(req: Request): string | null {
  const jar = parseCookieHeader(req.headers.get('cookie'))
  const single = jar.get(RETURN_COOKIE)
  if (single) return single
  let combined = ''
  for (let i = 0; i < MAX_CHUNKS; i++) {
    const chunk = jar.get(`${RETURN_COOKIE}.${i}`)
    if (chunk === undefined) break
    combined += chunk
  }
  return combined || null
}

export async function sealReturnCookie(
  secret: string,
  payload: ReturnPayload,
  opts: { secure: boolean },
): Promise<CookieArtifact[]> {
  const jwe = await encryptPayload(
    secret,
    { cookies: payload.cookies, actor: payload.actor, ts: payload.ts },
    RETURN_TTL_SECONDS,
  )
  const options = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: opts.secure,
    maxAge: RETURN_TTL_SECONDS,
  }
  if (jwe.length <= CHUNK_SIZE) {
    return [{ name: RETURN_COOKIE, value: jwe, options }]
  }
  const out: CookieArtifact[] = []
  for (let i = 0; i * CHUNK_SIZE < jwe.length; i++) {
    if (i >= MAX_CHUNKS) {
      throw new Error('[alias] return session too large to persist safely')
    }
    out.push({
      name: `${RETURN_COOKIE}.${i}`,
      value: jwe.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
      options,
    })
  }
  return out
}

/** Decrypt the return cookie. Tampered/expired/absent → null. */
export async function openReturnCookie(secret: string, req: Request): Promise<ReturnPayload | null> {
  const raw = readReturnValue(req)
  if (!raw) return null
  const payload = await decryptPayload(secret, raw)
  if (!payload || !Array.isArray(payload.cookies)) return null
  return {
    cookies: payload.cookies as CookieArtifact[],
    actor: typeof payload.actor === 'string' ? payload.actor : null,
    ts: typeof payload.ts === 'string' ? payload.ts : '',
  }
}

/** Expire every present return-cookie chunk (and the base name, defensively). */
export function expireReturnCookies(req: Request): CookieArtifact[] {
  const jar = parseCookieHeader(req.headers.get('cookie'))
  return chunkNames()
    .filter((name, i) => i === 0 || jar.has(name))
    .map((name) => expireCookie(name, { httpOnly: true, sameSite: 'lax' }))
}
