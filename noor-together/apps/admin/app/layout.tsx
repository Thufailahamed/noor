import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '../lib/shell';
import './globals.css';

export const metadata: Metadata = { title: 'NOOR Together Admin', robots: { index: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
