'use client'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useAliasOptions } from '../context.js'
import { overlayCss } from './overlay.css.js'

interface PersonaRow {
  id: string
  label: string
  group: string | null
  role: string | null
  scenario: string | null
}

interface OverlayState {
  env: string
  personas: PersonaRow[]
  activePersonaId: string | null
  intentToken: string
}

type Phase = 'idle' | 'rolling'

const CACHE_LIB_GLOBALS = [
  '__REACT_QUERY_DEVTOOLS_GLOBAL_HOOK__',
  '__SWR_DEVTOOLS_USE__',
  '__APOLLO_CLIENT__',
]

function SlateMark() {
  // The slate (clapperboard) mark — monochrome, currentColor.
  return (
    <svg className="slate" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M1 6h14v8.2c0 .44-.36.8-.8.8H1.8a.8.8 0 0 1-.8-.8V6Zm0-1 .5-3.2a.8.8 0 0 1 .92-.66L14.7 3.1c.44.07.73.48.66.92L15 5H1Zm3.1-2.9L3 4h2.4l1.1-1.9-2.4.1Zm4.3-.3L7.3 3.7h2.4l1.1-1.9-2.4.1Zm4.3-.3-1.1 1.9h2.28l.32-1.7-1.5-.2Z"
      />
    </svg>
  )
}

function envBadge(env: string): string {
  if (env === 'development') return 'local'
  if (env === 'preview' || env === 'staging') return 'Backlot'
  return env
}

function currentRoute(): string {
  return window.location.pathname + window.location.search
}

