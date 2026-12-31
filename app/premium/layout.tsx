import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Silver & Gold Matrimony Plans — Starting ₹199',
  description:
    'Affordable Indian community matrimony plans starting ₹199. Instant UPI QR upgrade with 24-hour provisional pass and free 7-day Silver trial at 80% profile completion.',
  alternates: { canonical: `${SITE_URL}/premium` },
  openGraph: {
    title: 'Wedly Silver & Gold Plans — Starting ₹199',
    description: 'Zero auto-debit trap. View verified phone numbers, unlimited interests & voice calls.',
    url: `${SITE_URL}/premium`,
  },
}

export default function PremiumLayout({ children }: { children: React.ReactNode }) {
  return children
}
