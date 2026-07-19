'use client'
import { createElement, Fragment, lazy, Suspense, useEffect, type ReactNode } from 'react'
import {
  AliasOptionsContext,
  overlaySignal,
  useAliasOptions,
  type AliasClientOptions,
} from './context.js'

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

/**
 * Always-mounted (tiny, in the main bundle) hotkey listener: keystrokes that
 * land before the lazy overlay chunk is ready are recorded in overlaySignal
 * and replayed by the overlay on mount, instead of being silently lost.
 */
function HotkeyBridge() {
  const { hotkeyCode } = useAliasOptions()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !overlaySignal.ready &&
        e.code === hotkeyCode &&
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey
      ) {
        e.preventDefault()
        overlaySignal.pendingOpen = true
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hotkeyCode])
  return null
}

/** Renders null unless alias is enabled (and is fully tree-shaken from prod builds). */
export function AliasSwitcher() {
  if (!OverlayLazy) return null
  // The bridge lives OUTSIDE the Suspense boundary: while the lazy chunk is
  // still loading the boundary shows its fallback, and a sibling inside it
  // would never commit — exactly the window the bridge exists to cover.
  return createElement(
    Fragment,
    null,
    createElement(HotkeyBridge),
    createElement(Suspense, { fallback: null }, createElement(OverlayLazy)),
  )
}
