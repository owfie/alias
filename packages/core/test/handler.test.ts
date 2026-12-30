import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAliasHandler, INTENT_HEADER, RETURN_COOKIE } from '../src/index.js'
import { makeConfig, makeFakeAdapter, SECRET } from './helpers.js'

const origin = 'http://app.local'
const base = '/dev/personas'

function setup() {
  const { adapter, log } = makeFakeAdapter()
  const seeds: string[] = []
  const { GET, POST } = createAliasHandler({ ...makeConfig(adapter, seeds), basePath: base + '/' })
  const get = (path: string) => GET(new Request(origin + path))
  const post = (op: string, token: string, body: object, cookie = '') =>
    POST(new Request(origin + base + '/' + op, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', [INTENT_HEADER]: token, cookie },
      body: JSON.stringify(body),
    }))
  return { get, post, seeds, log }
}

beforeEach(() => {
  vi.stubEnv('ALIAS_ENABLED', 'true')
  vi.stubEnv('ALIAS_SECRET', SECRET)
  vi.stubEnv('VERCEL_ENV', 'development')
})

afterEach(() => vi.unstubAllEnvs())

describe('Fetch handler', () => {
  it('serves operations only at the exact configured mount', async () => {
    const { get } = setup()
    expect((await get(base + '/state')).status).toBe(200)
    for (const path of ['/state', '/api/__alias__/state', base + 'state', base + '/nested/state']) {
      expect((await get(path)).status).toBe(404)
    }
  })

  it('reads environment gates at request time and checks intent before touching the adapter', async () => {
    const { get, post, log } = setup()
    const body = { personaId: 'p-one' }
    expect((await post('switch', '', body)).status).toBe(403)
    vi.stubEnv('VERCEL_ENV', 'production')
    expect((await get(base + '/state')).status).toBe(404)
    expect((await post('switch', '', body)).status).toBe(404)
    expect(log.calls).toEqual([])
  })

  it('switches and restores the original provider cookie over HTTP', async () => {
    const { get, post, seeds } = setup()
    const state = await get(base + '/state')
    expect(state.headers.get('cache-control')).toBe('no-store')
    const { intentToken } = await state.json() as { intentToken: string }
    const response = await post('switch', intentToken, {
      personaId: 'p-multi', stateId: 'state-b',
    }, 'fake-session=self')
    expect(response.status).toBe(200)
    expect(seeds).toEqual(['seed:scenario-b:user-p-multi:org-1'])
    const cookies = response.headers.getSetCookie().map(c => c.split(';')[0])
    expect(cookies).toContain('fake-session=p-multi')
    expect(cookies).toContainEqual(expect.stringMatching(new RegExp('^' + RETURN_COOKIE + '=')))

    const exit = await post('exit', intentToken, {}, cookies.join('; '))
    expect(exit.status).toBe(200)
    expect(exit.headers.getSetCookie()).toContainEqual(expect.stringMatching(/^fake-session=self;/))
  })

  it('creates working preview links under the same custom mount', async () => {
    const { get, post, seeds } = setup()
    const state = await get(base + '/state')
    const { intentToken } = await state.json() as { intentToken: string }
    const link = await post('callsheet', intentToken, {
      personaId: 'p-one', route: '/billing?tab=plan',
    })
    const { url } = await link.json() as { url: string }
    expect(url.startsWith(origin + base + '/enter?token=')).toBe(true)
    const entered = await get(url.slice(origin.length))
    expect(entered.status).toBe(303)
    expect(entered.headers.get('location')).toBe('/billing?tab=plan')
    expect(seeds).toEqual(['seed:scenario-one:user-p-one:org-1'])
  })
})
