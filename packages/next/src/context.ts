'use client'
import { createContext, useContext } from 'react'

export type AliasCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'

export interface AliasClientOptions {
  /** Where the launcher chip docks. Default 'bottom-right'. */
  corner?: AliasCorner
  /**
   * Panel hotkey as an event.code (default 'KeyA', pressed with ⌘/Ctrl+Shift —
   * deliberately not ⌘K, hosts use it).
   */
  hotkeyCode?: string
  /** Handler mount point; must match alias.config basePath. Default '/api/__alias__'. */
  basePath?: string
  /**
   * Opt-in soft refresh (§6.5). Called after a switch/exit instead of the
   * default full `window.location.reload()`. You own resetting every client
   * cache (React Query, SWR, …) — half-swapped UI is the failure mode this
   * default exists to prevent.
   */
  onPersonaChange?: () => void | Promise<void>
}

export const DEFAULT_BASE_PATH = '/api/__alias__'

/**
 * Eager ↔ lazy handshake. The overlay chunk loads lazily, so a hotkey press
 * before it mounts (and before /state answers) would be silently lost. The
 * always-mounted listener in AliasSwitcher records the press here; the
 * overlay consumes it as soon as it is ready.
 */
export const overlaySignal = { ready: false, pendingOpen: false }

export const AliasOptionsContext = createContext<AliasClientOptions>({})

export function useAliasOptions(): Required<Pick<AliasClientOptions, 'corner' | 'hotkeyCode' | 'basePath'>> &
  AliasClientOptions {
  const options = useContext(AliasOptionsContext)
  return {
    ...options,
    corner: options.corner ?? 'bottom-right',
    hotkeyCode: options.hotkeyCode ?? 'KeyA',
    basePath: options.basePath ?? DEFAULT_BASE_PATH,
  }
}
