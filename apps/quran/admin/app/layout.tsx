import { light } from '@noor/design-system';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'NOOR Admin', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: light.background, color: light.text, fontFamily: 'system-ui, sans-serif' }}>
        {children}
      </body>
    </html>
  );
}
