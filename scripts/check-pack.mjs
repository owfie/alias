// Check the published ESM entry points without an npm account or network access.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  accessSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const consumer = mkdtempSync(join(tmpdir(), 'alias-consumer-'))
const modules = join(consumer, 'node_modules')
const read = path => readFileSync(path, 'utf8')
const core = JSON.parse(read('packages/core/package.json'))

try {
  for (const name of ['core', 'next', 'adapter-mock', 'adapter-supabase']) {
    const source = join('packages', name)
    const archive = join(consumer, name + '.tgz')
    execFileSync('pnpm', ['pack', '--out', archive], { cwd: source })
    const files = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n')
    for (const file of files) {
      assert.match(file, /^package\/(README\.md|package\.json|dist\/(LICENSE|[\w.-]+\.(js|js\.map|d\.ts)))$/)
    }
    const target = join(modules, '@alias-is', name)
    mkdirSync(target, { recursive: true })
    execFileSync('tar', ['-xzf', archive, '-C', target, '--strip-components=1'])

    const pkg = JSON.parse(read(join(target, 'package.json')))
    assert.equal(pkg.name, '@alias-is/' + name)
    assert.equal(pkg.version, core.version)
    assert.equal(pkg.publishConfig.access, 'public')
    if (name !== 'core') assert.equal(pkg.dependencies[core.name], core.version)
    accessSync(join(target, 'README.md'))
    assert.equal(read(join(target, 'dist/LICENSE')), read('LICENSE'))
    for (const entry of Object.values(pkg.exports)) {
      accessSync(join(target, entry.types))
      accessSync(join(target, entry.import))
    }

    // Reuse the lockfile install for external packages only. All @alias-is
    // dependencies must resolve to the tarballs above, never workspace links.
    for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies })) {
      if (dep.startsWith('@alias-is/')) continue
      const link = join(target, 'node_modules', dep)
      mkdirSync(dirname(link), { recursive: true })
      symlinkSync(realpathSync(join(source, 'node_modules', dep)), link, 'junction')
    }
    console.log('Packed', pkg.name, pkg.version)
  }

  execFileSync(process.execPath, ['--input-type=module', '--eval', `
    import assert from 'node:assert/strict'
    import { createAliasHandler } from '@alias-is/core'
    import { createAliasHandler as nextHandler, AliasSwitcher } from '@alias-is/next'
    import { AliasSwitcher as clientSwitcher } from '@alias-is/next/client'
    import { mockAdapter } from '@alias-is/adapter-mock'
    import { supabaseAdapter } from '@alias-is/adapter-supabase'

    assert.equal(nextHandler, createAliasHandler)
    assert.equal(clientSwitcher, AliasSwitcher)
    assert.equal(typeof supabaseAdapter().mintSession, 'function')
    const { GET } = createAliasHandler({ adapter: mockAdapter(), personas: [] })
    delete process.env.ALIAS_ENABLED
    assert.equal((await GET(new Request('http://localhost/api/__alias__/state'))).status, 404)
  `], { cwd: consumer, stdio: 'inherit' })
  console.log('Consumer imports passed')
} finally {
  rmSync(consumer, { recursive: true, force: true })
}
