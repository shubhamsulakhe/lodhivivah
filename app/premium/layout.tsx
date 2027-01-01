import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/seo'
import { ACTIVE_PROMO, PLAN_PRICING } from '@/lib/pricing'

export const metadata: Metadata = {
  title: ACTIVE_PROMO.active
    ? `New Year Offer: Up to 80% OFF — Silver ₹${PLAN_PRICING.silver[1]} & Gold ₹${PLAN_PRICING.gold[1]}`
    : `Silver & Gold Matrimony Plans — Starting ₹${PLAN_PRICING.silver[1]}`,
  description: `Affordable Indian community matrimony plans starting ₹${PLAN_PRICING.silver[1]}${ACTIVE_PROMO.active ? ' (New Year Special up to 80% OFF)' : ''}. Instant UPI QR upgrade with 24-hour provisional pass and free 7-day Silver trial.`,
  alternates: { canonical: `${SITE_URL}/premium` },
  openGraph: {
    title: `Wedly Plans — Starting ₹${PLAN_PRICING.silver[1]}${ACTIVE_PROMO.active ? ' (Up to 80% OFF)' : ''}`,
    description: 'Zero auto-debit trap. View verified phone numbers, unlimited interests & voice calls.',
    url: `${SITE_URL}/premium`,
  },
}

export default function PremiumLayout({ children }: { children: React.ReactNode }) {
  return children
}
