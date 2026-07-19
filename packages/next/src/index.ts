export { createAliasHandler, type AliasHandler } from './handler.js'
export {
  defineAliasConfig,
  definePersona,
  type AliasConfig,
  type Persona,
  type PersonaState,
  type AuditRecord,
  type AuthAdapter,
} from '@alias-is/core'
// Client components re-exported through a real module edge so the built
// client chunk keeps its "use client" directive.
export { AliasProvider, AliasSwitcher, type AliasClientOptions, type AliasCorner } from './client.js'
