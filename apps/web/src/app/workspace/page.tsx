import type { Metadata } from 'next';

import { OrganizationSelector } from '@/components/workspace/organization-selector';

export const metadata: Metadata = {
  title: 'Your workspaces',
  description: 'Choose an organization workspace to manage.',
};

export default function WorkspacePage() {
  return <OrganizationSelector />;
}
