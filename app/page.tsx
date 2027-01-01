'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { useLang } from '@/components/LanguageProvider'
import { COMMUNITIES as BASE_COMMUNITIES } from '@/lib/communities'
import { ACTIVE_PROMO, PLAN_PRICING, REGULAR_PLAN_PRICING } from '@/lib/pricing'
import {
  Heart, MessageCircle, Shield, CalendarHeart, Download,
  ChevronRight, Check, Sparkles, ArrowRight, FileText, BellRing
} from 'lucide-react'

interface LiveSpotlight {
  initial: string
  displayName: string
  gender: string
  age: number | null
  city: string
  occ: string
  edu: string
  hasGotra: boolean
  community: string
}

const FEATURES = [
  {
    icon: Shield, bg: 'bg-emerald-50', ic: 'text-emerald-600',
    title: 'Human Verified', hindi: '100% सत्यापित',
    desc: 'Every profile manually reviewed. Zero fake profiles.',
    descHi: 'हर प्रोफाइल की मानवीय जाँच। कोई नकली प्रोफाइल नहीं।'
  },
  {
    icon: Sparkles, bg: 'bg-orange-50', ic: 'text-[#c2410c]',
    title: 'AI Voice Matchmaker', hindi: 'बोलकर AI से रिश्ते खोजें',
    desc: 'Speak in Hindi or English — AI shortlists Gotra-safe verified matches in seconds.',
    descHi: 'हिंदी या अंग्रेजी में बोलें — AI सेकंडों में गोत्र-सुरक्षित और सटीक रिश्ते खोजता है।'
  },
  {
    icon: FileText, bg: 'bg-amber-50', ic: 'text-amber-700',
    title: 'WhatsApp Biodata & Card', hindi: 'WhatsApp बायोडाटा व PNG कार्ड',
    desc: 'Auto-fill your profile from WhatsApp text and download a shareable PNG biodata card.',
    descHi: 'WhatsApp बायोडाटा से 10 सेकंड में प्रोफ़ाइल भरें और परिवार के लिए PNG कार्ड बनाएं।'
  },
  {
    icon: BellRing, bg: 'bg-blue-50', ic: 'text-blue-600',
    title: 'Phone Match Alerts', hindi: 'फोन स्क्रीन पर तुरंत अलर्ट',
    desc: 'Instant mobile notifications on new interests & messages.',
    descHi: 'नया प्रस्ताव या मैसेज आने पर सीधे फोन स्क्रीन पर सूचना पाएं।'
  },
  {
    icon: Heart, bg: 'bg-pink-50', ic: 'text-pink-600',
    title: 'Gotra Matching', hindi: 'गोत्र मिलान व तालमेल',
    desc: 'Built-in gotra safety check & compatibility percentage.',
    descHi: 'आपकी परंपराओं के अनुसार गोत्र सुरक्षा और तालमेल प्रतिशत।'
  },
  {
    icon: CalendarHeart, bg: 'bg-purple-50', ic: 'text-purple-600',
    title: 'Samaj Sammelans', hindi: 'परिचय सम्मेलन मंच',
    desc: 'Register for community Yuvak-Yuvati Parichay Sammelans online.',
    descHi: 'अपने समाज के ऑनलाइन युवक-युवती परिचय सम्मेलन में सीधे पंजीयन करें।'
  },
]

const SPOTLIGHT_GRADIENTS = [
  { color: 'from-rose-100 to-orange-50', tc: 'text-rose-700' },
  { color: 'from-amber-100 to-orange-50', tc: 'text-amber-800' },
  { color: 'from-orange-100 to-amber-50', tc: 'text-orange-800' },
  { color: 'from-emerald-100 to-teal-50', tc: 'text-emerald-800' },
  { color: 'from-pink-100 to-rose-50', tc: 'text-pink-700' },
  { color: 'from-blue-100 to-indigo-50', tc: 'text-blue-700' },
]

const STEPS = [
  {
    icon: '📋', step: '01',
    title: 'Register or Paste Biodata', hindi: '2 मिनट में रजिस्टर या पेस्ट करें',
    desc: 'Sign up free or paste a WhatsApp biodata message — AI auto-fills your profile in seconds.',
    descHi: 'मुफ्त जुड़ें या WhatsApp बायोडाटा पेस्ट करें — जानकारी कुछ ही सेकंड में अपने आप भर जाएगी।'
  },
  {
    icon: '✨', step: '02',
    title: 'AI Voice & Gotra Match', hindi: 'AI व गोत्र मिलान',
    desc: 'Ask Wedly AI in Hindi/English or swipe cards with Gotra safety & compatibility analysis.',
    descHi: 'हिंदी में बोलकर AI से पूछें या स्वाइप कार्ड के साथ गोत्र सुरक्षा व मिलान देखें।'
  },
  {
    icon: '💑', step: '03',
    title: 'Connect & Samaj Events', hindi: 'चैट करें और सम्मेलन से जुड़ें',
    desc: 'Send interest, use AI family icebreakers, download PNG cards, or join Parichay Sammelan.',
    descHi: 'प्रस्ताव स्वीकार होते ही सुरक्षित चैट करें, बायोडाटा कार्ड डाउनलोड करें या सम्मेलन से जुड़ें।'
  },
]

