export default function WorkshopLoading() {
  return (
    <main className="site-shell">
      <div className="site-container">
        <div className="site-header" aria-hidden="true" />
        <div className="detail-loading" aria-label="Loading workshop details">
          <span className="detail-loading__line" />
          <span className="detail-loading__title" />
          <span className="detail-loading__summary" />
          <div className="detail-loading__columns">
            <div>
              <span />
              <span />
              <span />
            </div>
            <aside>
              <span />
              <span />
              <span />
            </aside>
          </div>
        </div>
      </div>
    </main>
  );
}
