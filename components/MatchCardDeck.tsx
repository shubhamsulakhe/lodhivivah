'use client'
import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  Check, Crown, ExternalLink, Heart, MapPin,
  MessageCircle, RotateCcw, ShieldCheck, Sparkles, X
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import { useLang } from '@/components/LanguageProvider'

export interface DeckMatchItem {
  id: string
  name: string
  photo_url?: string | null
  gender?: string | null
  date_of_birth?: string | null
  city?: string | null
  state?: string | null
  occupation?: string | null
  education?: string | null
  community?: string | null
  plan?: string | null
  score?: number
  gotraSafe?: boolean | null
  interestId?: string
  chatId?: string | null
  isSent?: boolean
  isBlurred?: boolean
}

interface MatchCardDeckProps {
  items: DeckMatchItem[]
  mode: 'discover' | 'received'
  onlineUsers: Set<string>
  onPrimaryAction: (item: DeckMatchItem) => Promise<boolean | void> | boolean | void
  onSkipAction?: (item: DeckMatchItem) => Promise<boolean | void> | boolean | void
  busyId?: string | null
  emptyTitle: string
  emptySubtitle: string
  onEmptyActionLabel?: string
  onEmptyAction?: () => void
}

export default function MatchCardDeck({
  items,
  mode,
  onlineUsers,
  onPrimaryAction,
  onSkipAction,
  busyId,
  emptyTitle,
  emptySubtitle,
  onEmptyActionLabel,
  onEmptyAction,
}: MatchCardDeckProps) {
  const { t } = useLang()
  const [skippedIds, setSkippedIds] = useState<string[]>([])
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [flyingDir, setFlyingDir] = useState<'left' | 'right' | null>(null)
  const startRef = useRef<{ x: number; y: number } | null>(null)

  const remaining = items.filter(item => !skippedIds.includes(item.id))
  const current = remaining[0]
  const next = remaining[1]

  const isBusy = Boolean(current && busyId === current.id)

  function getFallbackColors(gender?: string | null) {
    if (gender === 'female') return { background: 'linear-gradient(135deg,#fce7f3,#ffe4e6)', color: '#9d174d' }
    return { background: 'linear-gradient(135deg,#ffedd5,#fef3c7)', color: '#9a3412' }
  }

  async function triggerSwipe(dir: 'left' | 'right') {
    if (!current || flyingDir || isBusy) return
    setFlyingDir(dir)

    await new Promise(r => setTimeout(r, 190))

    if (dir === 'right') {
      if (current.isBlurred) {
        setFlyingDir(null)
        setDragX(0)
        return
      }
      const res = await onPrimaryAction(current)
      // In discover mode, advance past card unless caller explicitly returned false
      if (res !== false) {
        setSkippedIds(prev => [...prev, current.id])
      }
    } else {
      if (onSkipAction) {
        await onSkipAction(current)
      }
      setSkippedIds(prev => [...prev, current.id])
    }

    setFlyingDir(null)
    setDragX(0)
  }

  function handleUndo() {
    if (skippedIds.length === 0 || flyingDir) return
    setSkippedIds(prev => prev.slice(0, -1))
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (flyingDir || isBusy) return
    if ((e.target as HTMLElement).closest('a,button')) return
    startRef.current = { x: e.clientX, y: e.clientY }
    setDragging(true)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !startRef.current) return
    const dx = e.clientX - startRef.current.x
    const dy = e.clientY - startRef.current.y
    if (Math.abs(dx) > Math.abs(dy) * 0.7 || Math.abs(dragX) > 12) {
      setDragX(Math.max(-220, Math.min(220, dx)))
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return
    setDragging(false)
    startRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}
    if (dragX > 85) {
      triggerSwipe('right')
    } else if (dragX < -85) {
      triggerSwipe('left')
    } else {
      setDragX(0)
    }
  }

  if (!current) {
    return (
      <div className="max-w-sm mx-auto bg-gradient-to-br from-[#fffaf6] to-orange-50/70 rounded-3xl border border-orange-200/80 p-7 text-center animate-fade-up">
        <div className="w-14 h-14 rounded-2xl bg-white shadow-sm border border-orange-100 flex items-center justify-center mx-auto mb-3.5">
          <Sparkles className="w-7 h-7 text-[#c2410c]" />
        </div>
        <h3 className="font-black text-[#431407] text-base mb-1" style={{ fontFamily: 'Georgia,serif' }}>
          {emptyTitle}
        </h3>
        <p className="text-stone-500 text-xs leading-relaxed mb-5">{emptySubtitle}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {skippedIds.length > 0 && mode === 'discover' && (
            <button
              type="button"
              onClick={() => setSkippedIds([])}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-orange-50 border border-orange-200 text-[#7c2d12] text-xs font-bold px-4 py-2.5 rounded-xl transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {t('Review Skipped', 'फिर से देखें')}
            </button>
          )}
          {onEmptyAction && onEmptyActionLabel && (
            <button
              type="button"
              onClick={onEmptyAction}
              className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
            >
              {onEmptyActionLabel}
            </button>
          )}
        </div>
      </div>
    )
  }

  const translateX = flyingDir === 'right' ? 360 : flyingDir === 'left' ? -360 : dragX
  const rotateDeg = translateX * 0.045
  const rightIntent = Math.max(0, Math.min(1, translateX / 90))
  const leftIntent = Math.max(0, Math.min(1, -translateX / 90))
  const isOnline = onlineUsers.has(current.id)
  const indexLabel = `${items.length - remaining.length + 1} / ${items.length}`

  return (
    <div className="max-w-sm mx-auto select-none">
      {/* Subtle helper pill + progress */}
      <div className="flex items-center justify-between px-1 mb-2.5 text-[11px]">
        <span className="text-stone-400 font-medium">
          {mode === 'received'
            ? t('Swipe right to Accept · left to Decline', 'स्वीकारने को दाएं · अस्वीकार को बाएं स्वाइप करें')
            : t('Swipe right for Interest · left to Skip', 'प्रस्ताव के लिए दाएं · छोड़ने को बाएं स्वाइप करें')}
        </span>
        <span className="bg-orange-50 border border-orange-200 text-[#9a3412] font-bold px-2.5 py-0.5 rounded-full">
          {indexLabel}
        </span>
      </div>

      {/* Stacked card container */}
      <div className="relative h-[400px] sm:h-[430px] w-full">
        {/* Background Next Card Preview */}
        {next && (
          <div className="absolute inset-0 rounded-3xl bg-white border border-orange-100 shadow-sm overflow-hidden scale-[0.95] translate-y-2.5 opacity-60 pointer-events-none">
            {next.photo_url ? (
              <img src={next.photo_url} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-6xl font-black" style={getFallbackColors(next.gender)}>
                {next.name?.charAt(0)}
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
          </div>
        )}

        {/* Active Foreground Card */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            transform: `translate3d(${translateX}px, 0, 0) rotate(${rotateDeg}deg)`,
            transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            opacity: flyingDir ? 0.25 : 1,
          }}
          className="absolute inset-0 rounded-3xl bg-white border border-orange-200/80 shadow-xl overflow-hidden touch-pan-y cursor-grab active:cursor-grabbing"
        >
          {current.photo_url ? (
            <img
              src={current.photo_url}
              alt={current.name}
              draggable={false}
              className={`w-full h-full object-cover pointer-events-none ${current.isBlurred ? 'blur-lg scale-110' : ''}`}
            />
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center text-6xl font-black pointer-events-none ${current.isBlurred ? 'blur-lg' : ''}`}
              style={getFallbackColors(current.gender)}
            >
              {current.name?.charAt(0)}
            </div>
          )}

          {/* Blur unlock overlay when free limit hit */}
          {current.isBlurred && (
            <div className="absolute inset-0 bg-white/35 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
              <div className="bg-white rounded-3xl p-5 shadow-xl border border-orange-100 max-w-xs">
                <Crown className="w-8 h-8 text-[#c2410c] mx-auto mb-2" />
                <p className="font-black text-[#431407] text-base mb-1" style={{ fontFamily: 'Georgia,serif' }}>
                  {t('Unlock Full Gallery', 'सभी प्रोफ़ाइल अनलॉक करें')}
                </p>
                <p className="text-xs text-stone-500 mb-3.5">
                  {t('Upgrade to Silver to swipe unlimited matches with HD photos.', 'सभी HD फोटो और असीमित रिश्तों के लिए Silver लें।')}
                </p>
                <Link
                  href="/premium?plan=silver"
                  className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm"
                >
                  <Crown className="w-3.5 h-3.5" /> {t('Unlock Now →', 'अनलॉक करें →')}
                </Link>
              </div>
            </div>
          )}

          {/* Gradient Bottom Scrim */}
          {!current.isBlurred && (
            <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />
          )}

          {/* Swipe Right / Left Stamp Overlays */}
          {rightIntent > 0.15 && !current.isBlurred && (
            <div
              style={{ opacity: rightIntent }}
              className="absolute top-6 left-5 border-4 border-emerald-400 bg-emerald-500/85 text-white font-black text-base tracking-wider px-4 py-1.5 rounded-2xl -rotate-12 shadow-lg pointer-events-none"
            >
              {mode === 'received' ? t('ACCEPT ✓', 'स्वीकृत ✓') : t('INTEREST ♥', 'पसंद ♥')}
            </div>
          )}
          {leftIntent > 0.15 && (
            <div
              style={{ opacity: leftIntent }}
              className="absolute top-6 right-5 border-4 border-rose-400 bg-rose-500/85 text-white font-black text-base tracking-wider px-4 py-1.5 rounded-2xl rotate-12 shadow-lg pointer-events-none"
            >
              {mode === 'received' ? t('DECLINE ✕', 'अस्वीकार ✕') : t('SKIP ✕', 'आगे बढ़ें ✕')}
            </div>
          )}

          {/* Top Floating Badges */}
          {!current.isBlurred && (
            <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
              <div className="flex items-center gap-1.5">
                {isOnline ? (
                  <span className="bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> {t('Online now', 'ऑनलाइन')}
                  </span>
                ) : (
                  <span className="bg-white/90 backdrop-blur-sm text-emerald-700 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                    <Check className="w-3 h-3" /> {t('Verified', 'सत्यापित')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {current.plan === 'gold' && (
                  <span className="bg-amber-300 text-amber-950 text-[10px] font-black px-2 py-1 rounded-full shadow-sm flex items-center gap-1">
                    <Crown className="w-3 h-3" /> Gold
                  </span>
                )}
                {typeof current.score === 'number' && (
                  <span className="bg-white/95 backdrop-blur-sm text-[#7c2d12] text-xs font-black px-2.5 py-1 rounded-full shadow-md">
                    {current.score}% {t('Match', 'मिलान')}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Bottom Profile Identity & Highlights */}
          {!current.isBlurred && (
            <div className="absolute bottom-4 left-4 right-4 text-white">
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {current.gotraSafe === true && (
                  <span className="inline-flex items-center gap-1 bg-emerald-500/90 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                    <ShieldCheck className="w-3 h-3" /> {t('Gotra Safe', 'गोत्र सुरक्षित')}
                  </span>
                )}
                {current.community && (
                  <span className="bg-white/20 backdrop-blur-sm text-white text-[10px] font-semibold px-2.5 py-0.5 rounded-full capitalize">
                    {current.community.replace(/_/g, ' ')}
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-black truncate drop-shadow-sm" style={{ fontFamily: 'Georgia,serif' }}>
                    {current.name}{current.date_of_birth ? `, ${getAge(current.date_of_birth)}` : ''}
                  </h3>
                  <p className="text-xs sm:text-sm text-white/90 truncate flex items-center gap-1 mt-0.5">
                    {current.city && <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-orange-300" />}
                    <span>{[current.city, current.state].filter(Boolean).join(', ') || t('India', 'भारत')}</span>
                  </p>
                  {(current.occupation || current.education) && (
                    <p className="text-xs text-amber-200 font-semibold truncate mt-1">
                      {[current.occupation, current.education].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                <Link
                  href={`/profiles/${current.id}`}
                  className="flex-shrink-0 bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 text-white text-[11px] font-bold px-3 py-2 rounded-xl flex items-center gap-1 transition-colors"
                >
                  {t('Bio', 'प्रोफ़ाइल')} <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tactile Swipe Action Bar */}
      <div className="flex items-center justify-center gap-4 mt-4">
        {mode === 'discover' && skippedIds.length > 0 && (
          <button
            type="button"
            onClick={handleUndo}
            aria-label={t('Undo', 'पिछला देखें')}
            className="w-11 h-11 rounded-full bg-white border border-orange-200 text-amber-700 hover:bg-orange-50 shadow-sm flex items-center justify-center transition-transform active:scale-90"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          disabled={isBusy}
          onClick={() => triggerSwipe('left')}
          aria-label={mode === 'received' ? t('Decline', 'अस्वीकारें') : t('Skip', 'आगे बढ़ें')}
          className="w-14 h-14 rounded-full bg-white border-2 border-rose-200 text-rose-500 hover:bg-rose-50 hover:border-rose-300 shadow-md flex items-center justify-center transition-all hover:scale-105 active:scale-90 disabled:opacity-50"
        >
          <X className="w-6 h-6 stroke-[2.5]" />
        </button>

        {!current.isBlurred && (
          <Link
            href={`/profiles/${current.id}`}
            className="px-4 py-2.5 rounded-full bg-white border border-orange-200 text-[#7c2d12] hover:bg-orange-50 shadow-sm text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            {t('View Bio', 'पूरी जानकारी')}
          </Link>
        )}

        {current.chatId ? (
          <Link
            href={`/chat/${current.chatId}`}
            className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-200 flex items-center justify-center transition-all hover:scale-105 active:scale-90"
            aria-label={t('Open Chat', 'चैट खोलें')}
          >
            <MessageCircle className="w-6 h-6" />
          </Link>
        ) : (
          <button
            type="button"
            disabled={isBusy || current.isBlurred || current.isSent}
            onClick={() => triggerSwipe('right')}
            aria-label={mode === 'received' ? t('Accept', 'स्वीकारें') : t('Send Interest', 'प्रस्ताव भेजें')}
            className={`w-14 h-14 rounded-full text-white shadow-lg flex items-center justify-center transition-all hover:scale-105 active:scale-90 disabled:opacity-50
              ${mode === 'received'
                ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-200'
                : 'bg-gradient-to-br from-[#ea580c] to-[#c2410c] hover:from-[#c2410c] hover:to-[#9a3412] shadow-orange-200'}`}
          >
            {isBusy ? (
              <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : mode === 'received' ? (
              <Check className="w-7 h-7 stroke-[2.5]" />
            ) : (
              <Heart className="w-6 h-6 fill-white" />
            )}
          </button>
        )}
      </div>
    </div>
  )
}
