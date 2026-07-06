import { execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Canonical reset: every e2e run starts from the identical seeded world. */
export default function globalSetup() {
  const playground = join(dirname(fileURLToPath(import.meta.url)), '../examples/playground')
  console.log('[e2e] resetting local stack…')
  execSync('node scripts/db-reset.mjs', { cwd: playground, stdio: 'inherit' })
}
