import type { Metadata } from 'next';

import { InvitationAcceptance } from '@/components/invitation-acceptance';

export const metadata: Metadata = {
  title: 'Accept organization invitation',
  description: 'Sign in and accept your WorkshopOS organization invitation.',
};

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <InvitationAcceptance token={token ?? ''} />;
}
