import type { Metadata } from 'next'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import BiodataMakerClient from '@/components/BiodataMakerClient'
import { SITE_URL } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Free WhatsApp Biodata Card Maker (PNG) — Create Marriage Biodata in 10s',
  description:
    'Convert plain Hindi or English WhatsApp marriage biodata text into a crisp shareable PNG card in 10 seconds — zero login required. Includes privacy toggle & auto-fill to Wedly.',
  keywords: [
    'WhatsApp Biodata Maker',
    'Marriage Biodata Card PNG Free',
    'Lodhi Samaj Biodata Format',
    'Shadi Biodata Card Maker Hindi',
    'Wedly Biodata Converter',
  ],
  alternates: { canonical: `${SITE_URL}/biodata-maker` },
  openGraph: {
    title: '10-Second Free WhatsApp Biodata Card Maker | Wedly',
    description: 'Paste WhatsApp text -> get a crisp shareable marriage biodata PNG card instantly free.',
    url: `${SITE_URL}/biodata-maker`,
    images: [{ url: `${SITE_URL}/android-chrome-512x512.png`, width: 512, height: 512 }],
  },
}

const TOOL_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Wedly WhatsApp Biodata Card Maker',
  url: `${SITE_URL}/biodata-maker`,
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'All',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'INR',
  },
}

export default function BiodataMakerPage() {
  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(TOOL_SCHEMA) }}
      />
      <Navbar />
      <BiodataMakerClient />
      <Footer />
    </div>
  )
}
