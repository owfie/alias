import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The prod-gate check builds into a separate dir so it never clobbers dev output.
  distDir: process.env.NEXT_DIST_DIR || '.next',
}

export default nextConfig
