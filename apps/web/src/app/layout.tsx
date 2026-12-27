import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { AuthProvider } from '@/components/auth-provider';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'WorkshopOS — Learn something real',
    template: '%s | WorkshopOS',
  },
  description:
    'Find thoughtful, hands-on workshops. Meet people who make things, learn practical skills, and leave with something new.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
