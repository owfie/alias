import type { AliasEnv, AliasEnvName } from './types.js'
import { ALLOWED_ENVS } from './types.js'

/**
 * Resolve the deployment environment.
 *
 * Precedence:
 *  1. `VERCEL_ENV` — authoritative on Vercel. `production` here can never be
 *     overridden (no prod override in v0).
 *  2. `ALIAS_ENV` — lets a self-hosted staging box (which typically runs with
 *     `NODE_ENV=production`) declare itself `staging` or `preview`. It cannot
 *     name `production`-forbidden values into existence: only the allowed set
 *     is honored, anything else is ignored.
 *  3. `NODE_ENV` — `production` → production; `development`/`test` → development. Missing or unknown values fail closed.
 */
export function resolveEnvName(env: NodeJS.ProcessEnv = process.env): AliasEnvName {
  const vercel = env.VERCEL_ENV
  if (vercel === 'production') return 'production'
  if (vercel === 'preview') return 'preview'
  if (vercel === 'development') return 'development'
  if (vercel) return 'unknown'

  const declared = env.ALIAS_ENV as AliasEnvName | undefined
  if (declared === 'production') return 'production'
  if (declared === 'staging' || declared === 'preview') return declared
  if (declared === 'development' && env.NODE_ENV !== 'production') return declared

  const node = env.NODE_ENV
  if (node === 'production') return 'production'
  if (node === 'development' || node === 'test') {
    return 'development'
  }
  return 'unknown'
}

export function resolveAliasEnv(env: NodeJS.ProcessEnv = process.env): AliasEnv {
  return {
    name: resolveEnvName(env),
    enabled: env.ALIAS_ENABLED === 'true',
    secret: env.ALIAS_SECRET,
  }
}

export function isEnvAllowed(name: AliasEnvName): boolean {
  return ALLOWED_ENVS.has(name)
}
