import { defineConfig } from 'tsup'

export default defineConfig([
  {
    // Server surface: createAliasHandler + type re-exports. The client entry is
    // kept external so its "use client" banner survives as a real module edge.
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    dts: true,
    sourcemap: true,
    target: 'es2022',
    clean: true,
    external: ['./client.js', '@alias-is/core', 'next', 'react', 'react-dom'],
  },
  {
    // Client surface: AliasProvider / AliasSwitcher. The overlay stays behind a
    // dynamic import so a `NEXT_PUBLIC_ALIAS_ENABLED !== 'true'` build can
    // dead-code-eliminate the whole overlay chunk.
    entry: { client: 'src/client.ts' },
    format: ['esm'],
    dts: true,
    sourcemap: true,
    target: 'es2022',
    splitting: true,
    banner: { js: '"use client";' },
    external: ['@alias-is/core', 'next', 'react', 'react-dom'],
  },
])
