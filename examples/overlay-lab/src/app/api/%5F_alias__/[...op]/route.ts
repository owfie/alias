// Lab route mount: same %5F_alias__ folder trick as a real install (a plain
// __alias__ folder is App-Router-private and would silently register nothing).
//
// One handler per persona set is pre-created; lab cookies pick which one
// serves the request and tune the mock adapter:
//   lab-set      three | twelve | forty | flat | long
//   lab-latency  ms applied inside the adapter (in-flight state)
//   lab-fail     "1" makes mintSession throw (error state)
//   lab-env      "staging" shows the Backlot badge — the handler resolves env
//                per request from process.env, so we override ALIAS_ENV around
//                the delegated call. Lab-only hack; never copy this pattern.
import { createAliasHandler, defineAliasConfig } from '@alias-is/next'
import { labAdapter, settings } from '@/lab/adapter'
import { personaSets, DEFAULT_SET, type SetName } from '@/lab/personas'

const handlers = Object.fromEntries(
  Object.entries(personaSets).map(([name, personas]) => [
    name,
    createAliasHandler(defineAliasConfig({ adapter: labAdapter, personas })),
  ]),
) as Record<SetName, ReturnType<typeof createAliasHandler>>

function cookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie') ?? ''
  const match = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(header)
  return match ? decodeURIComponent(match[1]!) : null
}

async function dispatch(req: Request): Promise<Response> {
  const set = (cookie(req, 'lab-set') ?? DEFAULT_SET) as SetName
  const handler = handlers[set] ?? handlers[DEFAULT_SET]

  settings.latencyMs = Number(cookie(req, 'lab-latency') ?? '0') || 0
  settings.fail = cookie(req, 'lab-fail') === '1'

  const prevEnv = process.env.ALIAS_ENV
  if (cookie(req, 'lab-env') === 'staging') process.env.ALIAS_ENV = 'staging'
  try {
    return await (req.method === 'POST' ? handler.POST(req) : handler.GET(req))
  } finally {
    if (prevEnv === undefined) delete process.env.ALIAS_ENV
    else process.env.ALIAS_ENV = prevEnv
  }
}

export const GET = dispatch
export const POST = dispatch
