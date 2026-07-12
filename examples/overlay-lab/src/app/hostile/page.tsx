export default function HostileHostPage() {
  return (
    <main className="lab-page hostile-zone">
      {/* Deliberately vicious global CSS. The shadow root must shrug all of it
          off. Ancestor transforms/filters are applied to content containers,
          not <body> — a transformed ancestor would legitimately re-anchor
          position:fixed, which is CSS working as specified, not a leak. */}
      <style>{`
        .hostile-zone * {
          margin: 4px !important;
          padding: 6px !important;
          font-family: "Comic Sans MS", "Chalkboard SE", cursive !important;
          font-size: 19px !important;
          line-height: 2.2 !important;
          color: #c40000 !important;
          background: #fffb00 !important;
          border: 3px dotted magenta !important;
          border-radius: 0 !important;
          box-shadow: 0 0 0 4px #00c4ff !important;
          text-transform: uppercase !important;
          letter-spacing: 3px !important;
        }
        button, [role="button"], input, dialog {
          all: revert !important;
          filter: invert(1) hue-rotate(90deg) !important;
        }
        .stacking-trap {
          transform: rotate(-1.5deg) scale(1.02);
          filter: saturate(1.4);
          position: relative;
          z-index: 2147483647;
          isolation: isolate;
        }
      `}</style>
      <h1>Hostile host page</h1>
      <p>
        Universal selectors, !important everything, revert rules, a z-index at
        the integer ceiling, and a transformed high-z stacking trap below. The
        overlay must render pixel-identical to the light page.
      </p>
      <div className="stacking-trap">
        <section className="lab-card">
          <h2>Stacking trap</h2>
          <p>transform + filter + isolation + max z-index.</p>
        </section>
      </div>
      <section className="lab-card">
        <h2>Comic Sans zone</h2>
        <p>If the overlay ever looks like this, the shadow boundary is broken.</p>
      </section>
    </main>
  )
}
