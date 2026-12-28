import { WorkspaceCollectionPage } from '@/components/workspace/workspace-collection-page';

export default async function Page({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <WorkspaceCollectionPage organizationId={organizationId} kind="reservations" />;
}
