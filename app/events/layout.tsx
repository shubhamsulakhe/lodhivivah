import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Samaj Parichay Sammelan 2026 — Online Registration & Digital Patrika',
  description:
    'Register online without login for community Yuvak-Yuvati Parichay Sammelans on Wedly. Organizers can host free Samaj Sammelan forms with automated PDF Patrika export.',
  alternates: { canonical: `${SITE_URL}/events` },
  openGraph: {
    title: 'Samaj Parichay Sammelan Registration | Wedly',
    description: 'Free online registration & digital Patrika for Indian Samaj Parichay Sammelans.',
    url: `${SITE_URL}/events`,
  },
}

export default function EventsLayout({ children }: { children: React.ReactNode }) {
  return children
}
