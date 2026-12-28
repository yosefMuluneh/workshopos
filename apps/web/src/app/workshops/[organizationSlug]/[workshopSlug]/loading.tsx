export default function WorkshopLoading() {
  return (
    <main className="min-h-screen bg-[var(--paper)] px-5 sm:px-8">
      <div className="mx-auto max-w-[1120px] py-12" aria-label="Loading workshop details">
        <span className="block h-4 w-32 animate-pulse rounded bg-[var(--paper-deep)]" />
        <span className="mt-16 block h-16 w-3/4 max-w-3xl animate-pulse rounded-lg bg-[var(--paper-deep)]" />
        <span className="mt-5 block h-5 w-1/2 max-w-xl animate-pulse rounded bg-[var(--paper-deep)]" />
        <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <span className="block h-8 w-44 animate-pulse rounded bg-[var(--paper-deep)]" />
            <span className="block h-4 w-full animate-pulse rounded bg-[var(--paper-deep)]" />
            <span className="block h-4 w-5/6 animate-pulse rounded bg-[var(--paper-deep)]" />
            <span className="block h-4 w-4/6 animate-pulse rounded bg-[var(--paper-deep)]" />
          </div>
          <aside className="hidden min-h-64 rounded-2xl border border-[var(--line)] bg-[var(--white)] p-7 lg:block">
            <span className="block h-4 w-28 animate-pulse rounded bg-[var(--paper-deep)]" />
            <span className="mt-8 block h-8 w-3/4 animate-pulse rounded bg-[var(--paper-deep)]" />
            <span className="mt-4 block h-4 w-full animate-pulse rounded bg-[var(--paper-deep)]" />
          </aside>
        </div>
      </div>
    </main>
  );
}
