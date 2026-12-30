import { describe, expect, it } from 'vitest'
import { isSafeRoute, mintCallSheetToken, verifyCallSheetToken } from '../src/index.js'
import { SECRET } from './helpers.js'

describe('call-sheet tokens', () => {
  it('round-trips route + persona + scenario', async () => {
    const token = await mintCallSheetToken(
      SECRET,
      { route: '/settings/billing?tab=cards', personaId: 'trial-day-13', scenarioId: 'trial-13' },
      900,
    )
    const claims = await verifyCallSheetToken(SECRET, token)
    expect(claims).toEqual({
      route: '/settings/billing?tab=cards',
      personaId: 'trial-day-13',
      scenarioId: 'trial-13',
    })
  })

  it('rejects expired tokens', async () => {
    const token = await mintCallSheetToken(SECRET, { route: '/x', personaId: 'p' }, -5)
    expect(await verifyCallSheetToken(SECRET, token)).toBeNull()
  })

  it('rejects malformed and tampered tokens', async () => {
    expect(await verifyCallSheetToken(SECRET, 'garbage')).toBeNull()
    const token = await mintCallSheetToken(SECRET, { route: '/x', personaId: 'p' }, 900)
    expect(await verifyCallSheetToken(SECRET, token.slice(0, -4) + 'AAAA')).toBeNull()
  })

  it('rejects tokens signed with a different secret', async () => {
    const token = await mintCallSheetToken('other-secret-of-decent-length', {
      route: '/x',
      personaId: 'p',
    }, 900)
    expect(await verifyCallSheetToken(SECRET, token)).toBeNull()
  })

  it('refuses non-same-app routes (open-redirect guard)', async () => {
    expect(isSafeRoute('/fine/path')).toBe(true)
    expect(isSafeRoute('//evil.example/path')).toBe(false)
    expect(isSafeRoute('https://evil.example')).toBe(false)
    expect(isSafeRoute('/\\evil')).toBe(false)
    expect(isSafeRoute('relative')).toBe(false)
    expect(isSafeRoute('/\t/example.com')).toBe(false)
    expect(() =>
      mintCallSheetToken(SECRET, { route: 'https://evil.example', personaId: 'p' }, 900),
    ).toThrow(/same-app path/)
  })
})
