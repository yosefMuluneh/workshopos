export default function AccountLoading() {
  return (
    <main className="min-h-screen bg-[var(--paper)] px-5 sm:px-8">
      <div className="mx-auto max-w-[1120px] py-16" aria-label="Loading account">
        <span className="block h-5 w-40 animate-pulse rounded bg-[var(--paper-deep)]" />
        <span className="mt-5 block h-12 w-96 max-w-full animate-pulse rounded-lg bg-[var(--paper-deep)]" />
        <span className="mt-3 block h-4 w-56 animate-pulse rounded bg-[var(--paper-deep)]" />
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          {[0, 1].map((item) => (
            <div
              className="min-h-64 rounded-2xl border border-[var(--line)] bg-[var(--white)] p-7"
              key={item}
            >
              <span className="block h-4 w-28 animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-8 block h-7 w-2/3 animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-10 block h-4 w-full animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-3 block h-4 w-3/4 animate-pulse rounded bg-[var(--paper-deep)]" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
