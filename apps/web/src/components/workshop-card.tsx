import Link from 'next/link';

import type { PublicWorkshopCard } from '@workshopos/contracts';

import { cn } from '@/lib/cn';

type WorkshopCardProps = {
  workshop: PublicWorkshopCard;
  className?: string;
  index?: number;
};

const dateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function WorkshopCard({ workshop, className, index = 0 }: WorkshopCardProps) {
  const nextSession = workshop.upcomingSessions[0];
  const dateLabel = nextSession
    ? dateFormatter.format(new Date(nextSession.startsAt)) + ' · UTC'
    : 'Dates to be announced';
  const href =
    '/workshops/' +
    encodeURIComponent(workshop.organization.slug) +
    '/' +
    encodeURIComponent(workshop.slug);

  return (
    <Link
      className={cn(
        'group flex min-h-[310px] flex-col rounded-2xl border border-[var(--line)] bg-[var(--white)] p-6 transition duration-200 hover:-translate-y-1 hover:border-[#b6c5b7] hover:shadow-[0_18px_40px_rgba(32,41,35,0.07)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--green)] sm:p-7',
        className,
      )}
      href={href}
      aria-label={'Explore ' + workshop.title}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-[11px] tabular-nums text-[#9aa197]">
          {String(index + 1).padStart(2, '0')}
        </span>
        <span className="rounded-full bg-[#edf1e8] px-3 py-1.5 text-[10px] font-semibold tracking-wide text-[var(--green)]">
          {workshop.category?.name ?? 'Workshop'}
        </span>
      </div>

      <div className="flex-1 py-9">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.13em] text-[var(--muted)]">
          {workshop.organization.name}
        </p>
        <h3 className="max-w-sm text-[25px] font-semibold leading-[1.12] tracking-[-0.055em] text-[var(--ink)] transition-colors group-hover:text-[var(--green)] sm:text-[27px]">
          {workshop.title}
        </h3>
        <p className="mt-3 line-clamp-2 max-w-sm text-[13px] leading-6 text-[var(--muted)]">
          {workshop.summary || 'Explore the workshop details and upcoming sessions.'}
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-[#ecece5] pt-4">
        <span className="inline-flex min-w-0 items-center gap-2 text-[10px] text-[#70796f]">
          <span className="size-1.5 shrink-0 rounded-full border border-[var(--green)]" aria-hidden="true" />
          <span className="truncate">{dateLabel}</span>
        </span>
        <span
          className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--line)] text-sm text-[var(--green)] transition group-hover:border-[var(--green)] group-hover:bg-[var(--green)] group-hover:text-white"
          aria-hidden="true"
        >
          ↗
        </span>
      </div>
    </Link>
  );
}
