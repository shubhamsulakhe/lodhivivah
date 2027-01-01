import { MetadataRoute } from 'next'
import { SAMAJ_LANDING_PAGES, SITE_URL } from '@/lib/seo'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()

  const staticRoutes: { path: string; priority: number; freq: 'daily' | 'weekly' | 'monthly' }[] = [
    { path: '/', priority: 1.0, freq: 'daily' },
    { path: '/kundli-milan', priority: 0.95, freq: 'weekly' },
    { path: '/biodata-maker', priority: 0.95, freq: 'weekly' },
    { path: '/events', priority: 0.9, freq: 'daily' },
    { path: '/samaj', priority: 0.9, freq: 'weekly' },
    { path: '/assistant', priority: 0.85, freq: 'weekly' },
    { path: '/premium', priority: 0.8, freq: 'weekly' },
    { path: '/about', priority: 0.6, freq: 'monthly' },
    { path: '/help', priority: 0.6, freq: 'monthly' },
    { path: '/contact', priority: 0.5, freq: 'monthly' },
    { path: '/privacy', priority: 0.4, freq: 'monthly' },
    { path: '/terms', priority: 0.4, freq: 'monthly' },
  ]

  return [
    ...staticRoutes.map(r => ({
      url: `${SITE_URL}${r.path}`,
      lastModified: now,
      changeFrequency: r.freq,
      priority: r.priority,
    })),
    ...SAMAJ_LANDING_PAGES.map(s => ({
      url: `${SITE_URL}/samaj/${s.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
  ]
}
