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
import { overlaySignal, useAliasOptions } from '../context.js'
import { overlayCss } from './overlay.css.js'

interface PersonaStateRow {
  id: string
  label: string
}

interface PersonaRow {
  id: string
  label: string
  group: string | null
  role: string | null
  scenario: string | null
  states: PersonaStateRow[]
}

interface OverlayState {
  env: string
  personas: PersonaRow[]
  activePersonaId: string | null
  activeStateId: string | null
  intentToken: string
}

type Phase = 'idle' | 'switching'

/** Two-step picker (§5): who first, then (opt-in, never blocking) which state. */
type Step = { name: 'persona' } | { name: 'state'; personaId: string }

type LastAction =
  | { kind: 'switch'; personaId: string; stateId: string | null }
  | { kind: 'exit' }

const CACHE_LIB_GLOBALS = [
  '__REACT_QUERY_DEVTOOLS_GLOBAL_HOOK__',
  '__SWR_DEVTOOLS_USE__',
  '__APOLLO_CLIENT__',
]

const DOCS_URL = 'https://alias.is/docs'

function AliasMark() {
  // The alias mark — monochrome, currentColor.
  return (
    <svg className="mark" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M1 6h14v8.2c0 .44-.36.8-.8.8H1.8a.8.8 0 0 1-.8-.8V6Zm0-1 .5-3.2a.8.8 0 0 1 .92-.66L14.7 3.1c.44.07.73.48.66.92L15 5H1Zm3.1-2.9L3 4h2.4l1.1-1.9-2.4.1Zm4.3-.3L7.3 3.7h2.4l1.1-1.9-2.4.1Zm4.3-.3-1.1 1.9h2.28l.32-1.7-1.5-.2Z"
      />
    </svg>
  )
}

/** The badge shows the real environment name (§5) — 'local' for development. */
function envBadge(env: string): string {
  return env === 'development' ? 'local' : env
}

function currentRoute(): string {
  return window.location.pathname + window.location.search
}

function statesCountLabel(n: number): string {
  return `${n} ${n === 1 ? 'state' : 'states'} ›`
}