export default function Overlay() {
  const { corner, hotkeyCode, basePath, onPersonaChange } = useAliasOptions()

  const hostRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const chipRef = useRef<HTMLButtonElement | null>(null)

  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [state, setState] = useState<OverlayState | null>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [copied, setCopied] = useState(false)

  // Shadow Root: guarantees zero style bleed in either direction. Styles are
  // the compiled overlay.scss string injected as a constructable stylesheet.
  useEffect(() => {
    const host = hostRef.current
    if (!host || host.shadowRoot) return
    const root = host.attachShadow({ mode: 'open' })
    try {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(overlayCss)
      root.adoptedStyleSheets = [sheet]
    } catch {
      const style = document.createElement('style')
      style.textContent = overlayCss
      root.appendChild(style)
    }
    const mount = document.createElement('div')
    root.appendChild(mount)
    setContainer(mount)
  }, [])

  // Reaching this component at all means NEXT_PUBLIC_ALIAS_ENABLED=true, so a
  // dev-mode 404 is always a misconfiguration — either the route folder was
  // renamed to a literal `__alias__` (a private folder; App Router silently
  // never registers it) or ALIAS_ENABLED is missing server-side (the handler
  // answers an inert 404 while disabled). Without this warn the overlay just
  // renders nothing and the adopter has no thread to pull.
  const warned404 = useRef(false)

  const loadState = useCallback(async (): Promise<OverlayState | null> => {
    try {
      const res = await fetch(`${basePath}/state`, { headers: { accept: 'application/json' } })
      if (!res.ok) {
        if (process.env.NODE_ENV !== 'production' && res.status === 404 && !warned404.current) {
          warned404.current = true
          console.warn(
            `[alias] GET ${basePath}/state returned 404, so the switcher stays hidden. ` +
              `NEXT_PUBLIC_ALIAS_ENABLED is true but the route handler is not answering. ` +
              `Two usual causes:\n` +
              `  1. Route folder name — the handler must be mounted with the first underscore ` +
              `URL-encoded, e.g. app/api/%5F_alias__/[...op]/route.ts (serves ${basePath}/*). ` +
              `A literal __alias__ folder is a "private folder" to the App Router and the ` +
              `route is silently never registered.\n` +
              `  2. Server flag — the handler deliberately 404s while disabled. Set ` +
              `ALIAS_ENABLED=true in the server environment (alongside NEXT_PUBLIC_ALIAS_ENABLED).`,
          )
        }
        return null
      }
      const next = (await res.json()) as OverlayState
      setState(next)
      return next
    } catch {
      return null
    }
  }, [basePath])

  useEffect(() => {
    void loadState()
  }, [loadState])

  // Dev nudge (§6.5): a known client-cache lib without a registered soft
  // refresh handler means the default full reload is load-bearing.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' || onPersonaChange) return
    const found = CACHE_LIB_GLOBALS.filter((g) => g in window)
    if (found.length > 0) {
      console.warn(
        `[alias] detected client cache lib (${found.join(', ')}). alias defaults to a full ` +
          `reload after a switch — if you opt into soft refresh via onPersonaChange, you must ` +
          `reset these caches yourself or you WILL see the previous persona's data.`,
      )
    }
  }, [onPersonaChange])

  const flat = useMemo(() => {
    if (!state) return []
    const q = query.trim().toLowerCase()
    const rows = q
      ? state.personas.filter((p) =>
          [p.label, p.id, p.role ?? '', p.scenario ?? '', p.group ?? '']
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
      : state.personas
    // Stable group order: first appearance wins; ungrouped rows float first.
    return [...rows].sort((a, b) => {
      const ga = a.group ?? ''
      const gb = b.group ?? ''
      if (ga === gb) return 0
      return state.personas.findIndex((p) => (p.group ?? '') === ga) <
        state.personas.findIndex((p) => (p.group ?? '') === gb)
        ? -1
        : 1
    })
  }, [state, query])

  useEffect(() => {
    if (!open) return
    const activeIdx = flat.findIndex((p) => p.id === state?.activePersonaId)
    setHighlight(activeIdx >= 0 ? activeIdx : 0)
  }, [open, query, flat, state?.activePersonaId])

  const applyChange = useCallback(() => {
    if (onPersonaChange) {
      void onPersonaChange()
    } else {
      // v0 default: 100% correct beats ~1s faster. router.refresh() keeps
      // client component state and client caches — chimeric half-swapped UI.
      window.location.reload()
    }
  }, [onPersonaChange])

  const post = useCallback(
    async (op: string, body: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
      // Intent tokens are short-lived; refresh right before the mutating call.
      const fresh = await loadState()
      if (!fresh) return null
      try {
        const res = await fetch(`${basePath}/${op}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-alias-intent': fresh.intentToken },
          body: JSON.stringify(body),
        })
        if (!res.ok) return null
        return (await res.json()) as Record<string, unknown>
      } catch {
        return null
      }
    },
    [basePath, loadState],
  )

  const doSwitch = useCallback(
    async (personaId: string) => {
      if (phase === 'rolling') return
      setPhase('rolling')
      setOpen(false)
      const ok = await post('switch', { personaId, route: currentRoute() })
      if (ok) applyChange()
      else setPhase('idle')
    },
    [phase, post, applyChange],
  )

  const doExit = useCallback(async () => {
    if (phase === 'rolling') return
    setPhase('rolling')
    setOpen(false)
    const ok = await post('exit', { route: currentRoute() })
    if (ok) applyChange()
    else setPhase('idle')
  }, [phase, post, applyChange])

  const copyCallSheet = useCallback(async () => {
    const personaId = state?.activePersonaId ?? flat[highlight]?.id
    if (!personaId) return
    const res = await post('callsheet', { personaId, route: currentRoute() })
    if (res && typeof res.url === 'string') {
      try {
        await navigator.clipboard.writeText(res.url)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      } catch {
        // clipboard unavailable (permissions/insecure context) — surface the URL
        console.info(`[alias] call sheet: ${res.url}`)
      }
    }
  }, [state?.activePersonaId, flat, highlight, post])

  // Hotkey: ⌘/Ctrl+Shift+<hotkeyCode> toggles the panel (default ⌘⇧A).
  useEffect(() => {
    if (!state) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === hotkeyCode && (e.metaKey || e.ctrlKey) && e.shiftKey) {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state, hotkeyCode])

  // Close on outside click (composedPath — we live in a shadow root).
  useEffect(() => {
    if (!open) return
    const host = hostRef.current
    const onDown = (e: MouseEvent) => {
      if (host && !e.composedPath().includes(host)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    if (open) searchRef.current?.focus()
    else chipRef.current?.focus()
  }, [open])

  const onPanelKeyDown = useCallback(
    (e: ReactKeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlight((i) => {
          if (flat.length === 0) return 0
          const delta = e.key === 'ArrowDown' ? 1 : -1
          return (i + delta + flat.length) % flat.length
        })
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        const target = flat[highlight]
        if (target) void doSwitch(target.id)
        return
      }
      if (e.key === 'Tab') {
        // Focus trap: cycle within the panel.
        const panel = panelRef.current
        if (!panel) return
        const focusables = Array.from(
          panel.querySelectorAll<HTMLElement>('button:not([disabled]), input'),
        )
        if (focusables.length === 0) return
        const first = focusables[0]!
        const last = focusables[focusables.length - 1]!
        const active = (panel.getRootNode() as ShadowRoot).activeElement
        if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        } else if (e.shiftKey && active === first) {
          e.preventDefault()
          last.focus()
        }
      }
    },
    [flat, highlight, doSwitch],
  )

  if (!container) return <div ref={hostRef} data-alias-host="" />

  if (!state) {
    // Handler said no (disabled / production / misconfigured): render nothing.
    return <div ref={hostRef} data-alias-host="" />
  }

  const active = state.personas.find((p) => p.id === state.activePersonaId) ?? null
  const badge = envBadge(state.env)

  let lastGroup: string | null | undefined
  const listChildren: React.ReactNode[] = []
  for (let i = 0; i < flat.length; i++) {
    const p = flat[i]!
    if (p.group !== lastGroup) {
      lastGroup = p.group
      if (p.group) {
        listChildren.push(
          <div className="group-label" role="presentation" key={`g-${p.group}`}>
            {p.group}
          </div>,
        )
      }
    }
    listChildren.push(
      <button
        key={p.id}
        id={`alias-option-${p.id}`}
        role="option"
        aria-selected={p.id === state.activePersonaId}
        className={[
          'row',
          p.id === state.activePersonaId ? 'current' : '',
          i === highlight ? 'highlighted' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onMouseEnter={() => setHighlight(i)}
        onClick={() => void doSwitch(p.id)}
        type="button"
      >
        <span className="row-main">
          <span className="row-label">{p.label}</span>
          {p.role ? <span className="role-chip">{p.role}</span> : null}
        </span>
        {p.scenario ? <span className="row-scenario">{p.scenario}</span> : null}
      </button>,
    )
  }

  const ui = (
    <div className={`root corner-${corner}`} data-alias-overlay="">
      {open ? (
        <div
          className="panel"
          role="dialog"
          aria-label="Cast — switch stand-in"
          ref={panelRef}
          onKeyDown={onPanelKeyDown}
        >
          <input
            ref={searchRef}
            className="search"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="alias-listbox"
            aria-activedescendant={flat[highlight] ? `alias-option-${flat[highlight]!.id}` : undefined}
            placeholder="Search the cast…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="list" role="listbox" id="alias-listbox" aria-label="Personas">
            {listChildren.length > 0 ? (
              listChildren
            ) : (
              <div className="empty">No stand-ins match.</div>
            )}
          </div>
          <div className="footer">
            <button
              type="button"
              className="footer-action"
              onClick={() => void doExit()}
              disabled={!state.activePersonaId}
            >
              Exit to self
            </button>
            <button type="button" className="footer-action" onClick={() => void copyCallSheet()}>
              {copied ? 'Copied ✓' : 'Copy call sheet'}
            </button>
            <span className="env-badge" title={`environment: ${state.env}`}>
              {badge}
            </span>
            <span className="audit-hint">switches are logged</span>
          </div>
        </div>
      ) : null}
      <button
        ref={chipRef}
        type="button"
        className={['chip', active ? 'active' : '', phase === 'rolling' ? 'rolling' : '']
          .filter(Boolean)
          .join(' ')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="Cast — ⌘⇧A"
      >
        {active ? <span className="clap-stripe" aria-hidden="true" /> : null}
        <SlateMark />
        <span className="chip-label">
          {phase === 'rolling' ? 'Rolling…' : active ? active.label : 'Cast'}
        </span>
        {active ? <span className="chip-badge">{badge}</span> : null}
      </button>
    </div>
  )

  return <div ref={hostRef} data-alias-host="">{createPortal(ui, container)}</div>
}
