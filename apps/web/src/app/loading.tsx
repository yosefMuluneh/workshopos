export default function Loading() {
  return (
    <main className="min-h-screen bg-[var(--paper)] px-5 text-[var(--ink)] sm:px-8">
      <div className="mx-auto max-w-[1120px] py-20" aria-label="Loading workshops">
        <div className="h-8 w-36 animate-pulse rounded bg-[var(--paper-deep)]" />
        <div className="mt-14 h-12 w-80 max-w-full animate-pulse rounded-lg bg-[var(--paper-deep)]" />
        <div className="mt-4 h-5 w-56 animate-pulse rounded bg-[var(--paper-deep)]" />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              className="flex min-h-[300px] flex-col rounded-2xl border border-[var(--line)] bg-[var(--white)] p-6"
              key={index}
            >
              <span className="h-4 w-20 animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-20 h-7 w-3/4 animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-3 h-4 w-full animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-2 h-4 w-2/3 animate-pulse rounded bg-[var(--paper-deep)]" />
              <span className="mt-auto h-px w-full bg-[var(--line)]" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
