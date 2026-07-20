'use client'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  type Transition,
} from 'motion/react'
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

/** The chip/toolbar is ONE anchored box that changes shape. */
type View = 'chip' | 'toolbar'

/** Panels are a second surface above the box; at most one is open. */
type Panel = 'picker' | 'env' | 'settings' | null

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
const HIDDEN_KEY = 'alias:hidden'

// §6 motion tokens — the soft spring drives the chip↔toolbar container morph,
// the fast fade swaps the face content mid-morph. Mirrors the two CSS tokens.
//
// The morph animates the box's real WIDTH, never a scale transform: every
// shape is 44px tall, so width is the only axis that moves, and animating it
// for real keeps the 1px border and the 12px radius exact. A `layout` morph
// would scale-project instead, which visibly flattens the radius (motion
// writes a percentage correction resolved against the wrong box) and
// double-transforms both faces while they cross-fade.
const MORPH_SPRING: Transition = { type: 'spring', stiffness: 380, damping: 32 }
const FACE_FADE: Transition = { duration: 0.13, ease: 'easeOut' }

// Layout effect on the client, plain effect on the server (where it never
// runs) — measuring before paint is what keeps the first frame flash-free.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

function AliasMark() {
  // PLACEHOLDER mark — a neutral rounded square, deliberately not a logo.
  // The real mark is owed to the Figma round; this replaced the film-era
  // clapperboard so nothing in the product still reads as Backlot.
  return (
    <svg className="mark" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect
        x="3.25"
        y="3.25"
        width="13.5"
        height="13.5"
        rx="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  )
}

function icon(path: string, size = 14) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  )
}

