export default function AccountLoading() {
  return (
    <main className="site-shell">
      <div className="site-container">
        <div className="site-header" aria-hidden="true" />
        <section className="account-dashboard" aria-label="Loading account">
          <div className="account-loading">
            <span />
            <span />
            <span />
          </div>
          <div className="account-overview__grid">
            <div className="account-overview__card">
              <div className="account-loading">
                <span />
                <span />
              </div>
            </div>
            <div className="account-overview__card">
              <div className="account-loading">
                <span />
                <span />
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
