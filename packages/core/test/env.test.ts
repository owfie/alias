import { describe, expect, it } from 'vitest'
import { resolveEnvName } from '../src/index.js'

describe('environment resolution', () => {
  it('VERCEL_ENV wins and production is not overridable', () => {
    expect(resolveEnvName({ VERCEL_ENV: 'production', ALIAS_ENV: 'staging' } as never)).toBe(
      'production',
    )
    expect(resolveEnvName({ VERCEL_ENV: 'preview', NODE_ENV: 'production' } as never)).toBe(
      'preview',
    )
  })

  it('ALIAS_ENV lets self-hosted staging declare itself, allowed values only', () => {
    expect(resolveEnvName({ NODE_ENV: 'production', ALIAS_ENV: 'staging' } as never)).toBe(
      'staging',
    )
    expect(resolveEnvName({ NODE_ENV: 'production', ALIAS_ENV: 'development' } as never)).toBe(
      'production',
    )
    expect(resolveEnvName({ NODE_ENV: 'production', ALIAS_ENV: 'production' } as never)).toBe(
      'production',
    )
    expect(resolveEnvName({ NODE_ENV: 'production', ALIAS_ENV: 'nonsense' } as never)).toBe(
      'production',
    )
  })

  it('falls back to NODE_ENV', () => {
    expect(resolveEnvName({ NODE_ENV: 'production' } as never)).toBe('production')
    expect(resolveEnvName({ NODE_ENV: 'development' } as never)).toBe('development')
    expect(resolveEnvName({} as never)).toBe('unknown')
    expect(resolveEnvName({ NODE_ENV: '' } as never)).toBe('unknown')
    expect(resolveEnvName({ NODE_ENV: 'test', ALIAS_ENV: 'production' } as never)).toBe('production')
    expect(resolveEnvName({ VERCEL_ENV: 'other', NODE_ENV: 'test' } as never)).toBe('unknown')
  })
})
