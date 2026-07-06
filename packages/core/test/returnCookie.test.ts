import { describe, expect, it } from 'vitest'
import {
  expireReturnCookies,
  openReturnCookie,
  RETURN_COOKIE,
  sealReturnCookie,
} from '../src/index.js'
import { makeRequest, SECRET } from './helpers.js'

const smallPayload = {
  cookies: [{ name: 'sb-127-auth-token', value: 'abc', options: { path: '/' } }],
  actor: 'dev@example.test',
  ts: '2026-07-05T00:00:00.000Z',
}

describe('__alias_return round-trip', () => {
  it('seals and opens exactly', async () => {
    const sealed = await sealReturnCookie(SECRET, smallPayload, { secure: false })
    expect(sealed).toHaveLength(1)
    expect(sealed[0]!.name).toBe(RETURN_COOKIE)
    expect(sealed[0]!.options.httpOnly).toBe(true)

    const req = makeRequest({ cookies: { [RETURN_COOKIE]: sealed[0]!.value } })
    const opened = await openReturnCookie(SECRET, req)
    expect(opened?.cookies).toEqual(smallPayload.cookies)
    expect(opened?.actor).toBe('dev@example.test')
  })

  it('chunks large sessions and recombines them exactly', async () => {
    const bigPayload = {
      cookies: [
        { name: 'sb-127-auth-token.0', value: 'x'.repeat(3180), options: { path: '/' } },
        { name: 'sb-127-auth-token.1', value: 'y'.repeat(2500), options: { path: '/' } },
      ],
      actor: null,
      ts: '2026-07-05T00:00:00.000Z',
    }
    const sealed = await sealReturnCookie(SECRET, bigPayload, { secure: false })
    expect(sealed.length).toBeGreaterThan(1)
    expect(sealed.map((c) => c.name)).toEqual(sealed.map((_, i) => `${RETURN_COOKIE}.${i}`))
    for (const c of sealed) expect(c.value.length).toBeLessThanOrEqual(3180)

    const req = makeRequest({
      cookies: Object.fromEntries(sealed.map((c) => [c.name, c.value])),
    })
    const opened = await openReturnCookie(SECRET, req)
    expect(opened?.cookies).toEqual(bigPayload.cookies)
  })

  it('rejects tampered ciphertext', async () => {
    const sealed = await sealReturnCookie(SECRET, smallPayload, { secure: false })
    // Flip the first char of the ciphertext segment (JWE compact:
    // header.key.iv.CIPHERTEXT.tag) — the trailing tag char only carries 2
    // significant base64url bits, so flipping it can be a decode no-op.
    const parts = sealed[0]!.value.split('.')
    parts[3] = (parts[3]![0] === 'A' ? 'B' : 'A') + parts[3]!.slice(1)
    const tampered = parts.join('.')
    const req = makeRequest({ cookies: { [RETURN_COOKIE]: tampered } })
    expect(await openReturnCookie(SECRET, req)).toBeNull()
  })

  it('rejects a cookie sealed with a different secret', async () => {
    const sealed = await sealReturnCookie('another-secret-of-decent-length', smallPayload, {
      secure: false,
    })
    const req = makeRequest({ cookies: { [RETURN_COOKIE]: sealed[0]!.value } })
    expect(await openReturnCookie(SECRET, req)).toBeNull()
  })

  it('expires every present chunk on exit', async () => {
    const req = makeRequest({
      cookies: {
        [`${RETURN_COOKIE}.0`]: 'a',
        [`${RETURN_COOKIE}.1`]: 'b',
        unrelated: 'keep',
      },
    })
    const expired = expireReturnCookies(req)
    const names = expired.map((c) => c.name)
    expect(names).toContain(RETURN_COOKIE)
    expect(names).toContain(`${RETURN_COOKIE}.0`)
    expect(names).toContain(`${RETURN_COOKIE}.1`)
    expect(names).not.toContain('unrelated')
    for (const c of expired) expect(c.options.maxAge).toBe(0)
  })
})
