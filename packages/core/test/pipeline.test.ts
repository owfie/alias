import { describe, expect, it } from 'vitest'
import {
  ACTIVE_COOKIE,
  ACTIVE_STATE_COOKIE,
  performExit,
  performSwitch,
  RETURN_COOKIE,
  sealReturnCookie,
} from '../src/index.js'
import { makeConfig, makeEnv, makeFakeAdapter, makeRequest, SECRET } from './helpers.js'

describe('performSwitch', () => {
  it('captures self on the FIRST switch only, then mints and audits', async () => {
    const { adapter, log } = makeFakeAdapter()
    const seedLog: string[] = []
    const config = makeConfig(adapter, seedLog)
    const req = makeRequest({ cookies: { 'fake-session': 'self' } })

    const outcome = await performSwitch(
      { req, config, env: makeEnv() },
      { personaId: 'p-one', route: '/settings/billing' },
    )

    const names = outcome.setCookies.map((c) => c.name)
    expect(names).toContain(RETURN_COOKIE)
    expect(names).toContain('fake-session')
    expect(names).toContain(ACTIVE_COOKIE)
    expect(outcome.setCookies.find((c) => c.name === 'fake-session')?.value).toBe('p-one')
    expect(outcome.audit).toMatchObject({
      action: 'switch',
      personaId: 'p-one',
      scenario: 'scenario-one',
      route: '/settings/billing',
      actor: 'dev@example.test',
    })

    // Pipeline order is load-bearing: identity resolved BEFORE seed, seed
    // BEFORE mint, and the seed received the resolved identity.
    expect(log.calls.indexOf('ensureIdentity:p-one')).toBeLessThan(
      log.calls.indexOf('mintSession:p-one'),
    )
    expect(seedLog).toEqual(['seed:scenario-one:user-p-one:org-1'])
  })

  it('does not re-capture self when already swapped', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    const env = makeEnv()

    const first = await performSwitch(
      { req: makeRequest({ cookies: { 'fake-session': 'self' } }), config, env },
      { personaId: 'p-one' },
    )
    const returnCookie = first.setCookies.find((c) => c.name === RETURN_COOKIE)!

    const second = await performSwitch(
      {
        req: makeRequest({
          cookies: { 'fake-session': 'p-one', [RETURN_COOKIE]: returnCookie.value },
        }),
        config,
        env,
      },
      { personaId: 'p-two' },
    )
    // Return cookie untouched: always exit to SELF, never the previous persona.
    expect(second.setCookies.map((c) => c.name)).not.toContain(RETURN_COOKIE)
    // Actor persists from the original capture.
    expect(second.audit.actor).toBe('dev@example.test')
  })

  it('captures a logged-out self as an empty session', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    const outcome = await performSwitch(
      { req: makeRequest(), config, env: makeEnv() },
      { personaId: 'p-one' },
    )
    expect(outcome.setCookies.map((c) => c.name)).toContain(RETURN_COOKIE)
  })

  it('skips the seed hook for personas without a scenario', async () => {
    const { adapter } = makeFakeAdapter()
    const seedLog: string[] = []
    const config = makeConfig(adapter, seedLog)
    await performSwitch({ req: makeRequest(), config, env: makeEnv() }, { personaId: 'p-two' })
    expect(seedLog).toEqual([])
  })

  it('404s on unknown personas', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    await expect(
      performSwitch({ req: makeRequest(), config, env: makeEnv() }, { personaId: 'nope' }),
    ).rejects.toMatchObject({ status: 404, reason: 'unknown-persona' })
  })

  it('seeds a named state and records it in the active-state cookie', async () => {
    const { adapter } = makeFakeAdapter()
    const seedLog: string[] = []
    const config = makeConfig(adapter, seedLog)
    const outcome = await performSwitch(
      { req: makeRequest(), config, env: makeEnv() },
      { personaId: 'p-multi', stateId: 'state-b' },
    )
    expect(seedLog).toEqual(['seed:scenario-b:user-p-multi:org-1'])
    expect(outcome.audit.scenario).toBe('scenario-b')
    expect(outcome.setCookies.find((c) => c.name === ACTIVE_STATE_COOKIE)?.value).toBe('state-b')
  })

  it('defaults to the FIRST state when the persona has states but no scenario', async () => {
    const { adapter } = makeFakeAdapter()
    const seedLog: string[] = []
    const config = makeConfig(adapter, seedLog)
    const outcome = await performSwitch(
      { req: makeRequest(), config, env: makeEnv() },
      { personaId: 'p-multi' },
    )
    expect(seedLog).toEqual(['seed:scenario-a:user-p-multi:org-1'])
    expect(outcome.setCookies.find((c) => c.name === ACTIVE_STATE_COOKIE)?.value).toBe('state-a')
  })

  it('expires the active-state cookie when switching to a stateless persona', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    const outcome = await performSwitch(
      { req: makeRequest(), config, env: makeEnv() },
      { personaId: 'p-one' },
    )
    expect(outcome.setCookies.find((c) => c.name === ACTIVE_STATE_COOKIE)?.options.maxAge).toBe(0)
  })

  it('404s on a state the persona does not have', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    await expect(
      performSwitch(
        { req: makeRequest(), config, env: makeEnv() },
        { personaId: 'p-multi', stateId: 'nope' },
      ),
    ).rejects.toMatchObject({ status: 404, reason: 'unknown-state' })
  })
})

describe('performExit', () => {
  it('restores the captured self session exactly and clears alias cookies', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    const sealed = await sealReturnCookie(
      SECRET,
      {
        cookies: [{ name: 'fake-session', value: 'self', options: { path: '/' } }],
        actor: 'dev@example.test',
        ts: new Date().toISOString(),
      },
      { secure: false },
    )
    const req = makeRequest({
      cookies: {
        'fake-session': 'p-one',
        [ACTIVE_COOKIE]: 'p-one',
        [RETURN_COOKIE]: sealed[0]!.value,
      },
    })

    const outcome = await performExit({ req, config, env: makeEnv() })
    const session = outcome.setCookies.find((c) => c.name === 'fake-session')
    expect(session?.value).toBe('self')

    const active = outcome.setCookies.find((c) => c.name === ACTIVE_COOKIE)
    expect(active?.options.maxAge).toBe(0)
    const activeState = outcome.setCookies.find((c) => c.name === ACTIVE_STATE_COOKIE)
    expect(activeState?.options.maxAge).toBe(0)
    const ret = outcome.setCookies.find((c) => c.name === RETURN_COOKIE)
    expect(ret?.options.maxAge).toBe(0)
    expect(outcome.audit).toMatchObject({ action: 'exit', personaId: 'p-one' })
  })

  it('fails closed to a cleared session when the return cookie is tampered', async () => {
    const { adapter } = makeFakeAdapter()
    const config = makeConfig(adapter)
    const req = makeRequest({
      cookies: { 'fake-session': 'p-one', [RETURN_COOKIE]: 'tampered-nonsense' },
    })
    const outcome = await performExit({ req, config, env: makeEnv() })
    const session = outcome.setCookies.find((c) => c.name === 'fake-session')
    // Never fail into a persona (or stale self) — fail to logged-out.
    expect(session?.value).toBe('')
    expect(session?.options.maxAge).toBe(0)
  })
})
