import type { MetadataRoute } from 'next';

const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['', '/features', '/nutrition', '/fitness', '/ramadan', '/pricing', '/about', '/contact', '/privacy', '/terms', '/health-disclaimer'];
  const now = new Date();
  return routes.map((route) => ({
    url: `${base}${route}`,
    lastModified: now,
    changeFrequency: route === '' ? 'weekly' : 'monthly',
    priority: route === '' ? 1 : route === '/pricing' || route === '/features' ? 0.8 : 0.6,
  }));
}
