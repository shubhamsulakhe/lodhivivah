import type { Metadata } from 'next'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import KundliMilanClient from '@/components/KundliMilanClient'
import { SITE_URL } from '@/lib/seoConfig'

export const metadata: Metadata = {
  title: 'Free 36-Gun Kundli & Gotra Milan Calculator — Vedic Ashtakoot Match',
  description:
    'Check accurate Sidereal Vedic 36-Gun Ashtakoot Kundli compatibility & Gotra safety free online — includes Bhakoot/Nadi Parihar exceptions and downloadable PNG scorecard.',
  keywords: [
    '36 Gun Kundli Milan Free',
    'Ashtakoot Guna Milan Calculator',
    'Kundli Match by Date of Birth and Time',
    'Name se Kundli Milan',
    'Gotra Check Marriage Compatibility',
    'कुंडली मिलान मुफ्त 36 गुण',
  ],
  alternates: { canonical: `${SITE_URL}/kundli-milan` },
  openGraph: {
    title: 'Free 36-Gun Kundli & Gotra Milan | Wedly',
    description: 'Accurate Vedic Ashtakoot 36-Gun score + Gotra safety + shareable PNG card.',
    url: `${SITE_URL}/kundli-milan`,
    images: [{ url: `${SITE_URL}/android-chrome-512x512.png`, width: 512, height: 512 }],
  },
}

const KUNDLI_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Wedly 36-Gun Ashtakoot Kundli Milan Calculator',
  url: `${SITE_URL}/kundli-milan`,
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'All',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
}

export default function KundliMilanPage() {
  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(KUNDLI_JSON_LD) }}
      />
      <Navbar />
      <KundliMilanClient />

      {/* Concise SEO FAQ Cards */}
      <section className="max-w-5xl mx-auto px-4 sm:px-8 pb-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              q: 'How accurate is Wedly 36-Gun Milan?',
              a: 'Wedly calculates true Sidereal (Lahiri Ayanamsa) Moon longitude from birth date & time to derive exact Janma Rashi, Nakshatra, Pada, and all 8 Ashtakoot scores including Nadi & Bhakoot Parihar exceptions.',
            },
            {
              q: 'What if exact birth time is missing?',
              a: 'When birth time is unknown, Wedly computes noon Drik precision and warns if the Moon crossed a Nakshatra boundary that day — or lets you match using traditional Avakahada Name Rashi.',
            },
            {
              q: 'How many Guns are good for marriage?',
              a: '18+ Gun out of 36 is traditionally considered compatible, 24+ is Shreshtha (strong), and 28+ is Uttam, along with checking distinct family Gotras.',
            },
          ].map(item => (
            <div key={item.q} className="bg-white border border-orange-100 rounded-2xl p-5">
              <h2 className="font-bold text-sm text-[#431407] mb-1.5">{item.q}</h2>
              <p className="text-xs text-stone-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  )
}
