import { EncryptJWT, jwtDecrypt, SignJWT, jwtVerify } from 'jose'

const enc = new TextEncoder()

/** Derive a 256-bit key from ALIAS_SECRET for JWE (A256GCM) / HS256. */
async function deriveKey(secret: string, purpose: string): Promise<Uint8Array> {
  const material = enc.encode(`alias:${purpose}:${secret}`)
  const digest = await crypto.subtle.digest('SHA-256', material)
  return new Uint8Array(digest)
}

export const AUD_INTENT = 'alias:intent'
export const AUD_CALLSHEET = 'alias:callsheet'
export const AUD_RETURN = 'alias:return'

/** Encrypt an arbitrary JSON payload into a compact JWE (dir + A256GCM). */
export async function encryptPayload(
  secret: string,
  payload: Record<string, unknown>,
  ttlSeconds: number,
): Promise<string> {
  const key = await deriveKey(secret, 'jwe')
  return new EncryptJWT(payload)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setAudience(AUD_RETURN)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .encrypt(key)
}

/** Decrypt a JWE produced by encryptPayload. Returns null on any failure. */
export async function decryptPayload(
  secret: string,
  token: string,
): Promise<Record<string, unknown> | null> {
  try {
    const key = await deriveKey(secret, 'jwe')
    const { payload } = await jwtDecrypt(token, key, { audience: AUD_RETURN })
    return payload as Record<string, unknown>
  } catch {
    return null
  }
}

/** Sign a short-lived JWT (HS256) for the given audience. */
export async function signToken(
  secret: string,
  audience: string,
  claims: Record<string, unknown>,
  ttlSeconds: number,
): Promise<string> {
  const key = await deriveKey(secret, 'jws')
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key)
}

/** Verify a JWT for the given audience. Returns claims or null. */
export async function verifyToken(
  secret: string,
  audience: string,
  token: string,
): Promise<Record<string, unknown> | null> {
  try {
    const key = await deriveKey(secret, 'jws')
    const { payload } = await jwtVerify(token, key, {
      audience,
      algorithms: ['HS256'],
    })
    return payload as Record<string, unknown>
  } catch {
    return null
  }
}
