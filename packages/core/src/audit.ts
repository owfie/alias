import type { AuditRecord } from './types.js'

/** Default audit sink: one structured line per mint/exit on stdout. */
export function defaultAudit(record: AuditRecord): void {
  console.log(`[alias:audit] ${JSON.stringify(record)}`)
}
