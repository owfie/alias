import { describe, expect, it } from 'vitest'
import { AliasError, type Persona } from '@alias-is/core'
import { mockAdapter } from '../src/index.js'

const persona: Persona = {
  id: 'p-one',
  label: 'Persona One',
  identity: { email: 'p-one@personas.local', org: 'acme', orgRole: 'owner' },
  scenario: 'scenario-one',
}

const ctx = {} as never // mock adapter never reads ctx

function request(cookie?: string): Request {
  return new Request('http://app.local/api/__alias__/switch', {
    method: 'POST',
    headers: cookie ? { cookie } : {},
  })
}

describe('mockAdapter', () => {
  it('resolves a deterministic identity from the persona spec', async () => {
    const adapter = mockAdapter()
    const identity = await adapter.ensureIdentity(persona, ctx)
    expect(identity).toEqual({
      userId: 'mock-user-p-one',
      orgId: 'mock-org-acme',
      email: 'p-one@personas.local',
    })
    expect(adapter.log.calls).toContain('ensureIdentity:p-one')
  })

  it('omits orgId when the persona has no org', async () => {
    const adapter = mockAdapter()
    const identity = await adapter.ensureIdentity(
      { ...persona, identity: { email: 'solo@personas.local' } },
      ctx,
    )
    expect(identity.orgId).toBeUndefined()
  })

  it('mints a session cookie that captureSession round-trips', async () => {
    const adapter = mockAdapter()
    const identity = await adapter.ensureIdentity(persona, ctx)
    const session = await adapter.mintSession(identity, persona, ctx)
    expect(session.cookies).toHaveLength(1)
    const [cookie] = session.cookies
    expect(cookie!.name).toBe('alias-mock-session')
    expect(cookie!.value).toBe('p-one')

    const captured = adapter.captureSession(request('alias-mock-session=p-one'))
    expect(captured?.cookies[0]?.value).toBe('p-one')
  })

  it('captureSession returns null without a session cookie', () => {
    const adapter = mockAdapter()
    expect(adapter.captureSession(request())).toBeNull()
    expect(adapter.captureSession(request('other=1'))).toBeNull()
  })

  it('clearSession expires the cookie', () => {
    const adapter = mockAdapter()
    const cleared = adapter.clearSession()
    expect(cleared.cookies[0]).toMatchObject({
      name: 'alias-mock-session',
      value: '',
      options: { maxAge: 0 },
    })
  })

  it('identifyActor reports the dev only when no persona session is active', () => {
    const adapter = mockAdapter({ actorEmail: 'me@lab.local' })
    expect(adapter.identifyActor!(request())).toBe('me@lab.local')
    expect(adapter.identifyActor!(request('alias-mock-session=p-one'))).toBeNull()
  })

  it('failWith surfaces as an AliasError from mintSession', async () => {
    const adapter = mockAdapter({ failWith: 'provider exploded' })
    const identity = await adapter.ensureIdentity(persona, ctx)
    await expect(adapter.mintSession(identity, persona, ctx)).rejects.toThrowError(AliasError)
    await expect(adapter.mintSession(identity, persona, ctx)).rejects.toThrow('provider exploded')
  })

  it('latencyMs delays mintSession', async () => {
    const adapter = mockAdapter({ latencyMs: 40 })
    const identity = await adapter.ensureIdentity(persona, ctx)
    const start = Date.now()
    await adapter.mintSession(identity, persona, ctx)
    expect(Date.now() - start).toBeGreaterThanOrEqual(35) // ~latencyMs, minus timer slop
  })

  it('honours a custom cookie name', async () => {
    const adapter = mockAdapter({ cookieName: 'lab-session' })
    const session = await adapter.mintSession(
      { userId: 'u', email: 'e@personas.local' },
      persona,
      ctx,
    )
    expect(session.cookies[0]?.name).toBe('lab-session')
    expect(adapter.captureSession(request('lab-session=p-one'))).not.toBeNull()
  })
})
