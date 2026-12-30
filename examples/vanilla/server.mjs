import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createAliasHandler, getCookie, serializeCookie } from '@alias-is/core'
import { mockAdapter } from '@alias-is/adapter-mock'

// Local demo only. In an app, set a persistent secret in the server environment.
process.env.ALIAS_SECRET ??= crypto.randomUUID()

const session = 'vanilla-session'
const alias = createAliasHandler({
  adapter: mockAdapter({ cookieName: session }),
  personas: [
    { id: 'owner', label: 'Owner', identity: { email: 'owner@personas.local' } },
    { id: 'viewer', label: 'Viewer', identity: { email: 'viewer@personas.local' } },
  ],
})

const template = readFileSync(new URL('index.html', import.meta.url), 'utf8')

// The app reads the mock adapter's fixture cookie. Never use this unsigned
// cookie to authorize access to real data.
function render(request) {
  const role = getCookie(request, session)
  const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
  if (!role) headers['set-cookie'] = serializeCookie(session, 'member', { path: '/', sameSite: 'lax' })

  let billing = '<h2>Member · You</h2><p>Your plan includes 12 seats. Ask an owner for invoices.</p>'
  if (role === 'owner') billing = '<h2>Owner</h2><p>12 seats × $10</p><strong>Next invoice · $120</strong>'
  if (role === 'viewer') billing = '<h2>Viewer</h2><p>Only workspace members can see billing.</p>'
  const selected = role === 'owner' || role === 'viewer' ? role : ''
  const html = template
    .replace('<!-- billing -->', billing)
    .replace(`value="${selected}"`, `value="${selected}" disabled`)
  return new Response(html, { headers })
}

// A framework that speaks Fetch can call alias.GET(request) or alias.POST(request)
// directly. This bridge converts Node's incoming message and outgoing response.
const port = Number(process.env.PORT ?? 3230)
const origin = `http://127.0.0.1:${port}`
createServer(async (req, res) => {
  if (req.headers.host !== `127.0.0.1:${port}` || !req.url.startsWith('/')) {
    return res.writeHead(400).end()
  }
  if (req.method !== 'GET' && req.method !== 'POST') return res.writeHead(405).end()

  const request = new Request(origin + req.url, {
    method: req.method,
    headers: req.headers,
    ...(req.method === 'POST' && { body: req, duplex: 'half' }),
  })
  const response = req.method === 'GET' && new URL(request.url).pathname === '/'
    ? render(request)
    : await alias[req.method](request)

  res.statusCode = response.status
  for (const [key, value] of response.headers) {
    if (key !== 'set-cookie') res.setHeader(key, value)
  }
  const cookies = response.headers.getSetCookie()
  if (cookies.length) res.setHeader('set-cookie', cookies)
  res.end(await response.text())
}).listen(port, '127.0.0.1', () => console.log(`Alias demo at ${origin}`))
