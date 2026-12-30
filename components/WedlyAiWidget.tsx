'use client'
import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import WedlyAiClient from './WedlyAiClient'
import { Sparkles } from 'lucide-react'

const HIDDEN_PREFIXES = ['/assistant', '/login', '/onboard', '/admin', '/register', '/claim']

export default function WedlyAiWidget() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [initialMode, setInitialMode] = useState<'chat' | 'biodata'>('chat')

  useEffect(() => {
    const onOpenAi = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: 'chat' | 'biodata' }>).detail
      setInitialMode(detail?.mode === 'biodata' ? 'biodata' : 'chat')
      setOpen(true)
    }
    window.addEventListener('wedly:open-ai', onOpenAi)
    return () => window.removeEventListener('wedly:open-ai', onOpenAi)
  }, [])

  // Hide inside full AI page, login/onboard/claim flows, admin tables, or active chat room composer
  if (!pathname) return null
  if (HIDDEN_PREFIXES.some(p => pathname.startsWith(p))) return null
  if (/^\/chat\/.+/.test(pathname)) return null

  return (
    <div className="print:hidden fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40">
      {open && (
        <div className="mb-3 w-[calc(100vw-2rem)] sm:w-[375px] max-w-[390px] animate-fade-up">
          <WedlyAiClient variant="widget" initialMode={initialMode} onClose={() => setOpen(false)} />
        </div>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => {
            setInitialMode('chat')
            setOpen(true)
          }}
          aria-label="Open Wedly AI Sahayak"
          className="ml-auto flex items-center gap-2 bg-gradient-to-r from-[#ea580c] to-[#c2410c] hover:from-[#c2410c] hover:to-[#9a3412] text-white font-bold text-xs px-4 py-3 rounded-full shadow-xl shadow-orange-300/40 transition-all hover:scale-105 active:scale-95 border border-white/25"
        >
          <Sparkles className="w-4 h-4 fill-amber-200 text-amber-200" />
          <span>AI Sahayak</span>
        </button>
      )}
    </div>
  )
}
