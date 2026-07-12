import type { NextConfig } from 'next'
import { fileURLToPath } from 'node:url'

// The lab compiles @alias-is/next FROM SOURCE so an overlay.scss save (via
// `build-css.mjs --watch` regenerating overlay.css.ts) hot-reloads without a
// tsup rebuild. extensionAlias lets webpack resolve the package's ESM-style
// `./x.js` specifiers to the .ts/.tsx sources.
const nextIndexSource = fileURLToPath(
  new URL('../../packages/next/src/index.ts', import.meta.url),
)

const nextConfig: NextConfig = {
  transpilePackages: ['@alias-is/next'],
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@alias-is/next$': nextIndexSource,
    }
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      '.js': ['.ts', '.tsx', '.js'],
    }
    return config
  },
}

export default nextConfig
