import { SessionManagement } from '@/components/workspace/session-management';

export default async function SessionsPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <SessionManagement organizationId={organizationId} />;
}
