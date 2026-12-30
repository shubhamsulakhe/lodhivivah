import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Toaster } from 'react-hot-toast'
import IncomingCallBanner from '@/components/IncomingCallBanner'
import { LanguageProvider } from '@/components/LanguageProvider'
import PwaManager from '@/components/PwaManager'
import MobileBottomNav from '@/components/MobileBottomNav'
import { PresenceProvider } from '@/components/PresenceProvider'
import WedlyAiWidget from '@/components/WedlyAiWidget'

export const viewport: Viewport = {
  themeColor: '#ea580c',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  title: { default: 'Wedly — Find Your Forever', template: '%s | Wedly' },
  description: 'India’s trusted community matrimony app. Verified profiles, live chat, voice calls & samaj events.',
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
    title:       'Wedly — Find Your Forever',
    description: 'Find your perfect match on Wedly',
    url:         'https://www.wedly.co.in',
    siteName:    'Wedly',
    images: [{
      url:    'https://www.wedly.co.in/android-chrome-512x512.png',
      width:  512,
      height: 512,
    }],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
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
