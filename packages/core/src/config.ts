import type { AliasConfig, Persona, ResolvedConfig } from './types.js'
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
  return persona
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
