import type { ReactNode } from 'react';

import { WorkspaceShell } from '@/components/workspace/workspace-shell';
import { SiteHeader } from '@/components/site-header';

export default async function OrganizationWorkspaceLayout({
  children,
  params,
}: Readonly<{
  children: ReactNode;
  params: Promise<{ organizationId: string }>;
}>) {
  const { organizationId } = await params;
  return (
    <>
      <SiteHeader />
      <WorkspaceShell organizationId={organizationId}>{children}</WorkspaceShell>
    </>
  );
}
