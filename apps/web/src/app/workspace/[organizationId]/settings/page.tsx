import { OrganizationSettings } from '@/components/workspace/organization-settings';

export default async function OrganizationSettingsPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <OrganizationSettings organizationId={organizationId} />;
}
