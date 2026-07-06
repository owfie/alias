import type { AliasEnv } from './types.js'
import { AliasError } from './types.js'
import { isEnvAllowed } from './env.js'
import { AUD_INTENT, signToken, verifyToken } from './crypto.js'

export const INTENT_TTL_SECONDS = 5 * 60
export const INTENT_HEADER = 'x-alias-intent'

/** Short-lived intent token minted for <AliasProvider>; CSRF/drive-by guard on mutating ops. */
export function mintIntentToken(secret: string): Promise<string> {
  return signToken(secret, AUD_INTENT, {}, INTENT_TTL_SECONDS)
}

export async function verifyIntentToken(secret: string, token: string): Promise<boolean> {
  return (await verifyToken(secret, AUD_INTENT, token)) !== null
}

function hostOf(value: string): string | null {
  try {
    return new URL(value).host
  } catch {
    return null
  }
}

/** Same-origin check from request metadata (Origin / Sec-Fetch-Site when present). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (origin && origin !== 'null') {
    const reqHost = req.headers.get('host') ?? hostOf(req.url)
    if (!reqHost || hostOf(origin) !== reqHost) return false
  } else if (origin === 'null') {
    return false
  }
  const site = req.headers.get('sec-fetch-site')
  // 'none' = direct navigation / non-browser client; 'same-origin' = page fetch.
  if (site && site !== 'same-origin' && site !== 'none') return false
  return true
}

export interface GuardOptions {
  /** Mutating ops must present a valid intent token in the INTENT_HEADER. */
  requireIntent?: boolean
  /**
   * Call-sheet entry is a shareable top-level navigation (often literally
   * cross-site, e.g. clicked in Slack); the signed token is the credential,
   * so the strict origin check is skipped.
   */
  allowCrossSiteNavigation?: boolean
}

/**
 * The guard gauntlet. Returns null when every gate passes; otherwise the
 * refusal to send. Order matters: disabled/production must look like the
 * route does not exist (404, no details) before anything else is examined.
 */
export async function runGuards(
  req: Request,
  env: AliasEnv,
  opts: GuardOptions = {},
): Promise<AliasError | null> {
  if (!env.enabled) return new AliasError(404, 'Not found', 'disabled')
  if (!isEnvAllowed(env.name)) return new AliasError(404, 'Not found', 'environment')

  if (!env.secret || env.secret.length < 16) {
    return new AliasError(
      500,
      'alias is enabled but ALIAS_SECRET is missing or shorter than 16 characters.',
      'misconfigured',
    )
  }

  if (!opts.allowCrossSiteNavigation && !isSameOrigin(req)) {
    return new AliasError(403, 'Cross-origin request refused.', 'cross-origin')
  }

  if (opts.requireIntent) {
    const token = req.headers.get(INTENT_HEADER)
    if (!token || !(await verifyIntentToken(env.secret, token))) {
      return new AliasError(403, 'Missing or invalid intent token.', 'bad-intent')
    }
  }

  return null
}
