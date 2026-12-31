'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import Logo from '@/components/Logo'
import { COMMUNITIES, getCommunityLogo } from '@/lib/communities'
import { WEDLY_WHATSAPP_NUMBER } from '@/lib/pricing'
import { useLang } from '@/components/LanguageProvider'
import {
  Calendar, Video, Youtube, Users, Send,
  Loader2, ArrowLeft, Phone, User, GraduationCap,
  Briefcase, Home, Heart, ArrowDown
} from 'lucide-react'
import toast from 'react-hot-toast'

type EventData = {
  id: string
  slug: string
  title: string
  title_hindi: string
  description: string
  organizer: string
  community: string
  event_date: string
  google_meet: string
  youtube_live: string
  banner_url?: string | null
  venue: string
  status: string
  registration_count?: number
}

type FormData = {
  candidate_type: string
  name: string
  father_name: string
  mother_name: string
  date_of_birth: string
  birth_place: string
  birth_time: string
  height: string
  education: string
  occupation: string
  siblings_detail: string
  address: string
  mobile: string
}

const INITIAL_FORM: FormData = {
  candidate_type: '',
  name: '',
  father_name: '',
  mother_name: '',
  date_of_birth: '',
  birth_place: '',
  birth_time: '',
  height: '',
  education: '',
  occupation: '',
  siblings_detail: '',
  address: '',
  mobile: '',
}

function getCommunityHindi(value: string) {
  const match = COMMUNITIES.find(c => c.value === value)
  return match?.hindi || value.replace(/_/g, ' ')
}

