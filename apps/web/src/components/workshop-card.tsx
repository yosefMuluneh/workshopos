import Link from 'next/link';

import type { PublicWorkshopCard } from '@workshopos/contracts';

type WorkshopCardProps = {
  workshop: PublicWorkshopCard;
  className?: string;
  index?: number;
};

const dateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function WorkshopCard({ workshop, className, index = 0 }: WorkshopCardProps) {
  const nextSession = workshop.upcomingSessions[0];
  const dateLabel = nextSession
    ? dateFormatter.format(new Date(nextSession.startsAt))
    : 'Dates to be announced';

  return (
    <article className={['workshop-card', className].filter(Boolean).join(' ')}>
      <div className="workshop-card__topline">
        <span className="workshop-card__index">{String(index + 1).padStart(2, '0')}</span>
        {workshop.category ? (
          <span className="category-tag">{workshop.category.name}</span>
        ) : (
          <span className="category-tag category-tag--muted">Workshop</span>
        )}
      </div>

      <div className="workshop-card__body">
        <p className="workshop-card__organization">{workshop.organization.name}</p>
        <h3 className="workshop-card__title">
          <Link href={'/workshops/' + workshop.organization.slug + '/' + workshop.slug}>
            {workshop.title}
          </Link>
        </h3>
        <p className="workshop-card__summary">
          {workshop.summary ||
            'A practical, hands-on experience. Explore the details to learn more.'}
        </p>
      </div>

      <div className="workshop-card__footer">
        <span className="workshop-card__date">
          <span className="workshop-card__date-mark" aria-hidden="true" />
          {dateLabel}
        </span>
        <Link
          className="workshop-card__link"
          href={'/workshops/' + workshop.organization.slug + '/' + workshop.slug}
          aria-label={'Explore ' + workshop.title}
        >
          <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </article>
  );
}
