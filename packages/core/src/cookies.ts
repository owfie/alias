import type { CookieArtifact, CookieOptions } from './types.js'

/** Serialize a cookie for a Set-Cookie header. */
export function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`]
  if (options.path !== undefined) parts.push(`Path=${options.path}`)
  if (options.domain) parts.push(`Domain=${options.domain}`)
  if (options.maxAge !== undefined) parts.push(`Max-Age=${Math.trunc(options.maxAge)}`)
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`)
  if (options.httpOnly) parts.push('HttpOnly')
  if (options.secure) parts.push('Secure')
  if (options.sameSite) {
    const v = options.sameSite
    parts.push(`SameSite=${v.charAt(0).toUpperCase()}${v.slice(1)}`)
  }
  return parts.join('; ')
}

/** Parse a Cookie request header into name/value pairs (first occurrence wins). */
export function parseCookieHeader(header: string | null): Map<string, string> {
  const out = new Map<string, string>()
  if (!header) return out
  for (const pair of header.split(/;\s*/)) {
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const name = pair.slice(0, eq).trim()
    if (out.has(name)) continue
    let value = pair.slice(eq + 1).trim()
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
    try {
      value = decodeURIComponent(value)
    } catch {
      // leave undecodable values as-is
    }
    out.set(name, value)
  }
  return out
}

export function getCookie(req: Request, name: string): string | null {
  return parseCookieHeader(req.headers.get('cookie')).get(name) ?? null
}

/** Apply cookie artifacts to a Response via Set-Cookie headers. */
export function applyCookies(res: Response, cookies: CookieArtifact[]): void {
  for (const c of cookies) {
    res.headers.append('Set-Cookie', serializeCookie(c.name, c.value, c.options))
  }
}

export function expireCookie(name: string, options: CookieOptions = {}): CookieArtifact {
  return { name, value: '', options: { path: '/', ...options, maxAge: 0 } }
}
