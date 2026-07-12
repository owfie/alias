'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

function readCookie(name: string): string | null {
  const match = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(document.cookie)
  return match ? decodeURIComponent(match[1]!) : null
}

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000`
}

const PAGES = [
  ['/', 'light'],
  ['/dark', 'dark'],
  ['/hostile', 'hostile'],
] as const

/**
 * Host-page control strip. Every knob is a cookie the alias route handler
 * reads server-side (the overlay gets all its data from GET /state, so
 * changing what the server serves is the only honest way to change the
 * overlay). Reload after writing so the overlay refetches.
 */
export function LabControls() {
  const pathname = usePathname()
  const [values, setValues] = useState({ set: 'twelve', latency: '0', fail: '0', env: 'local' })

  useEffect(() => {
    setValues({
      set: readCookie('lab-set') ?? 'twelve',
      latency: readCookie('lab-latency') ?? '0',
      fail: readCookie('lab-fail') ?? '0',
      env: readCookie('lab-env') ?? 'local',
    })
  }, [])

  const apply = (name: string, value: string) => {
    writeCookie(name, value)
    window.location.reload()
  }

  return (
    <div className="lab-controls" data-lab-controls="">
      <label>
        cast
        <select value={values.set} onChange={(e) => apply('lab-set', e.target.value)}>
          <option value="three">3 personas</option>
          <option value="twelve">12 · grouped</option>
          <option value="flat">12 · flat</option>
          <option value="forty">40 personas</option>
          <option value="long">long labels</option>
        </select>
      </label>
      <label>
        latency
        <select value={values.latency} onChange={(e) => apply('lab-latency', e.target.value)}>
          <option value="0">none</option>
          <option value="800">800 ms</option>
          <option value="3000">3 s</option>
        </select>
      </label>
      <label>
        switch
        <select value={values.fail} onChange={(e) => apply('lab-fail', e.target.value)}>
          <option value="0">succeeds</option>
          <option value="1">fails</option>
        </select>
      </label>
      <label>
        env
        <select value={values.env} onChange={(e) => apply('lab-env', e.target.value)}>
          <option value="local">local</option>
          <option value="staging">Backlot</option>
        </select>
      </label>
      <nav>
        {PAGES.map(([href, name]) => (
          <a key={href} href={href} data-current={pathname === href}>
            {name}
          </a>
        ))}
      </nav>
    </div>
  )
}
