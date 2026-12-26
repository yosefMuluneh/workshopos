import type { ReactNode } from 'react';

import { AuthProvider } from '@/components/auth-provider';

export default function AccountLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AuthProvider>{children}</AuthProvider>;
}
