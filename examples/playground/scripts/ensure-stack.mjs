// Ensures the Supabase local stack is running (starts it if not) and that
// .env.local exists (bootstrapped from .env.example). `pnpm dev` runs this
// before `next dev` so a fresh clone boots with zero manual steps.
import { execSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

if (!existsSync(join(root, '.env.local'))) {
  copyFileSync(join(root, '.env.example'), join(root, '.env.local'))
  console.log('[playground] created .env.local from .env.example')
}

const status = spawnSync('supabase', ['status'], { cwd: root, encoding: 'utf8' })
if (status.status === 0 && status.stdout.includes('API URL')) {
  console.log('[playground] supabase local stack is up')
} else {
  console.log('[playground] starting supabase local stack…')
  execSync('supabase start', { cwd: root, stdio: 'inherit' })
}
