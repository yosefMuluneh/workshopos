import { TeamManagement } from '@/components/workspace/team-management';

export default async function TeamPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <TeamManagement organizationId={organizationId} />;
}
