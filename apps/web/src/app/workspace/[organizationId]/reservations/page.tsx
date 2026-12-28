import { ReservationManagement } from '@/components/workspace/reservation-management';

export default async function ReservationsPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <ReservationManagement organizationId={organizationId} />;
}
