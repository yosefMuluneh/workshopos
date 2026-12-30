import type { Metadata } from 'next';

import { AccountExperience } from '@/components/account-experience';

export const metadata: Metadata = {
  title: 'Your account',
  description: 'Your WorkshopOS account and learning overview.',
};

type AccountPageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const params = await searchParams;
  const candidate = params.next;
  const returnTo =
    candidate && candidate.startsWith('/') && !candidate.startsWith('//')
      ? candidate
      : undefined;

  return returnTo ? (
    <AccountExperience returnTo={returnTo} />
  ) : (
    <AccountExperience />
  );
}
