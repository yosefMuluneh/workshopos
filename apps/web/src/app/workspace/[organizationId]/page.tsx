import type { Metadata } from 'next';

import { WorkspaceDashboard } from '@/components/workspace/workspace-dashboard';

export const metadata: Metadata = {
  title: 'Organization overview',
  description: 'Organization workspace overview and upcoming sessions.',
};

export default async function OrganizationDashboardPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <WorkspaceDashboard organizationId={organizationId} />;
}
