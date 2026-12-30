// Canonical reset: `supabase db reset` (migrations + seed.sql), plus a
// workaround for a CLI 1.x papercut — the reset restarts the auth container
// and Kong keeps a stale DNS entry for it, so every /auth/v1/* call 502s
// until Kong restarts. (Logged in FRICTION.md.)
import { execSync, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

execSync('supabase db reset', { cwd: root, stdio: 'inherit' })

const kong = spawnSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' })
  .stdout.split('\n')
  .find((name) => name === 'supabase_kong_playground')
if (kong) {
  console.log(`[playground] restarting ${kong} (stale upstream DNS after reset)…`)
  execSync(`docker restart ${kong}`, { stdio: 'ignore' })
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:55321'
let healthy = false
for (let i = 0; i < 30 && !healthy; i++) {
  await new Promise((r) => setTimeout(r, 1000))
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      // The health route only needs *a* key; anon local demo key suffices.
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '' },
      signal: AbortSignal.timeout(2000),
    })
    healthy = res.ok
  } catch {
    /* retry */
  }
}
if (!healthy) {
  console.error('[playground] auth did not become healthy after reset')
  process.exit(1)
}
console.log('[playground] stack reset and healthy')