export default function Overlay() {
  const { corner, hotkeyCode, basePath, onPersonaChange } = useAliasOptions()

  const hostRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const chipRef = useRef<HTMLButtonElement | null>(null)
  const lastActionRef = useRef<LastAction | null>(null)

  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [state, setState] = useState<OverlayState | null>(null)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>({ name: 'persona' })
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  const personaRows = useMemo(() => {
    if (!state) return []
    const q = query.trim().toLowerCase()
    const rows =
      step.name === 'persona' && q
        ? state.personas.filter((p) =>
            [p.label, p.id, p.role ?? '', p.group ?? ''].join(' ').toLowerCase().includes(q),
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
  }, [state, step.name, query])

  const stepPersona = useMemo(
    () =>
      step.name === 'state' ? (state?.personas.find((p) => p.id === step.personaId) ?? null) : null,
    [step, state],
  )

  // State step rows: `Default state` (the persona as configured) first. When
  // the persona has no scenario shorthand, its FIRST state is the default and
  // there is no separate default row.
  const stateRows = useMemo(() => {
    if (!stepPersona) return []
    const rows: { stateId: string | null; label: string }[] = [
      ...(stepPersona.scenario !== null ? [{ stateId: null, label: 'Default state' }] : []),
      ...stepPersona.states.map((s) => ({ stateId: s.id, label: s.label })),
    ]
    const q = query.trim().toLowerCase()
    return q ? rows.filter((r) => r.label.toLowerCase().includes(q)) : rows
  }, [stepPersona, query])

  const rowCount = step.name === 'persona' ? personaRows.length : stateRows.length

  // Leaving the panel always resets to the persona step with a blank query.
  useEffect(() => {
    if (!open) {
      setStep({ name: 'persona' })
      setQuery('')
    }
  }, [open])

  useEffect(() => {
    if (!open || !state) return
    if (step.name === 'persona') {
      const activeIdx = personaRows.findIndex((p) => p.id === state.activePersonaId)
      setHighlight(activeIdx >= 0 ? activeIdx : 0)
    } else {
      const activeIdx =
        step.personaId === state.activePersonaId
          ? stateRows.findIndex((r) => r.stateId === state.activeStateId)
          : -1
      setHighlight(activeIdx >= 0 ? activeIdx : 0)
    }
  }, [open, step, query, personaRows, stateRows, state])

  const applyChange = useCallback(async () => {
    if (onPersonaChange) {
      await onPersonaChange()
    } else {
      // v0 default: 100% correct beats ~1s faster. router.refresh() keeps
      // client component state and client caches — chimeric half-swapped UI.
      window.location.reload()
    }
  }, [onPersonaChange])

  type PostResult =
    | { ok: true; data: Record<string, unknown> }
    | { ok: false; message: string }

  const post = useCallback(
    async (op: string, body: Record<string, unknown>): Promise<PostResult> => {
      // Intent tokens are short-lived; refresh right before the mutating call.
      const fresh = await loadState()
      if (!fresh) {
        return { ok: false, message: 'The alias endpoint did not answer. Is the server running?' }
      }
      try {
        const res = await fetch(`${basePath}/${op}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-alias-intent': fresh.intentToken },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          let message = `Request failed (${res.status}).`
          try {
            const payload = (await res.json()) as { message?: string }
            if (payload.message) message = payload.message
          } catch {
            // non-JSON error body — keep the status-code message
          }
          return { ok: false, message }
        }
        return { ok: true, data: (await res.json()) as Record<string, unknown> }
      } catch {
        return { ok: false, message: 'Network error — nothing was changed.' }
      }
    },
    [basePath, loadState],
  )

  const doSwitch = useCallback(
    async (personaId: string, stateId: string | null = null) => {
      if (phase === 'switching') return
      lastActionRef.current = { kind: 'switch', personaId, stateId }
      setError(null)
      setPhase('switching')
      setOpen(false)
      const result = await post('switch', { personaId, stateId, route: currentRoute() })
      if (result.ok) {
        await applyChange()
        setPhase('idle')
      } else {
        setPhase('idle')
        setError(result.message)
      }
    },
    [phase, post, applyChange],
  )

  const doExit = useCallback(async () => {
    if (phase === 'switching') return
    lastActionRef.current = { kind: 'exit' }
    setError(null)
    setPhase('switching')
    setOpen(false)
    const result = await post('exit', { route: currentRoute() })
    if (result.ok) {
      await applyChange()
      setPhase('idle')
    } else {
      setPhase('idle')
      setError(result.message)
    }
  }, [phase, post, applyChange])

  const retry = useCallback(() => {
    const last = lastActionRef.current
    if (!last) return
    if (last.kind === 'switch') void doSwitch(last.personaId, last.stateId)
    else void doExit()
  }, [doSwitch, doExit])

  const copyPreviewLink = useCallback(async () => {
    const personaId =
      state?.activePersonaId ??
      (step.name === 'state' ? step.personaId : personaRows[highlight]?.id)
    if (!personaId) return
    const result = await post('callsheet', { personaId, route: currentRoute() })
    if (!result.ok) {
      setError(result.message)
      return
    }
    if (typeof result.data.url === 'string') {
      try {
        await navigator.clipboard.writeText(result.data.url)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      } catch {
        // clipboard unavailable (permissions/insecure context) — surface the URL
        console.info(`[alias] preview link: ${result.data.url}`)
      }
    }
  }, [state?.activePersonaId, step, personaRows, highlight, post])

  const enterStateStep = useCallback((personaId: string) => {
    setStep({ name: 'state', personaId })
    setQuery('')
    searchRef.current?.focus()
  }, [])

  const popStep = useCallback(() => {
    setStep({ name: 'persona' })
    setQuery('')
    searchRef.current?.focus()
  }, [])

  // Hotkey: ⌘/Ctrl+Shift+<hotkeyCode> toggles the panel (default ⌘⇧A). The
  // eager listener in AliasSwitcher covers keystrokes before this mounts;
  // consume anything it captured, then take over.
  useEffect(() => {
    if (!state) return
    overlaySignal.ready = true
    if (overlaySignal.pendingOpen) {
      overlaySignal.pendingOpen = false
      setOpen(true)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === hotkeyCode && (e.metaKey || e.ctrlKey) && e.shiftKey) {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      overlaySignal.ready = false
      window.removeEventListener('keydown', onKey)
    }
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
        // Esc pops one step; Esc at the persona step closes the panel.
        e.preventDefault()
        if (step.name === 'state') popStep()
        else setOpen(false)
        return
      }
      if (e.key === 'Backspace' && step.name === 'state' && query === '') {
        // Backspace on an empty query removes the token → persona step.
        e.preventDefault()
        popStep()
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlight((i) => {
          if (rowCount === 0) return 0
          const delta = e.key === 'ArrowDown' ? 1 : -1
          return (i + delta + rowCount) % rowCount
        })
        return
      }
      if (e.key === 'ArrowRight' && step.name === 'persona') {
        // → opens the state step — but only once the caret has nowhere left
        // to go, so text editing in the search input keeps working.
        const input = searchRef.current
        const caretAtEnd =
          !input || (input.selectionStart === query.length && input.selectionEnd === query.length)
        const target = personaRows[highlight]
        if (caretAtEnd && target && target.states.length > 0) {
          e.preventDefault()
          enterStateStep(target.id)
        }
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        if (step.name === 'persona') {
          // Enter on a persona ALWAYS switches immediately — default state,
          // or the persona's current state when re-selecting it (§5).
          const target = personaRows[highlight]
          if (target) {
            void doSwitch(
              target.id,
              target.id === state?.activePersonaId ? state.activeStateId : null,
            )
          }
        } else {
          const target = stateRows[highlight]
          if (target) void doSwitch(step.personaId, target.stateId)
        }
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
    [step, query, rowCount, personaRows, stateRows, highlight, state, doSwitch, popStep, enterStateStep],
  )

  if (!container) return <div ref={hostRef} data-alias-host="" />

  if (!state) {
    // Handler said no (disabled / production / misconfigured): render nothing.
    return <div ref={hostRef} data-alias-host="" />
  }

  const active = state.personas.find((p) => p.id === state.activePersonaId) ?? null
  const badge = envBadge(state.env)

  const listChildren: React.ReactNode[] = []
  if (step.name === 'persona') {
    let lastGroup: string | null | undefined
    for (let i = 0; i < personaRows.length; i++) {
      const p = personaRows[i]!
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
          onClick={() =>
            void doSwitch(p.id, p.id === state.activePersonaId ? state.activeStateId : null)
          }
          type="button"
        >
          <span className="row-main">
            <span className="row-label">{p.label}</span>
            {p.role ? <span className="role-chip">{p.role}</span> : null}
            {p.states.length > 0 ? (
              <span
                className="states-count"
                onClick={(e) => {
                  e.stopPropagation()
                  enterStateStep(p.id)
                }}
              >
                {statesCountLabel(p.states.length)}
              </span>
            ) : null}
          </span>
        </button>,
      )
    }
  } else {
    for (let i = 0; i < stateRows.length; i++) {
      const r = stateRows[i]!
      const isCurrent =
        step.personaId === state.activePersonaId && r.stateId === state.activeStateId
      listChildren.push(
        <button
          key={r.stateId ?? '__default__'}
          id={`alias-option-state-${r.stateId ?? 'default'}`}
          role="option"
          aria-selected={isCurrent}
          className={['row', isCurrent ? 'current' : '', i === highlight ? 'highlighted' : '']
            .filter(Boolean)
            .join(' ')}
          onMouseEnter={() => setHighlight(i)}
          onClick={() => void doSwitch(step.personaId, r.stateId)}
          type="button"
        >
          <span className="row-main">
            <span className="row-label">{r.label}</span>
          </span>
        </button>,
      )
    }
  }

  const searchMiss =
    query.trim() !== '' && rowCount === 0
      ? step.name === 'persona'
        ? `No personas match "${query.trim()}"`
        : `No states match "${query.trim()}"`
      : null

  const errorSurface = error ? (
    <div className="error-banner" role="alert">
      <span className="error-message">{error}</span>
      <button type="button" className="error-action" onClick={retry}>
        Retry
      </button>
      <button
        type="button"
        className="error-action"
        aria-label="Dismiss"
        onClick={() => setError(null)}
      >
        ✕
      </button>
    </div>
  ) : null

  const ui = (
    <div className={`root corner-${corner}`} data-alias-overlay="">
      {open ? (
        <div
          className="panel"
          role="dialog"
          aria-label="alias — switch persona"
          ref={panelRef}
          onKeyDown={onPanelKeyDown}
        >
          <div className="search-bar">
            {stepPersona ? <span className="token">{stepPersona.label}</span> : null}
            <input
              ref={searchRef}
              className="search"
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="alias-listbox"
              aria-activedescendant={
                step.name === 'persona'
                  ? personaRows[highlight]
                    ? `alias-option-${personaRows[highlight]!.id}`
                    : undefined
                  : stateRows[highlight]
                    ? `alias-option-state-${stateRows[highlight]!.stateId ?? 'default'}`
                    : undefined
              }
              placeholder={step.name === 'persona' ? 'Search personas…' : 'Search states…'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {errorSurface}
          {step.name === 'persona' && active && active.states.length > 0 ? (
            <button type="button" className="change-state" onClick={() => enterStateStep(active.id)}>
              Change state ›
            </button>
          ) : null}
          <div
            className="list"
            role="listbox"
            id="alias-listbox"
            aria-label={step.name === 'persona' ? 'Personas' : 'States'}
          >
            {listChildren.length > 0 ? (
              listChildren
            ) : searchMiss ? (
              <div className="empty">{searchMiss}</div>
            ) : (
              <div className="empty">
                No personas yet{' '}
                <a className="empty-link" href={DOCS_URL} target="_blank" rel="noreferrer">
                  Define one in alias.config.ts →
                </a>
              </div>
            )}
          </div>
          <div className="footer">
            <button
              type="button"
              className="footer-action"
              onClick={() => void doExit()}
              disabled={!state.activePersonaId}
            >
              Back to yourself
            </button>
            <button type="button" className="footer-action" onClick={() => void copyPreviewLink()}>
              {copied ? 'Link copied ✓' : 'Copy preview link'}
            </button>
            <span className="env-badge" title={`environment: ${state.env}`}>
              {badge}
            </span>
            <span className="audit-hint">Switches are logged</span>
          </div>
        </div>
      ) : null}
      {!open && error ? (
        <div className="error-toast" role="alert">
          <span className="error-message">{error}</span>
          <button type="button" className="error-action" onClick={retry}>
            Retry
          </button>
          <button
            type="button"
            className="error-action"
            aria-label="Dismiss"
            onClick={() => setError(null)}
          >
            ✕
          </button>
        </div>
      ) : null}
      <button
        ref={chipRef}
        type="button"
        className={[
          'chip',
          active ? 'active' : '',
          phase === 'switching' ? 'switching' : '',
          error ? 'error' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="alias — ⌘⇧A"
      >
        {active ? <span className="clap-stripe" aria-hidden="true" /> : null}
        <AliasMark />
        <span className="chip-label">
          {phase === 'switching' ? 'Switching…' : active ? active.label : 'You'}
        </span>
        {active ? <span className="chip-badge">{badge}</span> : null}
      </button>
    </div>
  )

  return <div ref={hostRef} data-alias-host="">{createPortal(ui, container)}</div>
}
