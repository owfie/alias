export default function DarkHostPage() {
  return (
    <main className="lab-page">
      {/* Page-scoped global overrides: unmounts with the page. */}
      <style>{`
        body { background: #131312; color: #e8e6df; }
        .lab-card { background: #1b1b1a; border-color: #2e2d2b; }
        .lab-card p, .lab-page p.lede { color: #8f8e88; }
      `}</style>
      <h1>Dark host page</h1>
      <p className="lede">
        The overlay is dark-on-dark here — check chip contrast against the
        page, panel edge definition, and the env badge.
      </p>
      {['Night shoot', 'Color pass', 'Final mix'].map((title) => (
        <section className="lab-card" key={title}>
          <h2>{title}</h2>
          <p>Same placeholder content, hostile lighting.</p>
        </section>
      ))}
    </main>
  )
}
