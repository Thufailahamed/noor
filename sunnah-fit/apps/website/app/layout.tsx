import type { Metadata } from 'next';
import './globals.css';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Sunnah Fit — Faith-aligned fitness, built around your life',
    template: '%s · Sunnah Fit',
  },
  description:
    'Sunnah Fit by SynapX combines personalized fitness, halal nutrition, Ramadan support, prayer-aware scheduling and AI coaching for Muslims worldwide. Phase 1 preview — honest about what is live and what is coming next.',
  applicationName: 'Sunnah Fit',
  keywords: ['Sunnah Fit', 'Muslim fitness app', 'halal nutrition', 'Ramadan fitness', 'AI fitness coach', 'SynapX'],
  authors: [{ name: 'SynapX' }],
  openGraph: {
    type: 'website',
    siteName: 'Sunnah Fit',
    title: 'Sunnah Fit — Faith-aligned fitness, built around your life',
    description:
      'Personalized workouts, halal nutrition and smarter fasting, designed around your lifestyle. Phase 1 preview by SynapX.',
    url: siteUrl,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Sunnah Fit by SynapX' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sunnah Fit — Faith-aligned fitness, built around your life',
    description: 'Personalized workouts, halal nutrition and smarter fasting, designed around your lifestyle.',
    images: ['/og.png'],
  },
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg text-ink antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#102019]">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
