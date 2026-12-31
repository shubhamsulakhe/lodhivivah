'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Download, Share, X, Smartphone } from 'lucide-react'
import { useLang } from './LanguageProvider'
import { isRunningStandalone } from '@/lib/pushClient'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'wedly_install_dismissed_until'

export default function PwaManager() {
  const pathname = usePathname()
  const { t } = useLang()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showPrompt, setShowPrompt] = useState(false)
  const [isIosTip, setIsIosTip] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [standalone, setStandalone] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // Register service worker for PWA + lock-screen push notifications
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
    }

    const openManual = () => setManualOpen(true)
    window.addEventListener('wedly:open-install', openManual)

    const runningApp = isRunningStandalone()
    setStandalone(runningApp)
    if (runningApp) {
      return () => window.removeEventListener('wedly:open-install', openManual)
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      try {
        const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || 0)
        if (Date.now() < dismissedUntil) return
      } catch {}
      setShowPrompt(true)
    }

    const handleAppInstalled = () => {
      setShowPrompt(false)
      setManualOpen(false)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleAppInstalled)

    // Detect iOS Safari (no beforeinstallprompt support)
    const ua = window.navigator.userAgent
    const isIos = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
    if (isIos && isSafari) {
      setIsIosTip(true)
      try {
        const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || 0)
        if (Date.now() >= dismissedUntil) setShowPrompt(true)
      } catch {
        setShowPrompt(true)
      }
    }

    return () => {
      window.removeEventListener('wedly:open-install', openManual)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  function dismiss() {
    setShowPrompt(false)
    try {
      // Hide for 7 days so users are never nagged repeatedly
      localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000))
    } catch {
      // Ignore storage errors
    }
  }

  async function handleInstall() {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setShowPrompt(false)
    } else {
      dismiss()
    }
    setDeferredPrompt(null)
  }

  // Show floating install card only on desktop home & dashboard so mobile hero stays unobstructed
  const showOnRoute = pathname === '/' || pathname === '/dashboard'
  const showFloating = showPrompt && showOnRoute

  if (!showFloating && !manualOpen) {
    return null
  }

  return (
    <>
      {manualOpen && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setManualOpen(false)}
        >
          <div
            className="bg-white rounded-3xl border border-orange-200 shadow-2xl max-w-sm w-full p-6 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7c2d12] via-[#c2410c] to-[#f97316] flex items-center justify-center flex-shrink-0">
                  <Smartphone className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-black text-[#431407] text-base" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Install Wedly App', 'Wedly मोबाइल ऐप इंस्टॉल करें')}
                  </h3>
                  <p className="text-xs text-stone-500">
                    {t('1-tap launch & phone match notifications', '1-टैप ऐप आइकन और तुरंत नोटिफिकेशन')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {standalone ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs font-bold text-emerald-800">
                ✓ {t('Wedly is already running as an installed app!', 'Wedly ऐप पहले से आपके फोन पर इंस्टॉल है!')}
              </div>
            ) : deferredPrompt ? (
              <button
                type="button"
                onClick={handleInstall}
                className="w-full flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white text-sm font-bold py-3.5 rounded-2xl shadow-md"
              >
                <Download className="w-4 h-4" />
                {t('Install App Now', 'अभी इंस्टॉल करें')}
              </button>
            ) : (
              <div className="bg-[#fffaf6] border border-orange-100 rounded-2xl p-4 space-y-2 text-xs text-stone-700 leading-relaxed">
                {isIosTip ? (
                  <p>
                    {t(
                      'In Safari: tap the Share button at bottom → "Add to Home Screen".',
                      'Safari में नीचे Share बटन दबाएं → "Add to Home Screen" चुनें।'
                    )}
                  </p>
                ) : (
                  <>
                    <p>
                      <strong>Android / Desktop Chrome:</strong>{' '}
                      {t('Tap Chrome menu ⋮ (or address bar Install icon) → "Install Wedly".', 'Chrome मेनू ⋮ (या एड्रेस बार के Install आइकन) → "Install Wedly" चुनें।')}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {t('Note: Chrome hides the install button inside Incognito windows.', 'नोट: Incognito विंडो में Chrome ऐप इंस्टॉल विकल्प नहीं दिखाता।')}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showFloating && (
        <div className={`${pathname === '/' ? 'hidden md:block ' : ''}print:hidden fixed bottom-36 md:bottom-5 left-3 right-3 md:left-5 md:right-auto md:w-96 z-30`}>
          <div className="bg-white/95 backdrop-blur-xl border border-orange-200 rounded-2xl p-3.5 shadow-[0_12px_36px_rgba(67,20,7,0.14)] flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#7c2d12] via-[#c2410c] to-[#f97316] flex items-center justify-center flex-shrink-0 shadow-sm">
              <Smartphone className="w-5 h-5 text-white" />
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[#431407] truncate">
                {t('Install Wedly App', 'Wedly App इंस्टॉल करें')}
              </p>
              {isIosTip ? (
                <p className="text-[11px] text-stone-500 leading-snug mt-0.5">
                  {t('Tap Share', 'नीचे Share')}{' '}
                  <Share className="w-3 h-3 inline text-orange-600 mx-0.5" />{' '}
                  {t('→ "Add to Home Screen"', '→ "Add to Home Screen" चुनें')}
                </p>
              ) : (
                <p className="text-[11px] text-stone-500 truncate mt-0.5">
                  {t('1-tap app icon & instant match alerts', 'फोन आइकन व तुरंत रिश्ते अलर्ट पाएं')}
                </p>
              )}
            </div>

            {!isIosTip && deferredPrompt && (
              <button
                onClick={handleInstall}
                className="flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors flex-shrink-0 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                {t('Install', 'इंस्टॉल')}
              </button>
            )}

            <button
              onClick={dismiss}
              aria-label="Close install banner"
              className="w-7 h-7 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-400 hover:text-stone-600 flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
