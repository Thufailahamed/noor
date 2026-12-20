import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: {
    default: 'Sunnah Fit Admin',
    template: '%s · Sunnah Fit Admin',
  },
  description: 'Sunnah Fit by SynapX — internal operations dashboard (Phase 1 demonstration data).',
  robots: { index: false, follow: false },
};

const themeScript = `(function(){try{var stored=localStorage.getItem('sf-admin-theme');var dark=stored?stored==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(dark)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