export default function HomePage() {
  const { lang, t } = useLang()
  const [count, setCount]             = useState<number | null>(null)
  const [stateCount, setStateCount]   = useState<number | null>(null)
  const [communityCounts, setCommunityCounts] = useState<Record<string, number>>({})
  const [spotlights, setSpotlights]   = useState<LiveSpotlight[]>([])
  const [isLoggedIn, setIsLoggedIn]   = useState(false)
  const [activeCom, setActiveCom]     = useState(0)
  const [spotlightIdx, setSpotlightIdx] = useState(0)
  const [liveEvent, setLiveEvent]     = useState<{ title: string; title_hindi?: string; registration_count?: number } | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setIsLoggedIn(Boolean(session?.user))
    })
    fetch('/api/stats/live', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d) return
        if (typeof d.totalProfiles === 'number') setCount(d.totalProfiles)
        if (typeof d.totalStates === 'number') setStateCount(d.totalStates)
        if (d.communityCounts) setCommunityCounts(d.communityCounts)
        if (Array.isArray(d.spotlights)) setSpotlights(d.spotlights)
        if (d.liveEvents?.[0]) setLiveEvent(d.liveEvents[0])
      })
      .catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-[#fffaf6] overflow-x-hidden pb-24 md:pb-0">
      <Navbar />

      {/* ── HERO ── */}
      <section className="relative pt-[76px] pb-8 sm:pt-20 sm:pb-12 px-4 sm:px-8 overflow-hidden">
        {/* BG layers */}
        <div className="absolute inset-0 pointer-events-none select-none">
          <div className="absolute top-0 right-0 w-72 h-72 sm:w-[520px] sm:h-[520px] rounded-full opacity-25"
            style={{ background:'radial-gradient(circle,#f97316 0%,transparent 70%)', transform:'translate(30%,-30%)' }}/>
          <div className="absolute bottom-0 left-0 w-56 h-56 sm:w-96 sm:h-96 rounded-full opacity-20"
            style={{ background:'radial-gradient(circle,#ea580c 0%,transparent 70%)', transform:'translate(-30%,30%)' }}/>
          <div className="absolute inset-0 opacity-20"
            style={{ backgroundImage:'radial-gradient(circle,rgba(194,65,12,0.28) 1px,transparent 1px)', backgroundSize:'28px 28px' }}/>
        </div>

        <div className="relative z-10 max-w-6xl mx-auto w-full">
          {isLoggedIn && (
            <div className="mb-6 bg-gradient-to-r from-[#5c1d0c] via-[#7c2d12] to-[#c2410c] text-white rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-lg shadow-orange-200/60">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                <p className="text-xs sm:text-sm font-bold">
                  {t('You are signed in to Wedly App', 'आप Wedly ऐप में लॉगिन हैं')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/dashboard"
                  className="bg-white text-[#7c2d12] text-xs font-bold px-3.5 py-2 rounded-xl hover:bg-orange-50 transition-colors">
                  {t('Open Dashboard →', 'डैशबोर्ड खोलें →')}
                </Link>
                <Link href="/profiles"
                  className="bg-white/15 border border-white/25 text-white text-xs font-semibold px-3 py-2 rounded-xl hover:bg-white/25 transition-colors">
                  {t('Find Match', 'रिश्ते देखें')}
                </Link>
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-14">

            {/* Left text */}
            <div className="flex-1 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-white border border-orange-200 shadow-sm
                              px-4 py-1.5 rounded-full mb-5">
                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"/>
                <span className="text-xs font-bold text-[#9a3412] tracking-wide">
                  {count !== null ? `${count}+ ` : ''}{t('Verified Profiles Live', 'सत्यापित प्रोफाइल लाइव')}
                </span>
              </div>

              <h1 className="text-[38px] sm:text-[54px] lg:text-[66px] font-black leading-[0.98]
                             text-[#431407] mb-3 tracking-tight"
                style={{ fontFamily:'Georgia,serif' }}>
                {t('Find Your', 'अपना')}<br/>
                <em className="text-[#c2410c] not-italic" style={{ fontStyle:'italic', fontWeight:300 }}>
                  {t('Forever', 'जीवनसाथी')}
                </em>{' '}
                {t('Match.', 'खोजें।')}
              </h1>
              <p className="text-sm sm:text-base text-[#9a3412]/80 font-medium mb-3">
                {t('Built for Indian families · Verified Samaj Matrimony App', 'भारतीय परिवारों का भरोसेमंद समाज विवाह ऐप')}
              </p>

              <p className="text-sm sm:text-base text-stone-500 leading-relaxed
                            max-w-md mx-auto lg:mx-0 mb-7">
                {t(
                  'Gotra-safe match scores, shareable biodata cards, WhatsApp biodata auto-fill, real-time chat & live Samaj Sammelans — free to start.',
                  'गोत्र सुरक्षा, डाउनलोड होने वाला बायोडाटा कार्ड, WhatsApp बायोडाटा ऑटो-फिल, लाइव चैट और समाज सम्मेलन — शुरुआत बिल्कुल मुफ्त।'
                )}
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center
                              justify-center lg:justify-start gap-3 mb-3">
                <Link href={isLoggedIn ? '/dashboard' : '/login?next=/onboard'}
                  className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#9a3412] to-[#c2410c]
                             hover:from-[#7c2d12] hover:to-[#9a3412] text-white font-bold text-base
                             px-7 py-4 rounded-2xl transition-all shadow-lg
                             shadow-orange-200 hover:-translate-y-0.5 active:translate-y-0">
                  {isLoggedIn
                    ? t('Go to My Matches', 'मेरा डैशबोर्ड खोलें')
                    : t('Register Free in 2 Mins', '2 मिनट में मुफ्त जुड़ें')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!isLoggedIn ? (
                  <Link
                    href="/biodata-maker"
                    className="flex items-center justify-center gap-2 bg-white
                               border-2 border-orange-200 text-[#9a3412] font-bold
                               text-sm px-6 py-4 rounded-2xl transition-all
                               hover:bg-orange-50 hover:border-orange-300"
                  >
                    <FileText className="w-4 h-4" />
                    {t('Free Biodata Card (10s)', '10 सेकंड में मुफ्त बायोडाटा कार्ड')}
                  </Link>
                ) : (
                  <Link href="/assistant"
                    className="flex items-center justify-center gap-2 bg-white
                               border-2 border-orange-200 text-[#9a3412] font-bold
                               text-base px-7 py-4 rounded-2xl transition-all
                               hover:bg-orange-50">
                    <Sparkles className="w-4 h-4 text-[#c2410c]" />
                    {t('Ask AI Matchmaker', 'AI से रिश्ते पूछें')}
                  </Link>
                )}
              </div>

              <div className="mb-6 flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-1.5">
                <Link
                  href="/kundli-milan"
                  className="text-xs font-bold text-[#c2410c] hover:underline inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('Free 36-Gun Kundli & Gotra Check →', 'मुफ्त 36-गुण कुंडली व गोत्र मिलान →')}
                </Link>
                <span className="text-stone-300 hidden sm:inline">•</span>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('wedly:open-ai', { detail: { mode: 'biodata' } }))}
                  className="text-xs font-bold text-stone-600 hover:text-[#c2410c] hover:underline inline-flex items-center gap-1"
                >
                  {t('Paste Bio to AI →', 'AI में बायोडाटा पेस्ट करें →')}
                </button>
              </div>

              <div className="flex items-center justify-center lg:justify-start gap-5 sm:gap-8">
                {[
                  { v: count !== null ? `${count}+` : 'Live', l: t('Profiles', 'प्रोफाइल') },
                  { v: `${BASE_COMMUNITIES.length}`,          l: t('Communities', 'समाज') },
                  { v: stateCount !== null ? `${stateCount}+` : 'Live', l: t('States', 'राज्य') },
                  { v: 'AI + Live',                           l: t('Match & Chat', 'AI व चैट') },
                ].map(s => (
                  <div key={s.l} className="text-center lg:text-left">
                    <div className="text-xl sm:text-2xl font-black text-[#7c2d12]"
                      style={{ fontFamily:'Georgia,serif' }}>{s.v}</div>
                    <div className="text-[10px] text-stone-400 uppercase tracking-wider font-semibold">{s.l}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right — Interactive Mobile App Preview Frame */}
            <div className="w-full max-w-[380px] lg:max-w-[430px] flex-shrink-0">
              <div className="bg-white rounded-[28px] border-2 border-orange-100 shadow-[0_20px_60px_rgba(124,45,18,0.12)] overflow-hidden">
                {/* Mock App Bar */}
                <div className="bg-gradient-to-r from-[#5c1d0c] via-[#7c2d12] to-[#9a3412] px-4 py-3 flex items-center justify-between text-white">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-white/15 flex items-center justify-center font-black text-xs" style={{ fontFamily:'Georgia,serif' }}>W</div>
                    <span className="text-xs font-bold tracking-wide">{t('Live Match Preview', 'लाइव मैच झलक')}</span>
                  </div>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 px-2 py-0.5 rounded-full font-bold">
                    ✓ {t('Human Verified', 'सत्यापित')}
                  </span>
                </div>

                {/* Spotlight Live Anonymized Card */}
                <div className="p-4 bg-[#fffaf6]">
                  {spotlights.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-orange-100 p-5 text-center space-y-2 mb-3">
                      <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center mx-auto">
                        <Sparkles className="w-5 h-5 text-[#c2410c]" />
                      </div>
                      <p className="font-bold text-sm text-[#431407]">
                        {count !== null ? `${count}+ ${t('Verified Families Active', 'सत्यापित परिवार सक्रिय')}` : t('Loading live verified profiles…', 'लाइव सत्यापित प्रोफाइल लोड हो रही हैं…')}
                      </p>
                      <p className="text-xs text-stone-500">
                        {t('Gotra-checked, manually verified Indian community profiles.', 'गोत्र-जाँच व मानवीय सत्यापन के साथ सुरक्षित प्रोफाइल।')}
                      </p>
                    </div>
                  ) : (() => {
                    const spot = spotlights[spotlightIdx % spotlights.length]
                    const grad = SPOTLIGHT_GRADIENTS[spotlightIdx % SPOTLIGHT_GRADIENTS.length]
                    return (
                      <>
                        <div className="bg-white rounded-2xl border border-orange-100 p-3.5 shadow-sm mb-3">
                          <div className="flex items-center gap-3.5">
                            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${grad.color} relative flex items-center justify-center flex-shrink-0 border border-orange-100 overflow-hidden`}>
                              <span className={`text-2xl font-black ${grad.tc}`}>{spot.initial}</span>
                              {!isLoggedIn && (
                                <div className="absolute inset-0 backdrop-blur-[4px] bg-white/30 flex items-center justify-center">
                                  <Shield className="w-4 h-4 text-[#c2410c]" />
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-black text-[#431407] text-sm truncate">{spot.displayName}</p>
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0">
                                  ✓ {t('Live', 'लाइव')}
                                </span>
                              </div>
                              <p className="text-xs text-stone-500 mt-0.5 truncate">
                                {spot.age ? `${spot.age} ${t('yrs', 'वर्ष')} · ` : ''}{spot.city}
                              </p>
                              <div className="flex flex-wrap gap-1.5 mt-2">
                                {spot.hasGotra && (
                                  <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">
                                    ✓ {t('Gotra Listed', 'गोत्र उपलब्ध')}
                                  </span>
                                )}
                                <span className="text-[10px] bg-orange-50 text-[#9a3412] border border-orange-100 px-2 py-0.5 rounded-full font-medium truncate max-w-[140px]">
                                  {spot.occ}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 mb-3">
                          {spotlights.slice(0, 3).map((p, i) => {
                            const g = SPOTLIGHT_GRADIENTS[i % SPOTLIGHT_GRADIENTS.length]
                            return (
                              <button
                                key={`${p.displayName}-${i}`}
                                type="button"
                                onClick={() => setSpotlightIdx(i)}
                                className={`rounded-xl p-2 text-left border transition-all
                                  ${spotlightIdx === i
                                    ? 'bg-orange-50 border-[#c2410c] shadow-sm'
                                    : 'bg-white border-orange-100 hover:border-orange-300'}`}
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className={`w-6 h-6 rounded-lg bg-gradient-to-br ${g.color} text-[11px] font-black flex items-center justify-center ${g.tc}`}>
                                    {p.initial}
                                  </span>
                                  <span className="text-[9px] font-bold text-emerald-700">✓</span>
                                </div>
                                <p className="text-[11px] font-bold text-stone-800 truncate">{p.displayName}</p>
                                <p className="text-[9px] text-stone-400 truncate">{p.city}</p>
                              </button>
                            )
                          })}
                        </div>
                      </>
                    )
                  })()}

                  {/* Feature Quick Highlights */}
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <div className="bg-white rounded-xl border border-orange-100 p-2.5 flex items-center gap-2">
                      <Download className="w-4 h-4 text-[#c2410c] flex-shrink-0" />
                      <span className="text-[10px] font-semibold text-stone-700 leading-tight">
                        {t('Instant PNG Biodata Card', 'PNG बायोडाटा कार्ड')}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl border border-orange-100 p-2.5 flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span className="text-[10px] font-semibold text-stone-700 leading-tight">
                        {t('Phone Lock-Screen Alerts', 'तुरंत मोबाइल अलर्ट')}
                      </span>
                    </div>
                  </div>

                  <Link href={isLoggedIn ? '/profiles' : '/login?next=/onboard'}
                    className="w-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold py-3 rounded-xl shadow-md transition-colors flex items-center justify-center gap-2">
                    <Shield className="w-3.5 h-3.5"/>
                    {isLoggedIn
                      ? t('Browse Full Verified Profiles →', 'सभी सत्यापित प्रोफाइल देखें →')
                      : t('Register Free to See Full Profiles →', 'सभी प्रोफाइल देखने के लिए जुड़ें →')}
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Live Samaj Event Spotlight Strip */}
          {liveEvent && (
            <Link
              href="/events"
              className="mt-5 sm:mt-6 block bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-2 border-orange-200/80 hover:border-[#c2410c] rounded-2xl p-3.5 sm:px-6 transition-all shadow-sm group"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#c2410c] text-white flex items-center justify-center text-xl flex-shrink-0">
                    🎊
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                        {t('Live Sammelan', 'लाइव सम्मेलन')}
                      </span>
                      {typeof liveEvent.registration_count === 'number' && liveEvent.registration_count > 0 && (
                        <span className="text-[11px] font-bold text-[#9a3412]">
                          {liveEvent.registration_count}+ {t('registered', 'पंजीयन पूर्ण')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm sm:text-base font-black text-[#431407] truncate mt-0.5">
                      {lang === 'hi' ? (liveEvent.title_hindi || liveEvent.title) : liveEvent.title}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 bg-[#7c2d12] group-hover:bg-[#c2410c] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-colors flex-shrink-0 w-fit">
                  {t('Register Free for Event →', 'सम्मेलन पंजीयन करें →')}
                </span>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* ── COMMUNITY SECTION ── */}
      <section className="py-12 sm:py-16 bg-gradient-to-br from-[#fff3e6] via-[#ffeae0] to-[#fef3c7] border-y border-orange-200/70 relative overflow-hidden">
        <div className="absolute inset-0 opacity-25"
          style={{ backgroundImage:'radial-gradient(circle,rgba(194,65,12,0.18) 1px,transparent 1px)', backgroundSize:'24px 24px' }}/>
        <div className="absolute top-0 right-0 w-72 h-72 rounded-full opacity-25 pointer-events-none"
          style={{ background:'radial-gradient(circle,#fb7185 0%,transparent 70%)', transform:'translate(25%,-25%)' }}/>

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-8">
          <div className="text-center mb-8 sm:mb-10">
            <p className="text-[#c2410c] text-[11px] font-bold tracking-[2.5px] uppercase mb-2.5">
              {t('For Every Community', 'हर समाज के लिए भरोसा')}
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[#431407] leading-tight mb-3"
              style={{ fontFamily:'Georgia,serif', letterSpacing:'-1px' }}>
              {t('Your Community,', 'आपका समाज,')}<br/>
              <em className="text-[#e11d48]" style={{ fontStyle:'italic', fontWeight:300 }}>
                {t('Your Platform.', 'आपका मंच।')}
              </em>
            </h2>
            <p className="text-stone-600 text-sm sm:text-base max-w-md mx-auto">
              {t('Tap any Samaj below to see live verified membership.', 'अपना समाज चुनें और लाइव सत्यापित सदस्य संख्या देखें।')}
            </p>
          </div>

          {/* Interactive Live Community Pills */}
          <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3 mb-8">
            {BASE_COMMUNITIES.slice(0, 8).map((c, i) => {
              const liveCnt = communityCounts[c.value] ?? 0
              const isSelected = activeCom === i
              return (
                <button key={c.value} onClick={() => setActiveCom(i)}
                  className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl border
                              text-[13px] font-semibold transition-all duration-200 card-interactive
                              ${isSelected
                                ? 'bg-gradient-to-r from-[#c2410c] to-rose-600 border-transparent text-white shadow-md shadow-orange-200'
                                : 'bg-white/95 border-orange-200/80 text-[#431407] hover:border-orange-300 shadow-sm'}`}>
                  <span className={`w-2 h-2 rounded-full flex-shrink-0
                    ${liveCnt > 0 ? (isSelected ? 'bg-emerald-300' : 'bg-emerald-500') : 'bg-stone-300'}
                    ${isSelected && liveCnt > 0 ? 'animate-pulse' : ''}`}/>
                  <span>
                    <span className={`block text-[10px] leading-none mb-0.5 ${isSelected ? 'text-white/80' : 'text-stone-400'}`}>
                      {lang === 'hi' ? c.label : c.hindi}
                    </span>
                    <span>{lang === 'hi' ? c.hindi : c.label}</span>
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold
                    ${isSelected ? 'bg-white/20 text-white' : 'bg-orange-50 text-[#c2410c]'}`}>
                    {liveCnt > 0 ? `${liveCnt}+` : t('Open', 'खुला')}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Luminous Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 bg-white/95 backdrop-blur-sm border border-orange-200/80
                          rounded-3xl overflow-hidden shadow-sm">
            {[
              { v: count !== null ? `${count}+` : 'Live', l: t('Verified Profiles', 'सत्यापित प्रोफ़ाइल'), clr: 'text-[#c2410c]' },
              { v: stateCount !== null ? `${stateCount}+` : 'Live', l: t('States Active', 'सक्रिय राज्य'), clr: 'text-rose-600' },
              { v:'₹0', l: t('Free Registration', 'मुफ्त रजिस्ट्रेशन'), clr: 'text-emerald-600' },
              { v:'24h', l: t('Human Review', 'प्रोफ़ाइल समीक्षा'), clr: 'text-amber-600' },
            ].map((s,i) => (
              <div key={i} className="py-5 px-4 text-center border-b sm:border-b-0
                                      border-r border-orange-100 last:border-0
                                      [&:nth-child(2)]:border-r-0 sm:[&:nth-child(2)]:border-r">
                <div className={`text-3xl font-black ${s.clr}`}
                  style={{ fontFamily:'Georgia,serif' }}>{s.v}</div>
                <div className="text-stone-500 text-[11px] font-semibold mt-1">{s.l}</div>
              </div>
            ))}
          </div>
          <div className="text-center mt-5">
            <Link
              href="/samaj"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9a3412] hover:text-[#c2410c] bg-white/80 hover:bg-white border border-orange-200 px-4 py-2 rounded-full transition-colors"
            >
              {t('Explore Dedicated Samaj Matrimony Pages →', 'सभी समाज की अलग डायरेक्टरी देखें →')}
            </Link>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="py-14 sm:py-20 px-4 sm:px-8 bg-white">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-orange-500 text-[11px] font-semibold tracking-[3px] uppercase mb-3">
              {t('Simple Process', 'सरल प्रक्रिया')}
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-[#431407] leading-tight"
              style={{ fontFamily:'Georgia,serif', letterSpacing:'-1px' }}>
              {t('Three simple steps.', 'तीन आसान कदम।')}<br/>
              <em className="text-orange-600" style={{ fontStyle:'italic', fontWeight:300 }}>
                {t('Fast, private & trusted.', 'तेज़, सुरक्षित व आसान।')}
              </em>
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {STEPS.map((s, i) => (
              <div key={i}
                className="relative bg-[#fffaf6] rounded-3xl p-6 sm:p-8 border border-orange-100
                           hover:border-orange-300 hover:shadow-lg hover:shadow-orange-100
                           transition-all duration-300 overflow-hidden">
                <span className="absolute top-4 right-5 text-7xl font-black text-orange-100 select-none"
                  aria-hidden="true" style={{ fontFamily:'Georgia,serif' }}>{s.step}</span>
                <div className="text-4xl mb-4">{s.icon}</div>
                <h3 className="text-lg font-bold text-[#431407] mb-0.5">{t(s.title, s.hindi)}</h3>
                <p className="text-xs text-orange-500 font-medium mb-3">{lang === 'hi' ? s.title : s.hindi}</p>
                <p className="text-sm text-stone-500 leading-relaxed">{t(s.desc, s.descHi)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PROFILE PREVIEW ── */}
      <section className="py-14 sm:py-20 px-4 sm:px-8 bg-[#fffaf6]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-orange-500 text-[11px] font-semibold tracking-[3px] uppercase mb-3">
              {t('Real Profiles · असली प्रोफाइल', 'असली व सत्यापित प्रोफाइल')}
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-[#431407] leading-tight"
              style={{ fontFamily:'Georgia,serif', letterSpacing:'-1px' }}>
              {t('Verified matches', 'सत्यापित रिश्ते')}<br/>
              <em className="text-orange-600" style={{ fontStyle:'italic', fontWeight:300 }}>
                {t('waiting for you.', 'आपका इंतज़ार कर रहे हैं।')}
              </em>
            </h2>
            <p className="text-stone-400 text-sm max-w-xs mx-auto mt-3">
              {t('Register free to see full profiles, photos and contact details.', 'पूरी प्रोफाइल, फोटो और संपर्क देखने के लिए मुफ्त रजिस्टर करें।')}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {(spotlights.length > 0 ? spotlights : []).map((p, i) => {
              const g = SPOTLIGHT_GRADIENTS[i % SPOTLIGHT_GRADIENTS.length]
              return (
                <div key={`${p.displayName}-${i}`}
                  className={`bg-gradient-to-b ${g.color} rounded-2xl overflow-hidden
                              border border-white shadow-sm hover:shadow-md
                              hover:-translate-y-1 transition-all duration-300`}>
                  <div className="relative h-20 flex items-center justify-center">
                    <div className={`w-12 h-12 rounded-full bg-white/80 flex items-center
                                    justify-center text-2xl font-black ${g.tc}`}>{p.initial}</div>
                    <div className="absolute inset-0 backdrop-blur-[8px] bg-white/30
                                    flex items-center justify-center">
                      <div className="bg-white/90 rounded-full p-1.5 shadow-sm">
                        <Shield className="w-3.5 h-3.5 text-orange-600"/>
                      </div>
                    </div>
                    <div className="absolute top-1.5 right-1.5 w-4 h-4 bg-emerald-500
                                    rounded-full flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 text-white"/>
                    </div>
                  </div>
                  <div className="p-2 bg-white/75">
                    <div className="text-[11px] font-bold text-stone-800 truncate">{p.displayName}</div>
                    <div className="text-[9px] text-stone-500 truncate">{p.age ? `${p.age}y · ` : ''}{p.city}</div>
                    <span className="text-[9px] bg-orange-100 text-orange-700
                                     px-1.5 py-0.5 rounded-full inline-block mt-1 font-medium truncate max-w-full">
                      {p.occ}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="text-center mt-8">
            <Link href={isLoggedIn ? '/profiles' : '/login?next=/onboard'}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-[#c2410c] to-rose-600 text-white font-bold
                         text-sm px-8 py-3.5 rounded-2xl hover:from-[#9a3412] hover:to-rose-700 transition-all
                         shadow-lg shadow-orange-200">
              <Sparkles className="w-4 h-4"/> {t('See All Profiles — Register Free', 'सभी प्रोफाइल देखें — मुफ्त रजिस्टर करें')}
            </Link>
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section className="py-14 sm:py-20 px-4 sm:px-8 bg-white">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-orange-500 text-[11px] font-semibold tracking-[3px] uppercase mb-3">
              {t('Everything You Need', 'हर ज़रूरी सुविधा')}
            </p>
            <h2 className="text-3xl sm:text-4xl font-black text-[#431407] leading-tight"
              style={{ fontFamily:'Georgia,serif', letterSpacing:'-1px' }}>
              {t('Built for India.', 'भारत के परिवारों के लिए।')}<br/>
              <em className="text-orange-600" style={{ fontStyle:'italic', fontWeight:300 }}>
                {t('Built for you.', 'आपके विश्वास के साथ।')}
              </em>
            </h2>
          </div>

          {/* Big chat feature card — Luminous Warm Mixed Pastel */}
          <div className="bg-gradient-to-br from-[#fff1f2] via-[#fff7ed] to-[#fef3c7] border-2 border-orange-200/80 rounded-3xl p-6 sm:p-10 mb-5 relative overflow-hidden shadow-sm">
            <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-8">
              <div className="flex-1">
                <div className="inline-flex items-center gap-2 bg-white border border-emerald-200 px-3 py-1.5 rounded-full mb-4 shadow-sm">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"/>
                  <span className="text-emerald-700 text-xs font-bold tracking-wide">
                    {t('LIVE · Private & Safe', 'लाइव · पूर्णतः सुरक्षित')}
                  </span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-[#431407] mb-2 leading-tight"
                  style={{ fontFamily:'Georgia,serif' }}>
                  {t('Direct Chat &', 'सीधी चैट व')}<br/>
                  <span className="text-[#c2410c]">{t('Voice Calls', 'वॉइस कॉल')}</span>
                </h3>
                <p className="text-xs text-rose-700 font-semibold mb-3">
                  {t('Connect directly without sharing your phone number first', 'बिना मोबाइल नंबर साझा किए परिवार से सुरक्षित बातचीत')}
                </p>
                <p className="text-stone-600 text-sm leading-relaxed max-w-xs">
                  {t(
                    'Chat privately after interest is accepted. Voice calling on Gold plan — no middleman, no broker.',
                    'प्रस्ताव स्वीकार होते ही सुरक्षित चैट करें। गोल्ड प्लान पर वॉइस कॉल उपलब्ध — बिना किसी बिचौलिए के।'
                  )}
                </p>
              </div>
              {/* Mini chat preview */}
              <div className="w-full sm:w-64 flex-shrink-0">
                <div className="bg-white rounded-2xl border border-orange-200/80 shadow-md overflow-hidden">
                  <div className="bg-gradient-to-r from-[#fff3e6] to-[#ffe4e6] px-3.5 py-2.5 flex items-center gap-2.5 border-b border-orange-100">
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-400 to-rose-500 flex items-center
                                    justify-center text-white font-bold text-xs">P</div>
                    <div>
                      <div className="text-[#431407] text-xs font-bold">Priya</div>
                      <div className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"/>
                        <span className="text-emerald-700 text-[10px] font-semibold">{t('Verified Match', 'सत्यापित मैच')}</span>
                      </div>
                    </div>
                  </div>
                  <div className="p-3 space-y-2 bg-[#fffaf6]">
                    <div className="bg-white border border-orange-100 rounded-xl rounded-tl-sm px-3 py-2 shadow-sm">
                      <p className="text-stone-700 text-[11px]">Namaste! Profile bahut accha laga 🙏</p>
                    </div>
                    <div className="bg-gradient-to-r from-[#c2410c] to-rose-600 rounded-xl rounded-tr-sm px-3 py-2 ml-4">
                      <p className="text-white text-[11px]">Namaste ji! Main Jabalpur se hoon 😊</p>
                    </div>
                    <div className="bg-white border border-orange-100 rounded-xl rounded-tl-sm px-3 py-2 shadow-sm">
                      <p className="text-stone-700 text-[11px]">Parents baat karein is weekend? 💑</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {FEATURES.map((f, i) => (
              <div key={i}
                className="bg-[#fffaf6] rounded-2xl p-4 sm:p-5 border border-orange-100
                           hover:border-orange-300 hover:shadow-md hover:shadow-orange-50
                           transition-all duration-300">
                <div className={`w-10 h-10 ${f.bg} rounded-xl flex items-center justify-center mb-3`}>
                  <f.icon className={`w-5 h-5 ${f.ic}`}/>
                </div>
                <h4 className="text-sm font-bold text-[#431407] mb-0.5">{t(f.title, f.hindi)}</h4>
                <p className="text-[10px] text-orange-500 font-medium mb-2">{lang === 'hi' ? f.title : f.hindi}</p>
                <p className="text-xs text-stone-400 leading-relaxed">{t(f.desc, f.descHi)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PLANS STRIP ── */}
      <section className="py-14 sm:py-16 px-4 sm:px-8 bg-[#fffaf6] border-y border-orange-100">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            {ACTIVE_PROMO.active && (
              <div className="inline-flex items-center gap-1.5 bg-gradient-to-r from-[#fff3e6] to-[#ffe4e6] border border-orange-300 text-[#9a3412] text-xs font-extrabold px-3.5 py-1 rounded-full mb-3">
                🎉 {t(ACTIVE_PROMO.nameEn, ACTIVE_PROMO.nameHi)}
              </div>
            )}
            <h2 className="text-2xl sm:text-3xl font-black text-[#431407]"
              style={{ fontFamily:'Georgia,serif' }}>
              {t('Start Free —', 'शुरुआत मुफ्त —')} <em style={{ fontStyle:'italic', fontWeight:300 }}>{t('Always.', 'हमेशा के लिए।')}</em>
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                name: 'Free', hindi: 'मुफ्त', price: '₹0', oldPrice: '', period: t('forever', 'हमेशा'),
                features: lang === 'hi'
                  ? ['सत्यापित प्रोफाइल व 5 फोटो', 'गोत्र मिलान व PNG बायोडाटा कार्ड', 'समाज परिचय सम्मेलन पंजीयन', '2 प्रस्ताव / दिन व मैच चैट']
                  : ['Verified profile & 5 photos', 'Gotra check & PNG biodata card', 'Samaj Sammelan registration', '2 interests/day & match chat'],
                highlight: false,
              },
              {
                name: 'Silver', hindi: 'सिल्वर',
                price: `₹${PLAN_PRICING.silver[1]}`,
                oldPrice: ACTIVE_PROMO.active ? `₹${REGULAR_PLAN_PRICING.silver[1]}` : '',
                period: t('/month', '/माह'),
                features: lang === 'hi'
                  ? ['Free की सभी सुविधाएँ', 'अपने समाज की अनलिमिटेड प्रोफाइल', 'अनलिमिटेड प्रस्ताव व साफ HD फोटो', 'संपर्क नंबर देखें व प्राथमिकता']
                  : ['Everything in Free', 'Unlimited own Samaj profiles', 'Unlimited interests & HD photos', 'View contact numbers'],
                highlight: true,
              },
              {
                name: 'Gold', hindi: 'गोल्ड',
                price: `₹${PLAN_PRICING.gold[1]}`,
                oldPrice: ACTIVE_PROMO.active ? `₹${REGULAR_PLAN_PRICING.gold[1]}` : '',
                period: t('/month', '/माह'),
                features: lang === 'hi'
                  ? ['Silver की सभी सुविधाएँ', 'सभी 11+ समाजों की प्रोफाइल', 'ऐप से सीधी वॉइस कॉल 📞', 'प्रोफाइल विजिटर व गोल्ड बैज ✦']
                  : ['Everything in Silver', 'Browse ALL 11+ communities', 'Direct Voice Calls 📞', 'Profile viewers & Gold badge ✦'],
                highlight: false,
              },
            ].map(plan => (
              <div key={plan.name}
                className={`rounded-3xl p-5 border-2 transition-all card-interactive
                  ${plan.highlight
                    ? 'bg-gradient-to-b from-white via-[#fff8f3] to-[#ffedd5] border-[#ea580c] shadow-md shadow-orange-100'
                    : plan.name === 'Gold'
                      ? 'bg-gradient-to-br from-[#fffbeb] via-[#fff5d6] to-[#ffedd5] border-amber-300'
                      : 'bg-white border-orange-100'}`}>
                {plan.highlight && (
                  <div className="inline-block bg-gradient-to-r from-[#c2410c] to-rose-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-3">
                    {ACTIVE_PROMO.active ? t('✦ Save Up to 80%', '✦ 80% तक बचत') : t('✦ Most Popular', '✦ सबसे लोकप्रिय')}
                  </div>
                )}
                <div className="text-xs font-bold mb-1 text-[#c2410c]">
                  {plan.name} · {plan.hindi}
                </div>
                <div className="font-black mb-4 text-[#431407] flex items-baseline gap-2"
                  style={{ fontFamily:'Georgia,serif' }}>
                  <span className="text-3xl">{plan.price}</span>
                  {plan.oldPrice && (
                    <span className="text-sm line-through text-stone-400 font-semibold">{plan.oldPrice}</span>
                  )}
                  <span className="text-sm font-normal text-stone-500">
                    {plan.period}
                  </span>
                </div>
                <div className="space-y-2 mb-5">
                  {plan.features.map(f => (
                    <div key={f} className="flex items-center gap-2 text-xs text-stone-600">
                      <Check className="w-3.5 h-3.5 flex-shrink-0 text-emerald-600"/>
                      {f}
                    </div>
                  ))}
                </div>
                <Link href="/premium"
                  className={`block text-center text-sm font-bold py-2.5 rounded-xl transition-all
                    ${plan.highlight
                      ? 'bg-gradient-to-r from-[#c2410c] to-rose-600 text-white hover:from-[#9a3412] hover:to-rose-700'
                      : plan.price === '₹0'
                        ? 'bg-[#fffaf6] border border-orange-200 text-orange-700 hover:bg-orange-50'
                        : 'bg-gradient-to-r from-amber-500 to-[#c2410c] text-white hover:from-amber-600 hover:to-[#9a3412]'}`}>
                  {plan.price === '₹0'
                    ? t('Get Started Free', 'मुफ्त शुरू करें')
                    : t(`Upgrade to ${plan.name}`, `${plan.hindi} प्लान लें`)}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── TRUST BAR ── */}
      <section className="py-10 px-4 sm:px-8 bg-white border-b border-orange-100">
        <div className="max-w-4xl mx-auto grid grid-cols-3 sm:grid-cols-5 gap-4 sm:gap-0 sm:divide-x divide-orange-100">
          {[
            { icon:'✅', v:'100%',  l: t('Human Reviewed', 'मानव सत्यापित'), h: t('मानव सत्यापित', 'Human Reviewed') },
            { icon:'💬', v:'Live',  l: t('Real-time Chat', 'लाइव चैट'), h: t('लाइव चैट', 'Real-time Chat') },
            { icon:'🆓', v:'₹0',   l: t('Free to Join', 'मुफ्त रजिस्टर'), h: t('मुफ्त रजिस्टर', 'Free to Join') },
            { icon:'🏘️', v:'11+',  l: t('Communities', 'सभी समाज'), h: t('समाज', 'Communities') },
            { icon:'⚡', v:'2m',   l: t('Biodata Fill', 'बायोडाटा फिल'), h: t('त्वरित रजिस्टर', 'Quick Setup') },
          ].map((item, i) => (
            <div key={i} className="text-center px-3 py-2">
              <div className="text-2xl mb-1">{item.icon}</div>
              <div className="text-lg font-black text-[#7c2d12]"
                style={{ fontFamily:'Georgia,serif' }}>{item.v}</div>
              <div className="text-[10px] text-stone-400 font-medium uppercase tracking-wide">{item.l}</div>
              <div className="text-[9px] text-orange-400">{item.h}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── FINAL CTA (Warm Vibrant Mixed Sunrise) ── */}
      <section className="py-14 sm:py-20 px-4 sm:px-8 bg-gradient-to-br from-[#fff3e6] via-[#ffe4e6]/80 to-[#fef3c7] border-t border-orange-200/70 text-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage:'radial-gradient(circle,rgba(234,88,12,0.22) 1px,transparent 1px)', backgroundSize:'26px 26px' }}/>
        <div className="relative z-10 max-w-xl mx-auto">
          <span className="inline-block bg-white/80 border border-orange-200 text-[#c2410c] text-[11px] font-bold tracking-[2px] uppercase px-3 py-1 rounded-full mb-4">
            {t('Start Today', 'आज ही शुरू करें')}
          </span>
          <h2 className="text-4xl sm:text-5xl font-black text-[#431407] leading-tight mb-4"
            style={{ fontFamily:'Georgia,serif', letterSpacing:'-2px' }}>
            {t('Your forever', 'आपका जीवनसाथी')}<br/>
            <em className="text-[#e11d48]" style={{ fontStyle:'italic', fontWeight:300 }}>
              {t('starts right here.', 'यहाँ से शुरू होता है।')}
            </em>
          </h2>
          <p className="text-stone-600 text-sm mb-8 max-w-xs mx-auto leading-relaxed">
            {t('Join verified families across India. 2 minutes to register. Free forever.', 'सत्यापित परिवारों से जुड़ें। 2 मिनट में रजिस्ट्रेशन। हमेशा मुफ्त।')}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href={isLoggedIn ? '/dashboard' : '/login?next=/onboard'}
              className="w-full sm:w-auto flex items-center justify-center gap-2
                         bg-gradient-to-r from-[#c2410c] to-rose-600 text-white font-bold text-base px-10 py-4
                         rounded-2xl hover:from-[#9a3412] hover:to-rose-700 transition-all
                         hover:-translate-y-0.5 shadow-lg shadow-orange-200">
              {isLoggedIn
                ? t('Open My Dashboard →', 'मेरा डैशबोर्ड खोलें →')
                : t('Create Free Profile →', 'मुफ्त प्रोफाइल बनाएं →')}
            </Link>
            <Link href="/profiles"
              className="text-[#9a3412] hover:text-[#c2410c] text-sm font-bold transition-colors py-3 px-4">
              {t('Browse profiles ↗', 'प्रोफाइल देखें ↗')}
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}