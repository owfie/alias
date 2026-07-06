import { describe, expect, it } from 'vitest'
import { INTENT_HEADER, mintIntentToken, runGuards, signToken, AUD_INTENT } from '../src/index.js'
import { makeEnv, makeRequest, SECRET } from './helpers.js'

describe('guard gauntlet', () => {
  it('refuses with 404 when disabled', async () => {
    const refusal = await runGuards(makeRequest(), makeEnv({ enabled: false }))
    expect(refusal?.status).toBe(404)
    expect(refusal?.reason).toBe('disabled')
  })

  it('refuses with 404 in production even when enabled', async () => {
    const refusal = await runGuards(makeRequest(), makeEnv({ name: 'production' }))
    expect(refusal?.status).toBe(404)
    expect(refusal?.reason).toBe('environment')
  })

  it('refuses in unknown environments', async () => {
    const refusal = await runGuards(makeRequest(), makeEnv({ name: 'unknown' }))
    expect(refusal?.reason).toBe('environment')
  })

  it('refuses when the secret is missing or weak', async () => {
    expect((await runGuards(makeRequest(), makeEnv({ secret: undefined })))?.reason).toBe(
      'misconfigured',
    )
    expect((await runGuards(makeRequest(), makeEnv({ secret: 'short' })))?.reason).toBe(
      'misconfigured',
    )
  })

  it('refuses cross-origin requests (Origin mismatch)', async () => {
    const req = makeRequest({
      url: 'http://app.local/api/__alias__/switch',
      headers: { origin: 'https://evil.example', host: 'app.local' },
    })
    const refusal = await runGuards(req, makeEnv())
    expect(refusal?.status).toBe(403)
    expect(refusal?.reason).toBe('cross-origin')
  })

  it('refuses cross-site fetches (Sec-Fetch-Site)', async () => {
    const req = makeRequest({ headers: { 'sec-fetch-site': 'cross-site' } })
    const refusal = await runGuards(req, makeEnv())
    expect(refusal?.reason).toBe('cross-origin')
  })

  it('allows cross-site top-level navigation only when explicitly permitted (call sheets)', async () => {
    const req = makeRequest({ method: 'GET', headers: { 'sec-fetch-site': 'cross-site' } })
    expect(await runGuards(req, makeEnv(), { allowCrossSiteNavigation: true })).toBeNull()
  })

  it('accepts same-origin requests with matching Origin', async () => {
    const req = makeRequest({
      url: 'http://app.local/api/__alias__/switch',
      headers: { origin: 'http://app.local', host: 'app.local', 'sec-fetch-site': 'same-origin' },
    })
    expect(await runGuards(req, makeEnv())).toBeNull()
  })

  it('requires a valid intent token on mutating ops', async () => {
    const missing = await runGuards(makeRequest(), makeEnv(), { requireIntent: true })
    expect(missing?.reason).toBe('bad-intent')

    const good = await runGuards(
      makeRequest({ headers: { [INTENT_HEADER]: await mintIntentToken(SECRET) } }),
      makeEnv(),
      { requireIntent: true },
    )
    expect(good).toBeNull()
  })

  it('rejects expired and tampered intent tokens', async () => {
    const expired = await signToken(SECRET, AUD_INTENT, {}, -10)
    expect(
      (await runGuards(makeRequest({ headers: { [INTENT_HEADER]: expired } }), makeEnv(), {
        requireIntent: true,
      }))?.reason,
    ).toBe('bad-intent')

    const token = await mintIntentToken(SECRET)
    const tampered = token.slice(0, -3) + 'AAA'
    expect(
      (await runGuards(makeRequest({ headers: { [INTENT_HEADER]: tampered } }), makeEnv(), {
        requireIntent: true,
      }))?.reason,
    ).toBe('bad-intent')

    const wrongSecret = await mintIntentToken('a-completely-different-secret-here')
    expect(
      (await runGuards(makeRequest({ headers: { [INTENT_HEADER]: wrongSecret } }), makeEnv(), {
        requireIntent: true,
      }))?.reason,
    ).toBe('bad-intent')
  })
})
