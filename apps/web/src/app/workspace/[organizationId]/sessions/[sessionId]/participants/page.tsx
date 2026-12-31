import { ReservationManagement } from '@/components/workspace/reservation-management';

export default async function SessionParticipantsPage({
  params,
}: {
  params: Promise<{ organizationId: string; sessionId: string }>;
}) {
  const { organizationId, sessionId } = await params;
  return <ReservationManagement organizationId={organizationId} sessionId={sessionId} />;
}
