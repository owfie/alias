// Atto UI is a private sibling checkout. Commit the rendered HTML and CSS so
// the public site and its tests work without installing the private package.
import { createRequire } from 'node:module'
import { readFile, writeFile, copyFile } from 'node:fs/promises'
import { Avatar, Button, Card, StatusPill } from '../../atto-ui/dist/index.js'

const ui = new URL('../../atto-ui/', import.meta.url)
const site = new URL('../site/', import.meta.url)
const fromUI = createRequire(new URL('package.json', ui))
const { createElement: h } = fromUI('react')
const { renderToStaticMarkup } = fromUI('react-dom/server')
const {
  CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CopyIcon,
  FileTextIcon, LockClosedIcon, PauseIcon, PlayIcon,
} = fromUI('@radix-ui/react-icons')

const icon = (type, className) => h(type, { className, 'aria-hidden': true })
const button = (props, ...children) => h(Button, { variant: 'ghost', ...props }, ...children)
const card = (props, ...children) => h(Card, props, ...children)
const span = (className, ...children) => h('span', { className }, ...children)
const owner = { name: 'Maya Chen', src: 'maya.png' }
const member = { name: 'Wilson Lu', src: 'wilson.png' }

function person({ name, src }, role, hidden) {
  return h('div', { className: 'person', hidden, 'data-account': role },
    h(Avatar, { name, src, size: 28 }), h('strong', null, name), span('role', role))
}

function invoice(month, amount, latest = false) {
  return h('div', { className: 'invoice' }, icon(FileTextIcon), month, span('amount', amount),
    h(StatusPill, { tone: 'mint', className: latest ? 'latest' : '' }, 'Paid'),
    latest && h(StatusPill, { tone: 'rose', className: 'declined' }, 'Failed'))
}

const billing = h('div', { className: 'billing' },
  person(owner, 'Owner', false), person(member, 'Member', true),
  h('div', { className: 'plan' }, h('strong', null, 'Pro plan'), span('seats', '4 of 5 seats')),
  h('div', { className: 'meter', 'aria-hidden': true }, h('span')),
  h('strong', null, 'Invoices'),
  h('div', { id: 'invoices' }, invoice('November', '$48', true), invoice('October', '$36')),
  h('div', { id: 'locked', hidden: true }, icon(LockClosedIcon), 'Only owners can view invoices.'))

const roles = h('div', { id: 'roles' },
  span('picker-title', 'Personas'),
  h('div', { className: 'option' },
    button({ 'data-pick': 'owner', 'aria-pressed': true }, 'Owner', icon(CheckIcon)),
    button({ id: 'states', 'aria-controls': 'scenarios' }, '2 states', icon(ChevronRightIcon))),
  h('div', { className: 'option' },
    button({ 'data-pick': 'member', 'aria-pressed': false }, 'Member', icon(CheckIcon))))

const states = h('div', { id: 'scenarios', hidden: true },
  button({ id: 'back', 'aria-label': 'Back to personas' }, icon(ChevronLeftIcon), 'Owner'),
  h('div', { className: 'option' },
    button({ 'data-pick': 'paid', 'aria-pressed': true }, 'Up to date', icon(CheckIcon))),
  h('div', { className: 'option' },
    button({ 'data-pick': 'failed', 'aria-pressed': false }, 'Card declined', icon(CheckIcon))))

const picker = h('div', { className: 'picker' },
  card({ id: 'choices', role: 'group', 'aria-label': 'Choose a persona', variant: 'dark', pad: 'none' }, roles, states),
  button({ id: 'chip', 'aria-label': 'Owner, toggle persona picker', variant: 'dark', 'aria-controls': 'choices', 'aria-expanded': true },
    h('svg', { width: 16, height: 16, 'aria-hidden': true }, h('use', { href: '#mark' })),
    span('current', 'Owner'), span('live'), icon(ChevronDownIcon)))

const demo = card({ id: 'demo', radius: 'xl', pad: 'none', 'data-mode': 'paid' },
  h('div', { className: 'browser-bar' },
    span('dots'), 'localhost:3000/billing',
    button({ id: 'playback', iconOnly: true, 'aria-label': 'Play demo' },
      icon(PlayIcon, 'play'), icon(PauseIcon, 'pause'))),
  card({ className: 'app', variant: 'plain', pad: 'none' }, billing, picker),
  h('span', { className: 'sr-only', role: 'status' }))

const components = {
  demo,
  menu: button({ className: 'menu', 'aria-controls': 'sections', 'aria-expanded': false }, 'Menu'),
  copy: button({ id: 'copy', iconOnly: true, 'aria-label': 'Copy setup commands' },
    icon(CopyIcon, 'copy'), icon(CheckIcon, 'check')),
}

const index = new URL('index.html', site)
let html = await readFile(index, 'utf8')
for (const [name, component] of Object.entries(components)) {
  const start = '<!-- atto:' + name + ' -->'
  const end = '<!-- /atto:' + name + ' -->'
  const before = html.indexOf(start)
  const after = html.indexOf(end)
  if (before < 0 || after < before) throw new Error('Missing Atto slot ' + name)
  html = html.slice(0, before) + start + '\n' + renderToStaticMarkup(component) + '\n' + html.slice(after)
}
await writeFile(index, html)
for (const person of [owner, member]) {
  await copyFile(new URL('gallery/avatars/' + person.src, ui), new URL(person.src, site))
}
await copyFile(new URL('dist/tokens.css', ui), new URL('tokens.css', site))

// Keep only the shared primitives, buttons, pills, cards and avatars used above.
const css = await readFile(new URL('dist/styles.css', ui), 'utf8')
function block(start, end) {
  const i = css.indexOf('\n' + start)
  const j = css.indexOf('\n' + end, i + 1)
  if (i < 0 || j < 0) throw new Error('Check Atto styles for ' + start)
  return css.slice(i, j)
}
await writeFile(new URL('atto.css', site),
  '/* Generated by scripts/render-site-ui.mjs from atto-ui/styles.css. */\n' +
  block('.atto {', '.atto-field,\n.atto-select {') +
  block('.atto-pill {', '.atto-stack .atto-avatar +') +
  block('@media (prefers-reduced-motion: reduce)', '@media (forced-colors: active)'))
