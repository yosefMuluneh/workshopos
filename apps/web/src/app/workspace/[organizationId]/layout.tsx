import type { ReactNode } from 'react';

import { WorkspaceShell } from '@/components/workspace/workspace-shell';

export default async function OrganizationWorkspaceLayout({
  children,
  params,
}: Readonly<{
  children: ReactNode;
  params: Promise<{ organizationId: string }>;
}>) {
  const { organizationId } = await params;
  return <WorkspaceShell organizationId={organizationId}>{children}</WorkspaceShell>;
}
