import { WorkshopManagement } from '@/components/workspace/workshop-management';

export default async function WorkshopsPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <WorkshopManagement organizationId={organizationId} />;
}
