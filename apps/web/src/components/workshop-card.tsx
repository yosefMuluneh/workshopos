import Link from 'next/link';

import type { PublicWorkshopCard } from '@workshopos/contracts';

import { cn } from '@/lib/cn';

type WorkshopCardProps = {
  workshop: PublicWorkshopCard;
  className?: string;
  index?: number;
};

function formatCardSessionDate(value: string, timezone: string | null) {
  const date = new Date(value);
  try {
    return new Intl.DateTimeFormat('en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: timezone ?? 'UTC',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }
}

function WorkshopArtwork({ index = 0 }: { index?: number }) {
  const variations = [
    { background: '#e8e5d9', clay: '#b76f4d', accent: '#d9b58b' },
    { background: '#dce6dc', clay: '#567a61', accent: '#b8cba9' },
    { background: '#e9e0d6', clay: '#8b6654', accent: '#d5b89a' },
  ] as const;
  const palette = variations[index % variations.length] ?? variations[0];

  return (
    <div
      className="motion-art relative isolate flex h-[190px] items-center justify-center overflow-hidden rounded-[18px] sm:h-[210px]"
      style={{ backgroundColor: palette.background }}
      aria-hidden="true"
    >
      <span className="absolute -right-8 -top-14 size-48 rounded-full border border-black/10" />
      <span className="absolute -bottom-24 -left-10 size-64 rounded-full border border-black/10" />
      <span className="absolute left-6 top-6 font-mono text-[10px] tracking-[0.16em] text-black/45">
        FIELD NOTE / {String(index + 1).padStart(2, '0')}
      </span>
      {index % 3 === 0 ? (
        <svg viewBox="0 0 320 190" className="motion-float relative z-10 h-full w-full" fill="none">
          <ellipse cx="160" cy="157" rx="88" ry="11" fill="#1f2923" opacity=".10" />
          <path
            d="M130 55 C130 75 111 88 112 119 C113 143 130 153 160 153 C190 153 207 143 208 119 C209 88 190 75 190 55 C176 62 144 62 130 55Z"
            fill={palette.clay}
          />
          <path
            d="M130 55 C144 62 176 62 190 55 L186 68 C171 75 149 75 134 68Z"
            fill={palette.accent}
          />
          <path
            d="M132 91 C147 99 173 99 188 91 M126 119 C146 130 174 130 194 119"
            stroke="#fff7e9"
            strokeWidth="3"
            strokeLinecap="round"
            opacity=".6"
          />
          <path d="M111 157 H209" stroke="#1f2923" strokeWidth="1.5" opacity=".35" />
          <circle cx="225" cy="58" r="15" fill={palette.accent} />
          <path
            d="M75 132 C83 118 91 110 101 104"
            stroke="#526e59"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M88 119 C79 110 78 101 82 94 C92 98 96 106 88 119Z" fill="#718b70" />
          <path d="M95 111 C96 99 104 93 113 92 C113 103 107 110 95 111Z" fill="#8da087" />
        </svg>
      ) : index % 3 === 1 ? (
        <svg viewBox="0 0 320 190" className="relative z-10 h-full w-full" fill="none">
          <ellipse cx="160" cy="160" rx="91" ry="10" fill="#1f2923" opacity=".1" />
          <path
            d="M158 145 C156 112 132 89 105 67 M159 125 C170 93 195 75 222 58 M156 108 C150 79 153 55 165 32"
            stroke="#526e59"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M105 68 C77 65 65 44 73 25 C99 25 116 42 105 68Z" fill="#718b70" />
          <path d="M222 58 C224 31 248 19 269 29 C265 53 246 67 222 58Z" fill="#8da087" />
          <path d="M165 33 C145 14 151 -5 172 -13 C188 5 185 23 165 33Z" fill="#a6b49b" />
          <path d="M113 118 C89 105 69 113 65 135 C84 151 105 144 113 118Z" fill="#8da087" />
          <path d="M206 105 C222 85 246 88 256 107 C244 126 222 128 206 105Z" fill="#718b70" />
          <path d="M119 137 L199 137 L188 157 C176 170 142 170 130 157Z" fill={palette.clay} />
          <path
            d="M119 137 C140 145 178 145 199 137"
            stroke={palette.accent}
            strokeWidth="7"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 320 190" className="relative z-10 h-full w-full" fill="none">
          <ellipse cx="160" cy="160" rx="94" ry="10" fill="#1f2923" opacity=".1" />
          <rect
            x="91"
            y="35"
            width="138"
            height="108"
            rx="8"
            fill="#fff7e9"
            stroke="#526e59"
            strokeWidth="2"
          />
          <path d="M108 121 L145 80 L168 101 L194 59 L212 121Z" fill={palette.clay} opacity=".9" />
          <circle cx="185" cy="58" r="12" fill={palette.accent} />
          <path
            d="M113 52 H148 M113 62 H137"
            stroke="#526e59"
            strokeWidth="3"
            strokeLinecap="round"
            opacity=".55"
          />
          <path
            d="M73 148 L126 30 C129 23 139 19 146 23 L157 28 C164 32 167 41 163 48 L105 157Z"
            fill={palette.clay}
          />
          <path d="M126 30 L157 28 C164 32 167 41 163 48 L105 157Z" fill={palette.accent} />
          <path d="M73 148 L65 166 L84 158Z" fill="#526e59" />
          <path d="M91 35 H229" stroke="#526e59" strokeWidth="2" />
        </svg>
      )}
      <span className="absolute bottom-5 right-5 rounded-full border border-black/10 bg-white/45 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#35463a] backdrop-blur-sm">
        Learn by doing
      </span>
    </div>
  );
}

export function WorkshopCard({ workshop, className, index = 0 }: WorkshopCardProps) {
  const nextSession = workshop.upcomingSessions[0];
  const dateLabel = nextSession
    ? formatCardSessionDate(nextSession.startsAt, nextSession.venue?.timezone ?? null) +
      ' · ' +
      (nextSession.venue?.timezone ?? 'UTC')
    : 'Dates to be announced';
  const href =
    '/workshops/' +
    encodeURIComponent(workshop.organization.slug) +
    '/' +
    encodeURIComponent(workshop.slug);

  return (
    <Link
      className={cn(
        'motion-enter motion-card group flex min-w-0 flex-col rounded-[22px] border border-[var(--line)] bg-[var(--white)] p-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--green)]',
        className,
      )}
      href={href}
      style={{ animationDelay: Math.min(index, 8) * 65 + 'ms' }}
      aria-label={'Explore ' + workshop.title}
    >
      <WorkshopArtwork index={index} />
      <div className="flex flex-1 flex-col px-3 pb-3 pt-5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-[var(--muted)]">
            {workshop.organization.name}
          </span>
          <span className="rounded-full bg-[#edf1e8] px-3 py-1.5 text-[10px] font-semibold text-[var(--green)]">
            {workshop.category?.name ?? 'Workshop'}
          </span>
        </div>
        <h3 className="mt-4 text-[23px] font-semibold leading-[1.12] tracking-[-0.055em] text-[var(--ink)] transition-colors group-hover:text-[var(--green)] sm:text-[25px]">
          {workshop.title}
        </h3>
        <p className="mt-2 line-clamp-2 text-[13px] leading-6 text-[var(--muted)]">
          {workshop.summary || 'Explore the workshop details and upcoming sessions.'}
        </p>
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <span className="min-w-0 truncate text-[11px] text-[#70796f]">
            {nextSession?.venue ? nextSession.venue.name + ' · ' : ''}
            {dateLabel}
          </span>
          {nextSession ? (
            <span className="shrink-0 rounded-full bg-[var(--primary-soft)] px-2.5 py-1.5 text-[9px] font-bold text-[var(--primary)]">
              {Math.max(0, nextSession.capacity - nextSession.reservedCount) === 0
                ? 'Fully booked'
                : Math.max(0, nextSession.capacity - nextSession.reservedCount) + ' seats left'}
            </span>
          ) : null}
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--green)] text-base text-white transition group-hover:rotate-45 group-hover:bg-[var(--green-dark)]"
            aria-hidden="true"
          >
            ↗
          </span>
        </div>
      </div>
    </Link>
  );
}
