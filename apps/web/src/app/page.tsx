export default function HomePage() {
  return (
    <main className="page-shell">
      <div className="brand-mark" aria-label="WorkshopOS">
        <span className="brand-icon">W</span>
        <span>WorkshopOS</span>
      </div>

      <section className="hero">
        <p className="eyebrow">A place to learn by doing</p>
        <h1>
          Find your next <span>hands-on</span> experience.
        </h1>
        <p className="hero-copy">
          Discover practical workshops from independent organizations and reserve your place.
        </p>
        <div className="status-note">
          <span className="status-dot" />
          Platform foundation is being prepared.
        </div>
      </section>

      <footer>Discover. Learn. Make.</footer>
    </main>
  );
}
