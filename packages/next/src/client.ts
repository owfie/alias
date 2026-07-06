'use client'
import { createElement, lazy, Suspense, type ReactNode } from 'react'
import { AliasOptionsContext, type AliasClientOptions } from './context.js'

export type { AliasClientOptions, AliasCorner } from './context.js'

/**
 * The entire overlay tree hides behind this constant so that builds without
 * `NEXT_PUBLIC_ALIAS_ENABLED=true` dead-code-eliminate it: Next inlines the
 * env var, the `false` branch is dropped, and the dynamic chunk is never
 * created. Verified by the bundle test in /e2e.
 */
const OverlayLazy =
  process.env.NEXT_PUBLIC_ALIAS_ENABLED === 'true'
    ? lazy(() => import('./overlay/Overlay.js'))
    : null

export interface AliasProviderProps extends AliasClientOptions {
  children?: ReactNode
}

export function AliasProvider({ children, ...options }: AliasProviderProps) {
  if (process.env.NEXT_PUBLIC_ALIAS_ENABLED !== 'true') return children
  return createElement(AliasOptionsContext.Provider, { value: options }, children)
}

/** Renders null unless alias is enabled (and is fully tree-shaken from prod builds). */
export function AliasSwitcher() {
  if (!OverlayLazy) return null
  return createElement(Suspense, { fallback: null }, createElement(OverlayLazy))
}
