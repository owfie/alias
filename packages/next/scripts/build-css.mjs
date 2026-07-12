// Compiles src/overlay/overlay.scss to a plain CSS string module at build time.
// The overlay injects this string into its Shadow Root — CSS modules cannot
// pierce a shadow boundary, and this keeps sass out of the runtime dep tree.
import { compile } from 'sass'
import { watch, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const src = join(here, '../src/overlay/overlay.scss')
const out = join(here, '../src/overlay/overlay.css.ts')

function build() {
  const result = compile(src, { style: 'compressed' })
  const banner = '// GENERATED from overlay.scss by scripts/build-css.mjs — do not edit.\n'
  writeFileSync(out, `${banner}export const overlayCss: string = ${JSON.stringify(result.css)}\n`)
  console.log(`[alias] overlay.scss → overlay.css.ts (${result.css.length} bytes)`)
}

build()

if (process.argv.includes('--watch')) {
  console.log('[alias] watching overlay.scss …')
  let timer
  watch(src, () => {
    // editors fire multiple events per save; debounce and never crash the watcher
    clearTimeout(timer)
    timer = setTimeout(() => {
      try {
        build()
      } catch (err) {
        console.error(`[alias] scss error: ${err.message}`)
      }
    }, 50)
  })
}