const IconSwap = () => icon('M4 6.5h11m0 0-3-3m3 3-3 3M16 13.5H5m0 0 3-3m-3 3 3 3')
const IconX = () => icon('M5.5 5.5l9 9m0-9-9 9')
const IconExit = () => icon('M9 4H5.5v12H9M12.5 10H18m0 0-2.7-2.7M18 10l-2.7 2.7', 15)
const IconEnv = () => (
  <svg width={14} height={14} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" aria-hidden="true" focusable="false">
    <ellipse cx="10" cy="5" rx="6.5" ry="2.6" />
    <path d="M3.5 5v10c0 1.44 2.91 2.6 6.5 2.6s6.5-1.16 6.5-2.6V5M3.5 10c0 1.44 2.91 2.6 6.5 2.6s6.5-1.16 6.5-2.6" />
  </svg>
)
const IconSliders = () => (
  <svg width={14} height={14} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M3 6h14M3 14h14" />
    <circle cx="12.5" cy="6" r="2" fill="var(--bg)" />
    <circle cx="7.5" cy="14" r="2" fill="var(--bg)" />
  </svg>
)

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
  const [view, setView] = useState<View>('chip')
  const [panel, setPanel] = useState<Panel>(null)
  const [step, setStep] = useState<Step>({ name: 'persona' })
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [copied, setCopied] = useState(false)
  const [reportCopied, setReportCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hiddenForSession, setHiddenForSession] = useState(false)

  const pickerOpen = panel === 'picker'

  // Which of the three shapes the box currently wears. Declared up here (not
  // at render time) because the measuring effect below depends on it.
  const boxView: 'switching' | 'toolbar' | 'chip' = phase === 'switching' ? 'switching' : view

  const boxRef = useRef<HTMLDivElement | null>(null)
  const boxWidth = useMotionValue(44)
  const sized = useRef(false)

  // The faces are absolutely positioned, so they contribute no layout width —
  // the box's width is driven from the active face's natural (max-content)
  // width instead. A ResizeObserver covers content that changes while a face
  // stays mounted (persona label, env badge, the hover-revealed exit button).
  useIsoLayoutEffect(() => {
    const face = boxRef.current?.querySelector<HTMLElement>(`.face-${boxView}`)
    if (!face) return
    const apply = () => {
      const next = face.offsetWidth + 2 // + 1px border per side (border-box)
      if (next <= 2) return
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!sized.current || reduced) {
        sized.current = true
        boxWidth.set(next)
      } else {
        animate(boxWidth, next, MORPH_SPRING)
      }
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(face)
    return () => ro.disconnect()
  }, [boxView, boxWidth, container, state, hiddenForSession])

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

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(HIDDEN_KEY) === '1') setHiddenForSession(true)
    } catch {
      // storage unavailable (sandboxed iframe) — overlay simply stays visible
    }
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

  // Leaving the picker always resets to the persona step with a blank query.
  useEffect(() => {
    if (!pickerOpen) {
      setStep({ name: 'persona' })
      setQuery('')
    }
  }, [pickerOpen])

  useEffect(() => {
    if (!pickerOpen || !state) return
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
  }, [pickerOpen, step, query, personaRows, stateRows, state])

  const openPicker = useCallback(() => {
    setView('toolbar')
    setPanel('picker')
  }, [])

  const collapseAll = useCallback(() => {
    setPanel(null)
    setView('chip')
  }, [])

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
      collapseAll()
      const result = await post('switch', { personaId, stateId, route: currentRoute() })
      if (result.ok) {
        await applyChange()
        setPhase('idle')
      } else {
        setPhase('idle')
        setError(result.message)
      }
    },
    [phase, post, applyChange, collapseAll],
  )

  const doExit = useCallback(async () => {
    if (phase === 'switching') return
    lastActionRef.current = { kind: 'exit' }
    setError(null)
    setPhase('switching')
    collapseAll()
    const result = await post('exit', { route: currentRoute() })
    if (result.ok) {
      await applyChange()
      setPhase('idle')
    } else {
      setPhase('idle')
      setError(result.message)
    }
  }, [phase, post, applyChange, collapseAll])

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

  // Hotkey: ⌘/Ctrl+Shift+<hotkeyCode> toggles the picker (default ⌘⇧A) — it
  // opens the personas panel directly, toolbar underneath. The eager listener
  // in AliasSwitcher covers keystrokes before this mounts; consume anything it
  // captured, then take over. Esc walks down one rung: panel → toolbar → chip.
  useEffect(() => {
    if (!state) return
    overlaySignal.ready = true
    if (overlaySignal.pendingOpen) {
      overlaySignal.pendingOpen = false
      openPicker()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === hotkeyCode && (e.metaKey || e.ctrlKey) && e.shiftKey) {
        e.preventDefault()
        if (panel === 'picker') collapseAll()
        else openPicker()
        return
      }
      if (e.key === 'Escape' && !e.defaultPrevented) {
        // The picker handles its own Esc (step pop / close); this catches the
        // env/settings panels and the bare toolbar.
        if (panel === 'env' || panel === 'settings') setPanel(null)
        else if (panel === null && view === 'toolbar') setView('chip')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      overlaySignal.ready = false
      window.removeEventListener('keydown', onKey)
    }
  }, [state, hotkeyCode, panel, view, openPicker, collapseAll])

  // Collapse on outside click (composedPath — we live in a shadow root).
  useEffect(() => {
    if (panel === null && view === 'chip') return
    const host = hostRef.current
    const onDown = (e: MouseEvent) => {
      if (host && !e.composedPath().includes(host)) collapseAll()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [panel, view, collapseAll])

  useEffect(() => {
    if (pickerOpen) searchRef.current?.focus()
    else if (view === 'chip') chipRef.current?.focus()
  }, [pickerOpen, view])

  const onPanelKeyDown = useCallback(
    (e: ReactKeyboardEvent) => {
      if (e.key === 'Escape') {
        // Esc pops one step; Esc at the persona step closes the picker (the
        // toolbar stays — it is the way back).
        e.preventDefault()
        if (step.name === 'state') popStep()
        else setPanel(null)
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
        const panelEl = panelRef.current
        if (!panelEl) return
        const focusables = Array.from(
          panelEl.querySelectorAll<HTMLElement>('button:not([disabled]), input'),
        )
        if (focusables.length === 0) return
        const first = focusables[0]!
        const last = focusables[focusables.length - 1]!
        const active = (panelEl.getRootNode() as ShadowRoot).activeElement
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

  const copyReport = useCallback(async () => {
    if (!state) return
    const active = state.personas.find((p) => p.id === state.activePersonaId) ?? null
    const stateLabel = active?.states.find((s) => s.id === state.activeStateId)?.label ?? null
    const persona = active ? `${active.label}${stateLabel ? ` · ${stateLabel}` : ''}` : 'You'
    const report = [
      'alias report',
      `env         ${envBadge(state.env)}`,
      `deployment  ${window.location.host}`,
      `persona     ${persona}`,
      `url         ${currentRoute()}`,
    ].join('\n')
    try {
      await navigator.clipboard.writeText(report)
      setReportCopied(true)
      window.setTimeout(() => setReportCopied(false), 1600)
    } catch {
      console.info(`[alias] report:\n${report}`)
    }
  }, [state])

  const hideForSession = useCallback(() => {
    try {
      window.sessionStorage.setItem(HIDDEN_KEY, '1')
    } catch {
      // storage unavailable — hide for this render anyway
    }
    setHiddenForSession(true)
  }, [])

  if (!container) return <div ref={hostRef} data-alias-host="" />

  if (!state || hiddenForSession) {
    // Handler said no (disabled / production / misconfigured), or the user
    // asked for a clean screen this session: render nothing.
    return <div ref={hostRef} data-alias-host="" />
  }

  const active = state.personas.find((p) => p.id === state.activePersonaId) ?? null
  const activeStateLabel = active?.states.find((s) => s.id === state.activeStateId)?.label ?? null
  const identityLine = active
    ? `${active.label}${activeStateLabel ? ` · ${activeStateLabel}` : ''}`
    : 'You'
  const badge = envBadge(state.env)
  const hotkeyLabel = `⌘⇧${hotkeyCode.replace(/^Key/, '')}`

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

  const pickerPanel = (
    <div
      className="panel picker"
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
        <button
          type="button"
          className="env-badge"
          title={`environment: ${state.env}`}
          onClick={() => setPanel('env')}
        >
          <IconEnv />
          {badge}
        </button>
      </div>
    </div>
  )

  const envPanel = (
    <div className="panel info" role="dialog" aria-label="alias — environment">
      <div className="panel-head">
        <span className="panel-title">Environment</span>
        <span className="panel-sub">alias</span>
      </div>
      <div className="info-rows">
        <div className="info-row">
          <span className="info-label">Env</span>
          <span className="info-value">{badge}</span>
        </div>
        <div className="info-row">
          <span className="info-label">Deployment</span>
          <span className="info-value">{window.location.host}</span>
        </div>
        <div className="info-row">
          <span className="info-label">Persona</span>
          <span className="info-value">{identityLine}</span>
        </div>
        <div className="info-row">
          <span className="info-label">Audit</span>
          <span className="info-value">every switch is logged</span>
        </div>
      </div>
      <div className="footer">
        <button type="button" className="footer-action" onClick={() => void copyReport()}>
          {reportCopied ? 'Report copied ✓' : 'Copy report'}
        </button>
        <span className="footer-hint">Paste into a bug report</span>
      </div>
    </div>
  )

  const settingsPanel = (
    <div className="panel info" role="dialog" aria-label="alias — settings">
      <div className="panel-head">
        <span className="panel-title">Alias</span>
        <span className="panel-sub">settings</span>
      </div>
      <div className="info-rows">
        <div className="info-row">
          <span className="info-label">Hotkey</span>
          <span className="info-value">
            <span className="info-kbd">{hotkeyLabel}</span>
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Hide for this session</span>
          <button type="button" className="info-btn" onClick={hideForSession}>
            Hide
          </button>
        </div>
        <div className="info-row">
          <span className="info-label">Docs</span>
          <a className="info-link" href={DOCS_URL} target="_blank" rel="noreferrer">
            alias.is/docs →
          </a>
        </div>
      </div>
    </div>
  )

  // The box is ONE persistent element that morphs between its three shapes:
  // its width springs while the face content cross-fades on top.
  const boxClass =
    boxView === 'switching'
      ? 'chip switching'
      : boxView === 'toolbar'
        ? 'toolbar'
        : ['chip', active ? 'swapped' : 'you', error ? 'error' : ''].filter(Boolean).join(' ')

  const boxFace =
    boxView === 'switching' ? (
      <span className="spinner" />
    ) : boxView === 'toolbar' ? (
      <>
        <button type="button" className="tb-identity" onClick={openPicker} title="Switch persona">
          {active ? <span className="dot" aria-hidden="true" /> : null}
          <span className="tb-label">{identityLine}</span>
        </button>
        <span className="tb-actions">
          <button
            type="button"
            className={`tb-btn${pickerOpen ? ' active' : ''}`}
            onClick={() => (pickerOpen ? setPanel(null) : setPanel('picker'))}
          >
            <IconSwap />
            Personas
          </button>
          <button
            type="button"
            className={`tb-btn${panel === 'env' ? ' active' : ''}`}
            title={`environment: ${state.env}`}
            onClick={() => setPanel(panel === 'env' ? null : 'env')}
          >
            <IconEnv />
            {badge}
          </button>
          <button
            type="button"
            className={`tb-btn${panel === 'settings' ? ' active' : ''}`}
            onClick={() => setPanel(panel === 'settings' ? null : 'settings')}
          >
            <IconSliders />
            Settings
          </button>
          <span className="tb-sep" aria-hidden="true" />
          <button type="button" className="tb-btn tb-close" aria-label="Collapse" onClick={collapseAll}>
            <IconX />
          </button>
        </span>
      </>
    ) : (
      <>
        <button
          ref={chipRef}
          type="button"
          className="chip-main"
          aria-haspopup="dialog"
          aria-expanded={false}
          onClick={() => setView('toolbar')}
          title={`alias — ${hotkeyLabel}`}
        >
          {active ? (
            <>
              <span className="dot" aria-hidden="true" />
              <span className="chip-label">{active.label}</span>
            </>
          ) : (
            <AliasMark />
          )}
        </button>
        {active ? (
          <button
            type="button"
            className="chip-exit"
            aria-label="Back to yourself"
            title="Back to yourself"
            onClick={() => void doExit()}
          >
            <IconExit />
          </button>
        ) : null}
      </>
    )

  const faceClass = [
    'box-face',
    `face-${boxView}`,
    boxView === 'chip' ? (active ? 'swapped' : 'you') : '',
  ]
    .filter(Boolean)
    .join(' ')

  const box = (
    <motion.div
      ref={boxRef}
      className={boxClass}
      style={{ width: boxWidth }}
      {...(boxView === 'switching'
        ? { role: 'status', 'aria-label': 'Switching…' }
        : boxView === 'toolbar'
          ? { role: 'toolbar', 'aria-label': 'alias' }
          : {})}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={boxView}
          className={faceClass}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          // The outgoing face overlaps the incoming one while it fades; drop
          // it out of hit-testing so it cannot swallow a fast click.
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={FACE_FADE}
        >
          {boxFace}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  )

  const ui = (
    <MotionConfig reducedMotion="user">
      <div className={`root corner-${corner}`} data-alias-overlay="">
        {panel === 'picker' ? pickerPanel : panel === 'env' ? envPanel : panel === 'settings' ? settingsPanel : null}
        {panel === null && error && phase !== 'switching' ? (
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
        {box}
      </div>
    </MotionConfig>
  )

  return <div ref={hostRef} data-alias-host="">{createPortal(ui, container)}</div>
}
