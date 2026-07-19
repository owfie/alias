import type { AliasConfig, Persona, PersonaState, ResolvedConfig } from './types.js'
import { AliasError } from './types.js'
import { defaultAudit } from './audit.js'

export const DEFAULT_BASE_PATH = '/api/__alias__'
export const DEFAULT_CALLSHEET_TTL_SECONDS = 15 * 60

/** Identity helper that validates and types a persona definition. */
export function definePersona(persona: Persona): Persona {
  if (!persona.id || !/^[a-z0-9][a-z0-9-_]*$/i.test(persona.id)) {
    throw new Error(`[alias] persona id must be a url-safe slug, got '${persona.id}'`)
  }
  if (!persona.label) throw new Error(`[alias] persona '${persona.id}' needs a label`)
  if (!persona.identity?.email) {
    throw new Error(`[alias] persona '${persona.id}' needs identity.email`)
  }
  if (persona.states) {
    const seen = new Set<string>()
    for (const state of persona.states) {
      if (!state.id || !/^[a-z0-9][a-z0-9-_]*$/i.test(state.id)) {
        throw new Error(
          `[alias] persona '${persona.id}': state id must be a url-safe slug, got '${state.id}'`,
        )
      }
      if (!state.label) {
        throw new Error(`[alias] persona '${persona.id}': state '${state.id}' needs a label`)
      }
      if (!state.scenario) {
        throw new Error(`[alias] persona '${persona.id}': state '${state.id}' needs a scenario`)
      }
      if (seen.has(state.id)) {
        throw new Error(`[alias] persona '${persona.id}': duplicate state id '${state.id}'`)
      }
      seen.add(state.id)
    }
  }
  return persona
}

/**
 * Resolve which state (and therefore scenario) a switch targets. No stateId →
 * the persona's default: its `scenario` shorthand, else its first state.
 */
export function resolvePersonaState(
  persona: Persona,
  stateId?: string | null,
): { state: PersonaState | null; scenario: string | null } {
  if (stateId) {
    const state = persona.states?.find((s) => s.id === stateId)
    if (!state) {
      throw new AliasError(
        404,
        `Unknown state '${stateId}' for persona '${persona.id}'`,
        'unknown-state',
      )
    }
    return { state, scenario: state.scenario }
  }
  if (persona.scenario) return { state: null, scenario: persona.scenario }
  const first = persona.states?.[0]
  return first ? { state: first, scenario: first.scenario } : { state: null, scenario: null }
}

export function defineAliasConfig(config: AliasConfig): AliasConfig {
  const seen = new Set<string>()
  for (const persona of config.personas) {
    definePersona(persona)
    if (seen.has(persona.id)) throw new Error(`[alias] duplicate persona id '${persona.id}'`)
    seen.add(persona.id)
  }
  if (config.basePath !== undefined && !config.basePath.startsWith('/')) {
    throw new Error(`[alias] basePath must start with '/'`)
  }
  return config
}

export function resolveConfig(config: AliasConfig): ResolvedConfig {
  defineAliasConfig(config)
  return {
    adapter: config.adapter,
    personas: config.personas,
    seed: config.seed,
    onAudit: config.onAudit ?? defaultAudit,
    basePath: config.basePath ?? DEFAULT_BASE_PATH,
    callSheetTtlSeconds: config.callSheetTtlSeconds ?? DEFAULT_CALLSHEET_TTL_SECONDS,
  }
}
