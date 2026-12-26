import type { Metadata } from 'next';

import { AccountExperience } from '@/components/account-experience';

export const metadata: Metadata = {
  title: 'Your account',
  description: 'Sign in to manage your WorkshopOS reservations.',
};

export default function AccountPage() {
  return <AccountExperience />;
}
