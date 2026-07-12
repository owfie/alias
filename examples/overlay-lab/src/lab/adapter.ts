import { mockAdapter } from '@alias-is/adapter-mock'
import type { AuthAdapter } from '@alias-is/next'

/**
 * Per-request knobs, set by the route handler from lab cookies before it
 * delegates. Module-level mutable state is fine here: the lab is a single
 * dev server exercising one interaction at a time.
 */
export const settings = {
  latencyMs: 0,
  fail: false,
}

const base = mockAdapter({ actorEmail: 'you@overlay-lab.local' })

const delay = () =>
  settings.latencyMs > 0
    ? new Promise((resolve) => setTimeout(resolve, settings.latencyMs))
    : undefined

/** The mock adapter, with latency/failure applied from the live lab settings. */
export const labAdapter: AuthAdapter = {
  async ensureIdentity(persona, ctx) {
    await delay()
    return base.ensureIdentity(persona, ctx)
  },
  async mintSession(identity, persona, ctx) {
    await delay()
    if (settings.fail) {
      throw new Error('lab: injected provider failure (lab-fail cookie is set)')
    }
    return base.mintSession(identity, persona, ctx)
  },
  captureSession: (req) => base.captureSession(req),
  clearSession: () => base.clearSession(),
  identifyActor: (req) => base.identifyActor!(req),
}
