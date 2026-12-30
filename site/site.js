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
  const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
  const current = bottom ? nav.at(-1) : nav.findLast(a => one(a.hash).getBoundingClientRect().top <= 130)
  for (const a of nav) {
    if (a === (current || nav[0])) a.setAttribute('aria-current', 'location')
    else a.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', markSection, { passive: true })
markSection()

const roles = {
  owner: ['Owner', [0, 1, 2], 'You can manage all projects.', 'Switch to Guest to see which projects disappear.'],
  member: ['Member', [0, 1], 'You can edit team projects.', 'The private hiring plan is hidden from members.'],
  guest: ['Guest', [1], 'You can view shared projects.', 'Guests can only see the shared website project.'],
  self: ['You', [0], 'You can edit your own project.', 'Back in your own session. Pick another test user.'],
}

const chip = one('.chip')
const choices = one('#choices')
const buttons = [...choices.querySelectorAll('button')]
const narrow = matchMedia('(max-width: 570px)')
function togglePicker(open) {
  choices.hidden = !open
  chip.setAttribute('aria-expanded', String(open))
}
function selectRole(role) {
  const [name, projects, access, hint] = roles[role]
  one('#active').textContent = name
  one('#active').toggleAttribute('data-self', role === 'self')
  one('#total').textContent = projects.length
  one('#access').textContent = access
  one('#hint').textContent = hint
  buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.role === role)))
  const list = one('#project-list')
  list.classList.remove('changed')
  Array.from(list.children).forEach((li, index) => { li.hidden = !projects.includes(index) })
  requestAnimationFrame(() => list.classList.add('changed'))
  if (narrow.matches) {
    togglePicker(false)
    chip.focus({ preventScroll: true })
  }
}

togglePicker(!narrow.matches)
narrow.addEventListener('change', () => togglePicker(!narrow.matches))
buttons.forEach(b => b.addEventListener('click', () => selectRole(b.dataset.role)))
chip.addEventListener('click', () => {
  togglePicker(choices.hidden)
  if (!choices.hidden) choices.querySelector('[aria-pressed=true]').focus({ preventScroll: true })
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false)
    menu.focus()
  } else if (e.key === 'Escape' && one('.picker').contains(e.target)) {
    togglePicker(false)
    chip.focus()
  } else if (e.shiftKey && (e.metaKey || e.ctrlKey) && e.code === 'KeyA') {
    e.preventDefault()
    togglePicker(true)
    choices.querySelector('[aria-pressed=true]').focus()
  } else if (choices.contains(e.target) && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault()
    const delta = e.key === 'ArrowDown' ? 1 : -1
    buttons[(buttons.indexOf(e.target) + delta + buttons.length) % buttons.length].focus()
  }
})

let timeout
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const code = document.getElementById(button.dataset.copy)
    const notice = one('.notice')
    try {
      await navigator.clipboard.writeText(code.textContent)
      notice.textContent = 'Copied to clipboard'
      button.querySelector('use').setAttribute('href', '#tick')
      setTimeout(() => button.querySelector('use').setAttribute('href', '#copy'), 1800)
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(range)
      notice.textContent = 'Text selected. Use your device’s Copy command.'
    }
    clearTimeout(timeout)
    timeout = setTimeout(() => { notice.textContent = '' }, 2400)
  })
}
