import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Toaster } from 'react-hot-toast'
import IncomingCallBanner from '@/components/IncomingCallBanner'
import { LanguageProvider } from '@/components/LanguageProvider'
import PwaManager from '@/components/PwaManager'
import MobileBottomNav from '@/components/MobileBottomNav'
import { PresenceProvider } from '@/components/PresenceProvider'
import WedlyAiWidget from '@/components/WedlyAiWidget'
import { SITE_URL } from '@/lib/seo'

export const viewport: Viewport = {
  themeColor: '#ea580c',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: {
    canonical: '/',
  },
  title: { default: 'Wedly — Verified Samaj Matrimony, Gotra Check & Parichay Sammelan', template: '%s | Wedly' },
  description:
    'India’s trusted community matrimony app for Lodhi Kshatriya, Kurmi, Pawar, Kirar, Yadav & Samaj families. Human-verified profiles, Gotra safety, free WhatsApp biodata card maker & Parichay Sammelans.',
  keywords: [
    'Wedly',
    'Lodhi Matrimony',
    'Lodhi Vivah',
    'Lodhi Samaj Parichay Sammelan',
    'Kurmi Samaj Matrimony',
    'Pawar Samaj Matrimony',
    'Kirar Samaj Vivah',
    'Yadav Samaj Matrimony',
    'WhatsApp Biodata Card Maker',
    'Gotra Matching Matrimony',
    'Free Hindi Matrimony App',
  ],
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Wedly',
  },
  openGraph: {
    title: 'Wedly — Verified Samaj Matrimony & Biodata App',
    description:
      'Human-verified community profiles, Gotra matching, free 10-second WhatsApp biodata card maker & live Samaj Sammelans.',
    url: SITE_URL,
    siteName: 'Wedly',
    type: 'website',
    locale: 'en_IN',
    images: [{
      url: `${SITE_URL}/android-chrome-512x512.png`,
      width: 512,
      height: 512,
      alt: 'Wedly Community Matrimony',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Wedly — Verified Samaj Matrimony & Biodata App',
    description:
      'Create a shareable PNG biodata card in 10s, check Gotra compatibility & register for Samaj Parichay Sammelans free.',
    images: [`${SITE_URL}/android-chrome-512x512.png`],
  },
  verification: {
    google: 'dcqNJV8Sm3u-n7uTugkcWNq6e9RjH1drM7Tctxcqm84',
  },
}

const ORG_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      name: 'Wedly',
      url: SITE_URL,
      logo: `${SITE_URL}/android-chrome-512x512.png`,
      email: 'support@wedly.co.in',
      areaServed: 'IN',
      description:
        'Indian community matrimony platform with verified Samaj profiles, Gotra checks, AI voice matchmaker, free biodata card generator & Parichay Sammelan registration.',
    },
    {
      '@type': 'WebApplication',
      name: 'Wedly — Community Matrimony',
      url: SITE_URL,
      applicationCategory: 'SocialNetworkingApplication',
      operatingSystem: 'All',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
    },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSON_LD) }}
        />
      </head>
      <body>
        <LanguageProvider>
          <PresenceProvider>
            {children}
            <IncomingCallBanner />
            <PwaManager />
            <WedlyAiWidget />
            <MobileBottomNav />
          <Toaster
            position="top-right"
            containerStyle={{ top: 72 }}
            toastOptions={{
              style: {
                background: '#fff',
                color: '#1c1917',
                borderRadius: '16px',
                boxShadow: '0 10px 40px rgba(0,0,0,0.12)',
                padding: '14px 20px',
                fontWeight: '500',
                fontSize: '14px',
                border: '1px solid #fde8d8',
              },
              success: { iconTheme: { primary: '#f97316', secondary: '#fff' } },
              error: { iconTheme: { primary: '#e11d48', secondary: '#fff' } },
            }}
          />
          </PresenceProvider>
        </LanguageProvider>
      </body>
    </html>
  )
}
