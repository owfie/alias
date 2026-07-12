// Boots the lab: .env.local bootstrap, overlay.scss watcher, next dev.
import { copyFileSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

const envLocal = join(root, '.env.local')
if (!existsSync(envLocal)) {
  copyFileSync(join(root, '.env.example'), envLocal)
  console.log('[lab] created .env.local from .env.example')
}

const cssWatcher = spawn(
  process.execPath,
  [join(root, '../../packages/next/scripts/build-css.mjs'), '--watch'],
  { stdio: 'inherit' },
)

const next = spawn('pnpm', ['exec', 'next', 'dev', '--port', '3220'], {
  cwd: root,
  stdio: 'inherit',
})

const stop = () => {
  cssWatcher.kill()
  next.kill()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
next.on('exit', (code) => {
  cssWatcher.kill()
  process.exit(code ?? 0)
})
