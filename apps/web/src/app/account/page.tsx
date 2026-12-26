import type { Metadata } from 'next';

import { AccountExperience } from '@/components/account-experience';

export const metadata: Metadata = {
  title: 'Your account',
  description: 'Your WorkshopOS account and learning overview.',
};

export default function AccountPage() {
  return <AccountExperience />;
}
