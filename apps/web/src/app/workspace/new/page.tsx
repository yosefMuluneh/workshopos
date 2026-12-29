import type { Metadata } from 'next';

import { SiteHeader } from '@/components/site-header';
import { OrganizationCreateForm } from '@/components/workspace/organization-create-form';

export const metadata: Metadata = {
  title: 'Create a workspace',
  description: 'Create an organization workspace on WorkshopOS.',
};

export default function NewWorkspacePage() {
  return (
    <>
      <SiteHeader />
      <OrganizationCreateForm />
    </>
  );
}
