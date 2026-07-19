// Production gate + bundle checks (§10.6):
//  1. Build with a PRODUCTION env (overlay client gate off) into .next-prod-gate.
//  2. Grep every client asset: the service-role key and the overlay must be absent.
//  3. Boot `next start` with VERCEL_ENV=production and ALIAS_ENABLED=true —
//     the handler must still 404 (inert even if deployed, no prod override).
import { execSync, spawn } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = '.next-prod-gate'
const PORT = 3105

// Values that must never appear in client output.
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  readFileSync(join(root, '.env.example'), 'utf8').match(/^SUPABASE_SERVICE_ROLE_KEY=(.+)$/m)?.[1]
const FORBIDDEN = [
  ['service-role key', SERVICE_KEY],
  ['service-role marker', 'service_role'],
  ['overlay marker', 'data-alias-overlay'],
  ['overlay marker', 'Copy preview link'],
]

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const env = {
  ...process.env,
  NEXT_DIST_DIR: distDir,
  // Prove the stronger claim: even with the master switch on, production is inert.
  ALIAS_ENABLED: 'true',
  NEXT_PUBLIC_ALIAS_ENABLED: 'false',
  VERCEL_ENV: 'production',
}

console.log('[prod-gate] building with production env…')
execSync('pnpm exec next build', { cwd: root, env, stdio: 'inherit' })

console.log('[prod-gate] grepping client assets…')
const clientAssets = walk(join(root, distDir, 'static')).filter(
  (f) => f.endsWith('.js') || f.endsWith('.css'),
)
if (clientAssets.length === 0) throw new Error('no client assets found — wrong dist dir?')
let failed = false
for (const file of clientAssets) {
  const content = readFileSync(file, 'utf8')
  for (const [label, needle] of FORBIDDEN) {
    if (needle && content.includes(needle)) {
      console.error(`[prod-gate] FAIL: ${label} found in ${file}`)
      failed = true
    }
  }
}
if (failed) process.exit(1)
console.log(`[prod-gate] ${clientAssets.length} client assets clean`)

console.log('[prod-gate] booting next start (production)…')
const server = spawn('pnpm', ['exec', 'next', 'start', '--port', String(PORT)], {
  cwd: root,
  env,
  stdio: 'pipe',
})
try {
  let up = false
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500))
    try {
      await fetch(`http://127.0.0.1:${PORT}/login`)
      up = true
    } catch {
      /* not up yet */
    }
  }
  if (!up) throw new Error('next start did not come up')

  for (const op of ['state', 'enter?token=x', 'nonsense']) {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/__alias__/${op}`)
    if (res.status !== 404) {
      throw new Error(`[prod-gate] FAIL: /api/__alias__/${op} returned ${res.status}, want 404`)
    }
  }
  const post = await fetch(`http://127.0.0.1:${PORT}/api/__alias__/switch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ personaId: 'enterprise-admin' }),
  })
  if (post.status !== 404) {
    throw new Error(`[prod-gate] FAIL: POST switch returned ${post.status}, want 404`)
  }
  console.log('[prod-gate] handler is inert in production (404s) — PASS')
} finally {
  server.kill('SIGTERM')
}