function EventHeader({
  organizer,
  community,
  logoUrl,
  sticky = false,
}: {
  organizer: string
  community: string
  logoUrl: string | null
  sticky?: boolean
}) {
  return (
    <header
      className={`bg-white/95 backdrop-blur-xl border-b border-orange-100 px-4 py-2.5 sm:py-3 ${
        sticky ? 'sticky top-0 z-30' : ''
      }`}
    >
      <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={organizer}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-amber-200 shadow-sm flex-shrink-0 bg-[#faf7f2]"
            />
          ) : (
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#7c2d12] to-[#c2410c] text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
              {organizer?.charAt(0) || 'स'}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#431407] truncate" style={{ fontFamily: 'Georgia,serif' }}>
              {organizer}
            </p>
            <p className="text-[10px] sm:text-[11px] text-[#9a3412]/80 font-medium truncate">
              {getCommunityHindi(community)} · परिचय सम्मेलन
            </p>
          </div>
        </div>

        <Link href="/"
          className="text-xs text-stone-600 hover:text-[#9a3412] font-medium px-3 py-1.5 rounded-xl border border-stone-200/80 hover:border-orange-200 hover:bg-orange-50/70 transition-colors flex-shrink-0">
          होम
        </Link>
      </div>
    </header>
  )
}

function EventPartnerFooter({ organizer }: { organizer?: string }) {
  const organizerWa = `https://wa.me/${WEDLY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Namaste Wedly Team! We want to host our Samaj Parichay Sammelan registration form & digital Patrika free on Wedly.'
  )}`
  return (
    <>
      <section className="relative z-10 px-4 pb-10">
        <div className="max-w-2xl mx-auto bg-gradient-to-r from-[#fff3e6] via-white to-[#fef3c7] border border-orange-200 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#c2410c] mb-1">
              For Samaj Organizers &amp; Sansthas · 100% Free
            </p>
            <h3 className="font-black text-base text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
              अगले परिचय सम्मेलन का ऑनलाइन पंजीयन व PDF पत्रिका मुफ्त पाएं
            </h3>
            <p className="text-xs text-stone-600 mt-1">
              Zero Excel tension — custom form link, printable Patrika &amp; Excel sheet free for every Samaj committee.
            </p>
          </div>
          <a
            href={organizerWa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-4 py-3 rounded-xl shadow-sm flex-shrink-0"
          >
            Host Your Event Free →
          </a>
        </div>
      </section>
      <footer className="relative z-10 bg-[#1a0800] text-white pt-10 pb-24 md:pb-10 px-4">
        <div className="max-w-2xl mx-auto text-center">
          <p className="text-orange-300/40 text-[10px] font-semibold tracking-[3px] uppercase mb-3">
            Partnered With
          </p>
          <Logo variant="light" size="md" showTagline className="justify-center mb-4" />
          {organizer && (
            <p className="text-white/40 text-xs mb-1">
              आयोजक: <strong className="text-orange-300/70">{organizer}</strong>
            </p>
          )}
          <div className="flex items-center justify-center gap-4 text-[11px] text-orange-200/70 mt-2 mb-2">
            <Link href="/biodata-maker" className="hover:text-white underline">
              Free WhatsApp Biodata Card
            </Link>
            <span>·</span>
            <Link href="/samaj" className="hover:text-white underline">
              Samaj Matrimony Directory
            </Link>
          </div>
          <p className="text-white/20 text-[10px]">
            © 2026 Wedly · Community Events Platform · wedly.co.in
          </p>
        </div>
      </footer>
    </>
  )
}

export default function EventPage() {
  const { t } = useLang()
  const [events, setEvents]           = useState<EventData[]>([])
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [loading, setLoading]         = useState(true)
  const [form, setForm]               = useState<FormData>(INITIAL_FORM)
  const [submitting, setSubmitting]   = useState(false)
  const [submitted, setSubmitted]     = useState(false)
  const [loadError, setLoadError]     = useState<string | null>(null)
  const formRef = useRef<HTMLElement | null>(null)

  const event = events[selectedIdx] || null

  useEffect(() => {
    loadEvents()
  }, [])

  async function loadEvents() {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: Record<string, string> = {}
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`
      }
      const params = new URLSearchParams(window.location.search)
      const qs = params.toString()
      const res = await fetch(`/api/events${qs ? `?${qs}` : ''}`, { cache: 'no-store', headers })
      const data = await res.json()
      if (res.ok) {
        setEvents(data.events || [])
        setLoadError(null)
      } else {
        setLoadError(data.error || 'Failed to load events')
      }
    } catch {
      setLoadError('कार्यक्रम की जानकारी लोड नहीं हो सकी।')
      toast.error('कार्यक्रम की जानकारी लोड नहीं हो सकी।')
    } finally {
      setLoading(false)
    }
  }

  function updateForm(field: keyof FormData, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function scrollToForm() {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!event) return

    if (!form.candidate_type) { toast.error('कृपया युवक / युवती चुनें'); return }
    if (!form.name.trim()) { toast.error('कृपया नाम भरें'); return }
    if (!form.father_name.trim()) { toast.error('कृपया पिता का नाम भरें'); return }
    if (!form.mother_name.trim()) { toast.error('कृपया माता का नाम भरें'); return }
    if (!form.date_of_birth) { toast.error('कृपया जन्मतिथि भरें'); return }
    if (!form.education.trim()) { toast.error('कृपया शिक्षा भरें'); return }
    if (!form.occupation.trim()) { toast.error('कृपया जॉब / व्यवसाय भरें'); return }
    if (!form.address.trim()) { toast.error('कृपया पता भरें'); return }
    if (!form.mobile.trim() || !/^[6-9]\d{9}$/.test(form.mobile.replace(/\D/g, ''))) {
      toast.error('कृपया सही 10 अंकों का मोबाइल नंबर भरें'); return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/events/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, event_id: event.id }),
      })
      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || 'पंजीयन में समस्या आई')
        return
      }

      setSubmitted(true)
      setEvents(prev =>
        prev.map((ev, i) =>
          i === selectedIdx
            ? { ...ev, registration_count: (ev.registration_count || 0) + 1 }
            : ev
        )
      )
      toast.success('पंजीयन सफलतापूर्वक पूरा हुआ!')
    } catch {
      toast.error('कुछ गड़बड़ हुई। कृपया पुनः प्रयास करें।')
    } finally {
      setSubmitting(false)
    }
  }

  function formatDateParts(dateStr: string) {
    const cleanDate = dateStr.slice(0, 10)
    const date = new Date(cleanDate + 'T00:00:00')
    return {
      dateText: date.toLocaleDateString('hi-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      weekday: date.toLocaleDateString('hi-IN', { weekday: 'long' }),
    }
  }

  function daysUntil(dateStr: string) {
    const cleanDate = dateStr.slice(0, 10)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const target = new Date(cleanDate + 'T00:00:00')
    const diff = target.getTime() - today.getTime()
    return Math.round(diff / (1000 * 60 * 60 * 24))
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-[3px] border-orange-200 border-t-orange-600 rounded-full animate-spin mx-auto mb-4" />
          <p className="text-stone-400 text-sm">कार्यक्रम लोड हो रहा है...</p>
        </div>
      </div>
    )
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-[#fffaf6] flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="text-center max-w-sm">
            <div className="text-5xl mb-4">📅</div>
            <h2 className="text-xl font-bold text-[#431407] mb-2" style={{ fontFamily: 'Georgia,serif' }}>
              {loadError
                ? t('Unable to load events', 'डेटा लोड करने में समस्या')
                : t('No Event Scheduled for Your Community', 'आपके समाज का कोई कार्यक्रम निर्धारित नहीं')}
            </h2>
            <p className="text-stone-400 text-sm mb-6">
              {loadError
                ? loadError
                : t(
                    'There is no upcoming event scheduled for your community right now. Check back soon!',
                    'अभी आपके समाज का कोई आगामी कार्यक्रम नहीं है। नए कार्यक्रम की जानकारी के लिए जुड़े रहें।'
                  )}
            </p>
            <Link href="/dashboard"
              className="inline-flex items-center gap-2 text-sm font-semibold text-orange-600 hover:text-orange-700">
              <ArrowLeft className="w-4 h-4" /> {t('Back to Wedly', 'Wedly होम पेज')}
            </Link>
          </div>
        </div>
        <EventPartnerFooter />
      </div>
    )
  }

  const { dateText, weekday } = formatDateParts(event.event_date)
  const days = daysUntil(event.event_date)
  const regCount = event.registration_count ?? 0
  const daysLabel = days > 0 ? `${days} दिन शेष` : days === 0 ? 'आज कार्यक्रम है' : 'संपन्न'
  const eventLogo = event.banner_url || getCommunityLogo(event.community)

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#fffaf6] flex flex-col">
        <EventHeader organizer={event.organizer} community={event.community} logoUrl={eventLogo} />

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-orange-100 shadow-lg p-7 text-center">
            {eventLogo ? (
              <div className="flex justify-center mb-4">
                <div className="p-1 rounded-full bg-gradient-to-br from-amber-200/80 via-orange-100 to-amber-300/70 shadow-sm">
                  <div className="w-20 h-20 rounded-full overflow-hidden bg-[#faf7f2] ring-2 ring-white">
                    <img src={eventLogo} alt={event.organizer} className="w-full h-full object-cover" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center text-3xl mx-auto mb-5">
                ✅
              </div>
            )}
            <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-3 py-1 rounded-full mb-3">
              ✅ पंजीयन प्राप्त हुआ
            </div>
            <h2 className="text-2xl font-black text-[#431407] mb-2" style={{ fontFamily: 'Georgia,serif' }}>
              पंजीयन सफल रहा!
            </h2>
            <p className="text-stone-500 text-sm leading-relaxed mb-6">
              आपका पंजीयन <strong className="text-[#9a3412]">{event.title_hindi || event.title}</strong> के लिए सफलतापूर्वक प्राप्त हो गया है।
              यह जानकारी विवाह परिचय पत्रिका में प्रकाशित की जाएगी।
            </p>

            <div className="bg-[#fffaf6] border border-orange-100 rounded-2xl p-4 mb-6 text-left">
              <p className="text-xs text-[#9a3412] font-semibold mb-1.5">📅 कार्यक्रम विवरण</p>
              <p className="text-sm text-stone-800 font-semibold">{dateText} ({weekday})</p>
              <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t border-orange-100/80">
                {event.google_meet && (
                  <a href={event.google_meet} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-semibold">
                    <Video className="w-3.5 h-3.5" /> Google Meet से जुड़ें
                  </a>
                )}
                {event.youtube_live && (
                  <a href={event.youtube_live} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-red-600 hover:text-red-700 font-semibold">
                    <Youtube className="w-3.5 h-3.5" /> YouTube Live
                  </a>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button onClick={() => { setSubmitted(false); setForm(INITIAL_FORM) }}
                className="text-sm font-semibold text-[#c2410c] hover:text-[#9a3412] py-2">
                एक और पंजीयन करें →
              </button>
              <Link href="/"
                className="text-sm text-stone-400 hover:text-stone-600 py-1.5">
                Wedly होम पेज पर जाएं
              </Link>
            </div>
          </div>
        </div>

        <EventPartnerFooter organizer={event.organizer} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fffaf6] relative">
      {/* Subtle warm ambient background */}
      <div className="fixed inset-x-0 top-0 h-80 pointer-events-none select-none overflow-hidden z-0">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[320px] rounded-full opacity-25"
          style={{ background: 'radial-gradient(circle, #fed7aa 0%, transparent 70%)' }} />
      </div>

      <EventHeader organizer={event.organizer} community={event.community} logoUrl={eventLogo} sticky />

      {/* Event Switcher (shown only when multiple active events exist) */}
      {events.length > 1 && (
        <div className="relative z-10 max-w-2xl mx-auto px-4 pt-5">
          <p className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider mb-2">
            आगामी कार्यक्रम चुनें
          </p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {events.map((ev, idx) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => {
                  setSelectedIdx(idx)
                  setSubmitted(false)
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all
                  ${idx === selectedIdx
                    ? 'bg-[#9a3412] text-white border-[#9a3412] shadow-sm'
                    : 'bg-white text-stone-600 border-orange-100 hover:border-orange-300'}`}
              >
                {ev.title_hindi || ev.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Invitation Hero Card */}
      <section className="relative z-10 max-w-2xl mx-auto px-4 pt-6 sm:pt-8 pb-6">
        <div className="bg-white rounded-3xl border border-orange-200/80 shadow-[0_12px_40px_rgba(124,45,18,0.06)] overflow-hidden">
          {/* Top festive border ribbon */}
          <div className="h-1.5 bg-gradient-to-r from-[#7c2d12] via-[#ea580c] to-[#f59e0b]" />

          <div className="p-6 sm:p-8 text-center">
            {/* Community / Event Emblem Logo */}
            {eventLogo && (
              <div className="flex justify-center mb-5">
                <div className="p-1.5 rounded-full bg-gradient-to-br from-amber-200/80 via-orange-100 to-amber-300/70 shadow-[0_10px_30px_rgba(124,45,18,0.12)]">
                  <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full overflow-hidden bg-[#faf7f2] ring-2 ring-white">
                    <img
                      src={eventLogo}
                      alt={event.organizer}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Organizer tag */}
            <div className="inline-flex items-center gap-2 bg-orange-50/90 border border-orange-200/80
                            px-4 py-1.5 rounded-full mb-4">
              <span className="text-xs font-semibold text-[#7c2d12]">
                {event.organizer} द्वारा · सादर आमंत्रण
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-[#431407] leading-snug mb-3"
              style={{ fontFamily: 'Georgia,serif' }}>
              {event.title_hindi || event.title}
            </h1>

            {/* Subtle ornamental divider */}
            <div className="flex items-center justify-center gap-3 my-4">
              <span className="h-px w-12 bg-gradient-to-r from-transparent to-orange-300" />
              <span className="text-orange-500 text-xs">✦</span>
              <span className="h-px w-12 bg-gradient-to-l from-transparent to-orange-300" />
            </div>

            <p className="text-sm sm:text-base text-stone-600 max-w-lg mx-auto leading-relaxed mb-7">
              {event.description}
            </p>

            {/* 4 Clean Info Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7 text-left sm:text-center">
              <div className="bg-[#fffaf6] rounded-2xl p-3.5 border border-orange-100">
                <div className="w-8 h-8 rounded-xl bg-orange-100/80 text-[#c2410c] flex items-center justify-center sm:mx-auto mb-2.5">
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="text-[11px] text-stone-400 font-medium mb-0.5">दिनांक</div>
                <div className="text-xs sm:text-[13px] font-bold text-[#431407] leading-snug">{dateText}</div>
                <div className="text-[11px] text-[#c2410c] font-medium mt-1">
                  {weekday} · {daysLabel}
                </div>
              </div>

              <div className="bg-[#fffaf6] rounded-2xl p-3.5 border border-orange-100">
                <div className="w-8 h-8 rounded-xl bg-amber-100/80 text-amber-700 flex items-center justify-center sm:mx-auto mb-2.5">
                  <Video className="w-4 h-4" />
                </div>
                <div className="text-[11px] text-stone-400 font-medium mb-0.5">माध्यम</div>
                <div className="text-xs sm:text-[13px] font-bold text-[#431407] leading-snug">
                  {event.venue || 'ऑनलाइन सम्मेलन'}
                </div>
                <div className="text-[11px] text-stone-500 mt-1">Google Meet व YouTube</div>
              </div>

              <div className="bg-[#fffaf6] rounded-2xl p-3.5 border border-orange-100">
                <div className="w-8 h-8 rounded-xl bg-rose-100/80 text-rose-700 flex items-center justify-center sm:mx-auto mb-2.5">
                  <Heart className="w-4 h-4" />
                </div>
                <div className="text-[11px] text-stone-400 font-medium mb-0.5">समाज</div>
                <div className="text-xs sm:text-[13px] font-bold text-[#431407] leading-snug">
                  {getCommunityHindi(event.community)}
                </div>
                <div className="text-[11px] text-stone-500 mt-1">युवक-युवती परिचय</div>
              </div>

              <div className="bg-[#fffaf6] rounded-2xl p-3.5 border border-orange-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-100/80 text-emerald-700 flex items-center justify-center sm:mx-auto mb-2.5">
                  <Users className="w-4 h-4" />
                </div>
                <div className="text-[11px] text-stone-400 font-medium mb-0.5">पंजीयन</div>
                <div className="text-xs sm:text-[13px] font-bold text-[#431407] leading-snug">
                  {regCount > 0 ? `${regCount} पंजीकृत` : 'निःशुल्क'}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium mt-1">
                  {regCount > 0 ? 'निःशुल्क · जारी है' : 'पंजीयन प्रारंभ'}
                </div>
              </div>
            </div>

            {/* Primary CTA + Meeting Links (calm, cohesive, no blinking) */}
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={scrollToForm}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2
                           bg-gradient-to-r from-[#9a3412] to-[#c2410c]
                           hover:from-[#7c2d12] hover:to-[#9a3412]
                           text-white font-semibold text-sm sm:text-base px-8 py-3.5 rounded-2xl
                           shadow-md shadow-orange-200/70 transition-all hover:-translate-y-0.5">
                <span>पंजीयन फॉर्म भरें</span>
                <ArrowDown className="w-4 h-4" />
              </button>

              {(event.google_meet || event.youtube_live) && (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full sm:w-auto pt-1">
                  {event.google_meet && (
                    <a href={event.google_meet} target="_blank" rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2
                                 bg-white border border-stone-200 hover:border-blue-300 hover:bg-blue-50/40
                                 text-stone-700 font-medium text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Video className="w-3.5 h-3.5" />
                      </span>
                      Google Meet लिंक
                    </a>
                  )}
                  {event.youtube_live && (
                    <a href={event.youtube_live} target="_blank" rel="noopener noreferrer"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2
                                 bg-white border border-stone-200 hover:border-red-300 hover:bg-red-50/40
                                 text-stone-700 font-medium text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all">
                      <span className="w-6 h-6 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                        <Youtube className="w-3.5 h-3.5" />
                      </span>
                      YouTube लाइव प्रसारण
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Warm notice footer */}
          <div className="bg-orange-50/70 border-t border-orange-100 px-5 py-3 text-center">
            <p className="text-xs text-[#7c2d12]/85 font-medium">
              📖 पंजीयन में दी गई जानकारी <strong className="font-semibold">विवाह परिचय पत्रिका में प्रकाशित</strong> की जाएगी।
            </p>
          </div>
        </div>
      </section>

      {/* Registration Form */}
      <section ref={formRef} className="relative z-10 max-w-2xl mx-auto px-4 pb-16 scroll-mt-20" id="register">
        <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-orange-100
                                                  shadow-xl overflow-hidden">

          {/* Form header */}
          <div className="bg-[#7c2d12] px-6 py-5 relative overflow-hidden">
            <div className="absolute inset-0 opacity-[0.07]"
              style={{ backgroundImage: 'radial-gradient(circle,rgba(255,255,255,0.4) 1px,transparent 1px)', backgroundSize: '18px 18px' }} />
            <div className="relative z-10">
              <h2 className="text-xl font-black text-white mb-1" style={{ fontFamily: 'Georgia,serif' }}>
                📝 पंजीयन फॉर्म
              </h2>
              <p className="text-orange-200/70 text-xs">
                यह जानकारी विवाह परिचय पत्रिका में प्रकाशित की जाएगी।
              </p>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Candidate type */}
            <div>
              <label className="block text-sm font-semibold text-stone-700 mb-2">
                युवक / युवती <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { value: 'युवक', emoji: '🤵', label: 'युवक (Groom)' },
                  { value: 'युवती', emoji: '👰', label: 'युवती (Bride)' },
                ].map(opt => (
                  <button key={opt.value} type="button"
                    onClick={() => updateForm('candidate_type', opt.value)}
                    className={`flex items-center justify-center gap-2 py-3.5 rounded-xl border-2
                                text-sm font-bold transition-all
                      ${form.candidate_type === opt.value
                        ? 'border-orange-500 bg-orange-50 text-orange-700 shadow-sm'
                        : 'border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-50'}`}>
                    <span className="text-xl">{opt.emoji}</span>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Name */}
            <div>
              <label className="label">नाम (Name) <span className="text-red-500">*</span></label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
                <input type="text" value={form.name}
                  onChange={e => updateForm('name', e.target.value)}
                  placeholder="पूरा नाम"
                  className="input pl-10" />
              </div>
            </div>

            {/* Father & Mother name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">पिता का नाम <span className="text-red-500">*</span></label>
                <input type="text" value={form.father_name}
                  onChange={e => updateForm('father_name', e.target.value)}
                  placeholder="पिता का नाम"
                  className="input" />
              </div>
              <div>
                <label className="label">माता का नाम <span className="text-red-500">*</span></label>
                <input type="text" value={form.mother_name}
                  onChange={e => updateForm('mother_name', e.target.value)}
                  placeholder="माता का नाम"
                  className="input" />
              </div>
            </div>

            {/* DOB, Birth place, Birth time */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="label">जन्मतिथि <span className="text-red-500">*</span></label>
                <input type="date" value={form.date_of_birth}
                  onChange={e => updateForm('date_of_birth', e.target.value)}
                  className="input" />
              </div>
              <div>
                <label className="label">जन्म स्थान</label>
                <input type="text" value={form.birth_place}
                  onChange={e => updateForm('birth_place', e.target.value)}
                  placeholder="जैसे — जबलपुर"
                  className="input" />
              </div>
              <div>
                <label className="label">जन्म समय</label>
                <input type="text" value={form.birth_time}
                  onChange={e => updateForm('birth_time', e.target.value)}
                  placeholder="जैसे — सुबह 10:30"
                  className="input" />
              </div>
            </div>

            {/* Height */}
            <div>
              <label className="label">ऊँचाई (Height)</label>
              <input type="text" value={form.height}
                onChange={e => updateForm('height', e.target.value)}
                placeholder="जैसे — 5'8&quot; या 173 cm"
                className="input" />
            </div>

            {/* Education */}
            <div>
              <label className="label">शिक्षा (Education) <span className="text-red-500">*</span></label>
              <div className="relative">
                <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
                <input type="text" value={form.education}
                  onChange={e => updateForm('education', e.target.value)}
                  placeholder="जैसे — B.Tech, MBA, BA"
                  className="input pl-10" />
              </div>
            </div>

            {/* Occupation */}
            <div>
              <label className="label">जॉब / व्यवसाय <span className="text-red-500">*</span></label>
              <div className="relative">
                <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
                <input type="text" value={form.occupation}
                  onChange={e => updateForm('occupation', e.target.value)}
                  placeholder="जैसे — Software Engineer, Teacher, Business"
                  className="input pl-10" />
              </div>
            </div>

            {/* Siblings */}
            <div>
              <label className="label">भाई-बहनों का विवरण</label>
              <textarea value={form.siblings_detail}
                onChange={e => updateForm('siblings_detail', e.target.value)}
                placeholder="जैसे — 1 भाई (विवाहित), 2 बहनें (विवाहित)"
                rows={2}
                className="input resize-none" />
            </div>

            {/* Address */}
            <div>
              <label className="label">पता (Address) <span className="text-red-500">*</span></label>
              <div className="relative">
                <Home className="absolute left-3.5 top-3.5 w-4 h-4 text-stone-300" />
                <textarea value={form.address}
                  onChange={e => updateForm('address', e.target.value)}
                  placeholder="पूरा पता — मोहल्ला, शहर, जिला, राज्य"
                  rows={2}
                  className="input pl-10 resize-none" />
              </div>
            </div>

            {/* Mobile */}
            <div>
              <label className="label">मोबाइल नंबर <span className="text-red-500">*</span></label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
                <div className="absolute left-10 top-1/2 -translate-y-1/2 text-sm text-stone-400 font-medium">+91</div>
                <input type="tel" value={form.mobile}
                  onChange={e => updateForm('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  maxLength={10}
                  className="input pl-[4.5rem]" />
              </div>
            </div>

            {/* Submit */}
            <div className="pt-2">
              <button type="submit" disabled={submitting}
                className="w-full flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412]
                           text-white font-bold text-base py-4 rounded-2xl transition-all shadow-lg
                           shadow-orange-200 hover:-translate-y-0.5 active:translate-y-0
                           disabled:opacity-60 disabled:hover:translate-y-0">
                {submitting
                  ? <Loader2 className="w-5 h-5 animate-spin" />
                  : <><Send className="w-5 h-5" /> पंजीयन जमा करें</>}
              </button>
              <p className="text-center text-xs text-stone-400 mt-3">
                आपकी जानकारी सुरक्षित है। यह केवल परिचय पत्रिका के लिए उपयोग होगी।
              </p>
            </div>
          </div>
        </form>
      </section>

      <EventPartnerFooter organizer={event.organizer} />
    </div>
  )
}
