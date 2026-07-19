import { AUD_CALLSHEET, signToken, verifyToken } from './crypto.js'

/** A scene: route + persona (+ its state/scenario), as a signed shareable token. */
export interface CallSheetClaims {
  route: string
  personaId: string
  stateId?: string
  scenarioId?: string
}

/** Only same-app absolute paths may be call-sheet targets (open-redirect guard). */
export function isSafeRoute(route: unknown): route is string {
  return (
    typeof route === 'string' &&
    route.startsWith('/') &&
    !route.startsWith('//') &&
    !route.startsWith('/\\') &&
    !route.includes('\n') &&
    !route.includes('\r')
  )
}

export function mintCallSheetToken(
  secret: string,
  claims: CallSheetClaims,
  ttlSeconds: number,
): Promise<string> {
  if (!isSafeRoute(claims.route)) {
    throw new Error(`[alias] call-sheet route must be a same-app path, got: ${String(claims.route)}`)
  }
  return signToken(secret, AUD_CALLSHEET, { ...claims }, ttlSeconds)
}

/** Expired/malformed/tampered tokens → null. */
export async function verifyCallSheetToken(
  secret: string,
  token: string,
): Promise<CallSheetClaims | null> {
  const payload = await verifyToken(secret, AUD_CALLSHEET, token)
  if (!payload) return null
  const { route, personaId, stateId, scenarioId } = payload as Record<string, unknown>
  if (!isSafeRoute(route) || typeof personaId !== 'string') return null
  return {
    route,
    personaId,
    ...(typeof stateId === 'string' ? { stateId } : {}),
    ...(typeof scenarioId === 'string' ? { scenarioId } : {}),
  }
}
