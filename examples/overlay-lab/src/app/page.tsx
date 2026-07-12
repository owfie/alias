export default function LightHostPage() {
  return (
    <main className="lab-page">
      <h1>Light host page</h1>
      <p className="lede">
        A polite, neutral host. The overlay chip sits bottom-right; ⌘⇧A (or
        Ctrl⇧A) opens the panel. Use the strip bottom-left to change what the
        server serves.
      </p>
      {['Dailies', 'Call sheets', 'Continuity', 'Coverage'].map((title) => (
        <section className="lab-card" key={title}>
          <h2>{title}</h2>
          <p>
            Placeholder host content — enough text to judge the overlay against
            a realistic page, nothing more.
          </p>
        </section>
      ))}
    </main>
  )
}
