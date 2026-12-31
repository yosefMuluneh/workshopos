import { VenueManagement } from '@/components/workspace/venue-management';

export default async function VenuesPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <VenueManagement organizationId={organizationId} />;
}
