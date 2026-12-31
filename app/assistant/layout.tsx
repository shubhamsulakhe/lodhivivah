import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Wedly AI Sahayak — Voice Matrimony Matchmaker & WhatsApp Biodata Tool',
  description:
    'Speak in Hindi or English to find Gotra-compatible verified Samaj matches, or paste a WhatsApp biodata message to auto-fill your matrimony profile in seconds.',
  alternates: { canonical: `${SITE_URL}/assistant` },
  openGraph: {
    title: 'Wedly AI Matchmaker | Wedly',
    description: 'Free AI voice & chat matrimony assistant in Hindi and English.',
    url: `${SITE_URL}/assistant`,
  },
}

export default function AssistantLayout({ children }: { children: React.ReactNode }) {
  return children
}
