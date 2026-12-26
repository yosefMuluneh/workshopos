export default function Loading() {
  return (
    <main className="site-shell">
      <div className="site-container">
        <div className="site-header" aria-hidden="true" />
        <section className="discovery" aria-label="Loading workshops">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Just a moment</p>
              <h2>
                Finding your <em>next thing.</em>
              </h2>
            </div>
          </div>
          <div className="workshop-grid loading-grid">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="workshop-card loading-card" key={index}>
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
