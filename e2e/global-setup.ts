import { execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Canonical reset: every e2e run starts from the identical seeded world. */
export default function globalSetup() {
  const playground = join(dirname(fileURLToPath(import.meta.url)), '../examples/playground')
  console.log('[e2e] resetting local stack…')
  execSync('node scripts/db-reset.mjs', { cwd: playground, stdio: 'inherit' })
  return verifySeed()
}

/** Sanity-check the seeded world via PostgREST so a bad seed fails loudly here. */
async function verifySeed() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:55321'
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
  const headers = { apikey: serviceKey, authorization: `Bearer ${serviceKey}` }
  for (const table of ['orgs', 'members', 'projects', 'issues', 'billing_state']) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*`, { headers })
    const body = await res.text()
    console.log(`[e2e] seed check ${table}: ${res.status} ${body.slice(0, 300)}`)
    if (!res.ok) throw new Error(`[e2e] seed check failed for ${table}`)
  }
}
