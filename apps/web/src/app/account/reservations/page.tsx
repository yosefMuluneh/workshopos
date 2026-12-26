import type { Metadata } from 'next';

import { AccountExperience } from '@/components/account-experience';

export const metadata: Metadata = {
  title: 'Reservation history',
  description: 'View and manage your WorkshopOS reservation history.',
};

export default function ReservationsPage() {
  return <AccountExperience showReservations />;
}
