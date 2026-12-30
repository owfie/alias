const one = selector => document.querySelector(selector)
const nav = [...document.querySelectorAll('nav a')]
const menu = one('.menu')

function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open))
  menu.textContent = open ? 'Close' : 'Menu'
}
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true'
  toggleMenu(open)
  if (open) nav[0].focus()
})
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) toggleMenu(false)
})

function markSection() {
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
  const target = nav.find(a => a.hash === location.hash)
  const current = atEnd ? (target && one(target.hash).getBoundingClientRect().top >= 0 ? target : nav.at(-1))
    : nav.findLast(a => one(a.hash).getBoundingClientRect().top <= 130)
  for (const a of nav) {
    if (a === (current || nav[0])) a.setAttribute('aria-current', 'location')
    else a.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', markSection, { passive: true })
window.addEventListener('hashchange', markSection)
markSection()

const demo = one('#demo')
const chip = one('#chip')
const choices = one('#choices')
const roles = one('#roles')
const scenarios = one('#scenarios')
const playback = one('#playback')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const picks = [...choices.querySelectorAll('[data-pick]')]
let playing = !reducedMotion.matches
let visible = false
let timer

function select(mode) {
  const member = mode === 'member'
  const role = member ? 'Member' : 'Owner'
  demo.dataset.mode = mode
  one('[data-account=Owner]').hidden = member
  one('[data-account=Member]').hidden = !member
  one('#invoices').hidden = member
  one('#locked').hidden = !member
  one('.current').textContent = role
  chip.setAttribute('aria-label', role + ', toggle persona picker')
  for (const pick of picks) {
    const value = pick.dataset.pick
    pick.setAttribute('aria-pressed', String(value === mode || value === 'owner' && !member))
  }
  if (!playing) {
    one('#demo [role=status]').textContent = member ? 'Member. Invoices hidden.'
      : mode === 'paid' ? 'Owner. Both invoices paid.' : 'Owner. November payment failed.'
  }
}

function showPicker(open, stateStep = false) {
  choices.hidden = !open
  chip.setAttribute('aria-expanded', String(open))
  roles.hidden = stateStep
  scenarios.hidden = !stateStep
}

// Walk through the two accounts while the example is on screen. Taking
// control of the picker stops playback until the visitor starts it again.
function schedule() {
  clearTimeout(timer)
  if (!playing || !visible || document.hidden) return
  timer = setTimeout(() => {
    select(demo.dataset.mode === 'member' ? 'paid' : 'member')
    schedule()
  }, 4500)
}
function setPlaying(value) {
  playing = value
  playback.classList.toggle('playing', playing)
  playback.setAttribute('aria-label', playing ? 'Pause demo' : 'Play demo')
  if (playing) showPicker(true)
  schedule()
}
new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= .5
  schedule()
}, { threshold: .5 }).observe(demo)
document.addEventListener('visibilitychange', schedule)
reducedMotion.addEventListener('change', () => setPlaying(false))
setPlaying(playing)
playback.addEventListener('click', () => setPlaying(!playing))
one('.picker').addEventListener('focusin', () => setPlaying(false))
one('.picker').addEventListener('pointerdown', () => setPlaying(false))

function openRoles() {
  setPlaying(false)
  showPicker(true)
  roles.querySelector('[aria-pressed=true]').focus({ preventScroll: true })
}
chip.addEventListener('click', () => {
  if (choices.hidden) openRoles()
  else showPicker(false)
})
one('a[href="#demo"]').addEventListener('click', () => {
  openRoles()
  one('#states').focus({ preventScroll: true })
})
one('#states').addEventListener('click', () => {
  showPicker(true, true)
  const selected = scenarios.querySelector('[aria-pressed=true]') || one('[data-pick=paid]')
  selected.focus({ preventScroll: true })
})
one('#back').addEventListener('click', openRoles)
for (const pick of picks) {
  pick.addEventListener('click', () => {
    const next = pick.dataset.pick
    const mode = next === 'owner' ? (demo.dataset.mode === 'failed' ? 'failed' : 'paid') : next
    select(mode)
    if (!scenarios.hidden) openRoles()
  })
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false)
    menu.focus()
  } else if (event.key === 'Escape' && choices.contains(event.target)) {
    if (!scenarios.hidden) return openRoles()
    showPicker(false)
    chip.focus()
  } else if (event.shiftKey && (event.metaKey || event.ctrlKey) && event.code === 'KeyA') {
    event.preventDefault()
    openRoles()
    demo.scrollIntoView({ block: 'nearest' })
  } else if (choices.contains(event.target) && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
    event.preventDefault()
    const list = [...(roles.hidden ? scenarios : roles).querySelectorAll('button')]
    const delta = event.key === 'ArrowDown' ? 1 : -1
    list[(list.indexOf(event.target) + delta + list.length) % list.length].focus()
  }
})

const copy = one('#copy')
let noticeTimer
copy.addEventListener('click', async () => {
  const setup = one('#setup')
  const notice = one('.notice')
  try {
    await navigator.clipboard.writeText(setup.textContent)
    notice.textContent = 'Commands copied'
    copy.classList.add('copied')
  } catch {
    window.getSelection().selectAllChildren(setup)
    notice.textContent = 'Commands selected. Use your device’s Copy command.'
  }
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.textContent = ''
    copy.classList.remove('copied')
  }, 2200)
})
