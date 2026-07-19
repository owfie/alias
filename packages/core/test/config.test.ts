import { describe, expect, it } from 'vitest'
import { definePersona, resolvePersonaState } from '../src/index.js'
import type { Persona } from '../src/index.js'

function p(overrides: Partial<Persona>): Persona {
  return {
    id: 'p',
    label: 'Persona',
    identity: { email: 'p@personas.local' },
    ...overrides,
  }
}

describe('definePersona states validation', () => {
  it('accepts a well-formed states axis', () => {
    const persona = p({
      states: [
        { id: 'day-13', label: 'Day 13 · no card', scenario: 'trial-13' },
        { id: 'expired', label: 'Expired card', scenario: 'dunning' },
      ],
    })
    expect(definePersona(persona)).toBe(persona)
  })

  it('rejects non-slug state ids', () => {
    expect(() => p({ states: [{ id: 'not a slug', label: 'X', scenario: 's' }] })).toBeTruthy()
    expect(() =>
      definePersona(p({ states: [{ id: 'not a slug', label: 'X', scenario: 's' }] })),
    ).toThrow(/state id must be a url-safe slug/)
  })

  it('rejects states without a label or scenario', () => {
    expect(() =>
      definePersona(p({ states: [{ id: 's1', label: '', scenario: 's' }] })),
    ).toThrow(/needs a label/)
    expect(() =>
      definePersona(p({ states: [{ id: 's1', label: 'X', scenario: '' }] })),
    ).toThrow(/needs a scenario/)
  })

  it('rejects duplicate state ids', () => {
    expect(() =>
      definePersona(
        p({
          states: [
            { id: 's1', label: 'A', scenario: 'a' },
            { id: 's1', label: 'B', scenario: 'b' },
          ],
        }),
      ),
    ).toThrow(/duplicate state id/)
  })
})

describe('resolvePersonaState', () => {
  const persona = p({
    scenario: 'base',
    states: [
      { id: 's1', label: 'A', scenario: 'a' },
      { id: 's2', label: 'B', scenario: 'b' },
    ],
  })

  it('resolves an explicit state to its scenario', () => {
    expect(resolvePersonaState(persona, 's2')).toEqual({
      state: persona.states![1],
      scenario: 'b',
    })
  })

  it('defaults to the scenario shorthand when present', () => {
    expect(resolvePersonaState(persona)).toEqual({ state: null, scenario: 'base' })
  })

  it('defaults to the first state when there is no scenario shorthand', () => {
    const noBase = p({ states: persona.states })
    expect(resolvePersonaState(noBase)).toEqual({ state: persona.states![0], scenario: 'a' })
  })

  it('resolves to nothing for a persona with neither', () => {
    expect(resolvePersonaState(p({}))).toEqual({ state: null, scenario: null })
  })

  it('throws unknown-state for a stateId the persona does not have', () => {
    expect(() => resolvePersonaState(persona, 'nope')).toThrow(/Unknown state/)
    expect(() => resolvePersonaState(p({}), 's1')).toThrow(/Unknown state/)
  })
})
