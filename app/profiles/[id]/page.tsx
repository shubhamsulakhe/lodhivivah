'use client'
import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import PremiumNudge from '@/components/PremiumNudge'
import Link from 'next/link'
import {
  Heart, MessageCircle, Phone, Crown, Shield,
  MapPin, Briefcase, GraduationCap, Users, Check,
  ChevronLeft, ChevronRight, Flag, Share2, CheckCheck,
  Calendar, Home, Star, Download, X, ZoomIn, ShieldCheck,
  Sparkles, Loader2
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import { Notifications } from '@/lib/notifications'
import { computeMatchInsight, formatWhatsAppBiodata } from '@/lib/matchScore'
import { getEffectivePlan } from '@/lib/subscriptions'
import { useLang } from '@/components/LanguageProvider'
import { useOnlineUsers } from '@/components/PresenceProvider'
import toast from 'react-hot-toast'

const COMMUNITY_LABELS: Record<string, string> = {
  lodhi_kshatriya: 'Lodhi Kshatriya',
  pawar_kunbi: 'Pawar Samaj',
  yadav: 'Yadav Samaj',
  kurmi: 'Kurmi Samaj',
  kirar: 'Kirar Samaj',
  teli: 'Teli Samaj',
  gond: 'Gond Samaj',
  rajput: 'Rajput Samaj',
  brahmin: 'Brahmin Samaj',
  kshatriya: 'Kshatriya Samaj',
  other: 'Other Community',
}

type DossierTab = 'overview' | 'family' | 'career'

export default function ProfileDetailPage() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const { lang, t } = useLang()
  const onlineUsers = useOnlineUsers()
  const profileId = params?.id as string

  const [profile, setProfile] = useState<any>(null)
  const [myProfile, setMyProfile] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [interest, setInterest] = useState<any>(null)
  const [chatId, setChatId] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [responding, setResponding] = useState(false)
  const [isBlocked, setIsBlocked] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [showContact, setShowContact] = useState(false)
  const [imgError, setImgError] = useState(false)
  const [gallery, setGallery] = useState<string[]>([])
  const [activePhotoIdx, setActivePhotoIdx] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [dossierTab, setDossierTab] = useState<DossierTab>('overview')
  const [aiReport, setAiReport] = useState<any>(null)
  const [loadingAiReport, setLoadingAiReport] = useState(false)

  useEffect(() => { loadAll() }, [profileId])

  async function loadAll() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    const { data: me } = await supabase
      .from('profiles').select('*').eq('user_id', user.id).maybeSingle()
    if (!me) { router.push('/onboard'); return }
    setMyProfile(me)

    const { data: prof } = await supabase
      .from('profiles').select('*').eq('id', profileId).single()
    if (!prof) { router.push('/profiles'); return }
    setProfile(prof)

    if (prof.user_id === process.env.NEXT_PUBLIC_ADMIN_USER_ID) {
      router.push('/profiles')
      return
    }

    const [{ data: photoRows }, { data: existingInterest }, { data: chat }, { data: block }] = await Promise.all([
      supabase
        .from('profile_photos')
        .select('photo_url, is_primary, sort_order')
        .eq('profile_id', prof.id)
        .order('is_primary', { ascending: false })
        .order('sort_order', { ascending: true }),
      supabase
        .from('interests').select('*')
        .or(`and(sender_id.eq.${me.id},receiver_id.eq.${prof.id}),and(sender_id.eq.${prof.id},receiver_id.eq.${me.id})`)
        .maybeSingle(),
      supabase
        .from('chats').select('id')
        .or(`and(user1_id.eq.${me.id},user2_id.eq.${prof.id}),and(user1_id.eq.${prof.id},user2_id.eq.${me.id})`)
        .maybeSingle(),
      supabase
        .from('blocks').select('id')
        .or(`and(blocker_id.eq.${me.id},blocked_id.eq.${prof.id}),and(blocker_id.eq.${prof.id},blocked_id.eq.${me.id})`)
        .maybeSingle(),
    ])

    const mergedUrls = Array.from(new Set([
      ...(photoRows?.map(p => p.photo_url) || []),
      ...(prof.photo_url ? [prof.photo_url] : []),
    ].filter(Boolean)))
    setGallery(mergedUrls)
    setActivePhotoIdx(0)
    setImgError(false)

    setChatId(chat?.id || null)
    if (existingInterest?.status === 'accepted' && !chat?.id) {
      setInterest(null)
    } else {
      setInterest(existingInterest)
    }
    setIsBlocked(!!block)

    try {
      await supabase.from('profile_views').insert({
        viewer_id: me.id, viewed_id: prof.id
      })
    } catch (_) { }

    if (prof.plan === 'gold') {
      await Notifications.profileViewed(prof.id, me.name, me.id)
    }

    setLoading(false)
  }

  async function sendInterest() {
    if (!myProfile || !profile || sending) return
    setSending(true)
    try {
      if (interest?.id && interest.status === 'rejected') {
        const { data, error } = await supabase
          .from('interests')
          .update({ status: 'pending', sender_id: myProfile.id, receiver_id: profile.id })
          .eq('id', interest.id)
          .select()
          .single()
        if (error) throw error
        setInterest(data)
      } else {
        const { data, error } = await supabase.from('interests').insert({
          sender_id: myProfile.id, receiver_id: profile.id, status: 'pending'
        }).select().single()
        if (error) throw error
        setInterest(data)
      }
      toast.success(t('Interest sent! 💝', 'प्रस्ताव भेजा गया! 💝'))
      await Notifications.interestReceived(profile.id, myProfile.name, myProfile.id)
    } catch (e: any) {
      if (e.message?.includes('unique')) toast.error(t('Interest already sent!', 'प्रस्ताव पहले ही भेजा जा चुका है!'))
      else toast.error(t('Failed to send interest', 'प्रस्ताव भेजने में समस्या आई'))
    } finally { setSending(false) }
  }

  async function respondHere(status: 'accepted' | 'rejected') {
    if (!interest?.id || !myProfile || !profile || responding) return
    setResponding(true)
    try {
      const { error } = await supabase.from('interests').update({ status }).eq('id', interest.id)
      if (error) throw error
      setInterest({ ...interest, status })
      toast.success(status === 'accepted' ? t('Matched! Chat unlocked 💬', 'रिश्ता स्वीकार हुआ! चैट शुरू करें 💬') : t('Interest declined', 'प्रस्ताव अस्वीकार किया गया'))

      if (status === 'accepted') {
        const { data: existing } = await supabase.from('chats').select('id')
          .or(`and(user1_id.eq.${myProfile.id},user2_id.eq.${profile.id}),and(user1_id.eq.${profile.id},user2_id.eq.${myProfile.id})`)
          .maybeSingle()
        if (existing?.id) {
          setChatId(existing.id)
        } else {
          const { data: created } = await supabase.from('chats').insert({
            user1_id: myProfile.id,
            user2_id: profile.id,
            last_message_at: new Date().toISOString(),
          }).select('id').single()
          if (created?.id) setChatId(created.id)
          await Notifications.interestAccepted(profile.id, myProfile.name, created?.id || '')
        }
      }
    } catch {
      toast.error(t('Could not update response', 'प्रतिक्रिया अपडेट नहीं हो सकी'))
    } finally {
      setResponding(false)
    }
  }

  async function handleReport(reason: string) {
    try {
      await supabase.from('notifications').insert({
        user_id: process.env.NEXT_PUBLIC_ADMIN_USER_ID || '',
        type: 'report',
        title: `🚨 Profile reported: ${profile?.name}`,
        body: reason,
        link: '/admin',
        read: false,
      })
    } catch (_) { }
    toast.success(t('Report submitted. We will review within 24 hours.', 'रिपोर्ट दर्ज हो गई। हमारी टीम 24 घंटे में जाँच करेगी।'))
    setShowReport(false)
  }

  function canViewContact() {
    return getEffectivePlan(myProfile).isPremium && interest?.status === 'accepted' && Boolean(chatId)
  }

  const isMutualMatch = interest?.status === 'accepted' && Boolean(chatId)
  const iSentInterest = interest?.sender_id === myProfile?.id && interest?.status !== 'rejected'
  const theySentInterest = interest?.sender_id === profile?.id && interest?.status === 'pending'

  const avatarColors: Record<string, [string, string]> = {
    A: ['#fce7f3', '#9d174d'], B: ['#ede9fe', '#4c1d95'], C: ['#d1fae5', '#065f46'],
    D: ['#fef9c3', '#713f12'], E: ['#dbeafe', '#1e40af'], M: ['#fce7f3', '#9d174d'],
    P: ['#fce7f3', '#9d174d'], R: ['#ede9fe', '#4c1d95'], S: ['#d1fae5', '#065f46'],
    V: ['#fef9c3', '#713f12'],
  }
  function getAvBg(name: string) {
    const k = name?.charAt(0)?.toUpperCase() || 'A'
    return avatarColors[k] || ['#f1f5f9', '#475569']
  }

  if (loading) return (
    <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
      <div className="text-center">
        <div className="w-10 h-10 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin mx-auto mb-3" />
        <p className="text-stone-400 text-sm">{t('Loading profile…', 'प्रोफाइल लोड हो रही है…')}</p>
      </div>
    </div>
  )

  if (!profile) return (
    <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
      <div className="text-center">
        <div className="text-5xl mb-4">🔍</div>
        <p className="font-semibold text-stone-700 mb-4">{t('Profile not found', 'प्रोफाइल नहीं मिली')}</p>
        <Link href="/profiles" className="text-orange-600 font-semibold hover:underline">
          {t('Browse profiles →', 'सभी प्रोफाइल देखें →')}
        </Link>
      </div>
    </div>
  )

  const [avBg, avColor] = getAvBg(profile.name)
  const communityLabel = COMMUNITY_LABELS[profile.community] || profile.community?.replace(/_/g, ' ') || 'Community'
  const insight = computeMatchInsight(myProfile, profile)
  const activePhotoUrl = gallery[activePhotoIdx] || profile.photo_url
  const isOnline = Boolean(profile?.id && onlineUsers.has(profile.id))

  function handleShareBiodata() {
    const text = formatWhatsAppBiodata(profile, window.location.href, lang)
    if (navigator.share) {
      navigator.share({ title: profile.name, text }).catch(() => {})
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
    }
  }

  async function loadAiReport() {
    if (!profile?.id || loadingAiReport) return
    setLoadingAiReport(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: 'compatibility',
          targetProfileId: profile.id,
          lang,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not analyze compatibility')
      setAiReport(data.report)
    } catch {
      toast.error(t('Could not load AI report right now', 'अभी AI रिपोर्ट तैयार नहीं हो सकी'))
    } finally {
      setLoadingAiReport(false)
    }
  }

  function renderActionDeck() {
    if (isBlocked) {
      return (
        <div className="bg-stone-50 rounded-2xl p-4 text-center border border-stone-200">
          <p className="text-stone-400 text-sm">{t('This profile is blocked', 'यह प्रोफाइल ब्लॉक है')}</p>
        </div>
      )
    }

    return (
      <div className="space-y-2.5">
        {theySentInterest ? (
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#431407] text-center bg-pink-50 border border-pink-200 rounded-xl py-1.5 px-3">
              💝 {t('Sent you a match interest!', 'इन्होंने आपको विवाह प्रस्ताव भेजा है!')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={responding}
                onClick={() => respondHere('accepted')}
                className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm py-3 rounded-2xl transition-colors shadow-sm disabled:opacity-60"
              >
                <Check className="w-4 h-4" /> {t('Accept', 'स्वीकारें')}
              </button>
              <button
                type="button"
                disabled={responding}
                onClick={() => respondHere('rejected')}
                className="px-4 py-3 rounded-2xl bg-stone-100 hover:bg-red-50 text-stone-600 hover:text-red-600 text-sm font-bold transition-colors disabled:opacity-60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : !interest || interest.status === 'rejected' ? (
          <button onClick={sendInterest} disabled={sending}
            className="w-full flex items-center justify-center gap-2 bg-[#c2410c]
                       hover:bg-[#9a3412] text-white font-bold text-sm py-3.5
                       rounded-2xl transition-all shadow-md shadow-orange-200
                       disabled:opacity-60 hover:-translate-y-0.5">
            {sending
              ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              : <><Heart className="w-4 h-4" /> {t('Send Interest', 'प्रस्ताव भेजें')}</>}
          </button>
        ) : isMutualMatch ? (
          <div className="w-full flex items-center justify-center gap-2
                          bg-emerald-50 border border-emerald-200 text-emerald-700
                          font-bold text-sm py-3 rounded-2xl cursor-default">
            <CheckCheck className="w-4 h-4" /> {t('Matched! 🎉', 'मैच हो गया! 🎉')}
          </div>
        ) : iSentInterest ? (
          <div className="w-full flex items-center justify-center gap-2
                          bg-orange-50 border border-orange-200 text-orange-700
                          font-bold text-sm py-3 rounded-2xl cursor-default">
            <Heart className="w-4 h-4 fill-orange-400" /> {t('Interest Sent ✓', 'प्रस्ताव भेजा गया ✓')}
          </div>
        ) : null}

        {chatId && (
          <Link href={`/chat/${chatId}`}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700
                       text-white font-bold text-sm py-3.5 rounded-2xl transition-all shadow-sm">
            <MessageCircle className="w-4 h-4" /> {t('Open Chat', 'चैट खोलें')}
          </Link>
        )}

        {isMutualMatch && (
          <div className={`rounded-2xl border overflow-hidden
            ${canViewContact() ? 'border-orange-200' : 'border-stone-200'}`}>
            {canViewContact() ? (
              showContact ? (
                <div className="p-4 bg-orange-50">
                  <p className="text-xs font-semibold text-stone-500 mb-1 uppercase tracking-wide">
                    {t('Contact Number', 'संपर्क नंबर')}
                  </p>
                  <p className="text-lg font-black text-[#431407]">
                    +91 {profile.phone}
                  </p>
                  <a href={`tel:+91${profile.phone}`}
                    className="mt-2.5 flex items-center justify-center gap-2 bg-[#c2410c]
                               text-white text-xs font-bold px-4 py-2.5 rounded-xl w-full
                               hover:bg-[#9a3412] transition-colors">
                    <Phone className="w-3.5 h-3.5" /> {t('Call Now', 'अभी कॉल करें')}
                  </a>
                </div>
              ) : (
                <button onClick={() => setShowContact(true)}
                  className="w-full flex items-center justify-center gap-2 p-3.5
                             text-orange-700 font-bold text-sm hover:bg-orange-50 transition-colors">
                  <Phone className="w-4 h-4" /> {t('View Contact', 'नंबर देखें')}
                </button>
              )
            ) : (
              <PremiumNudge type="contact" compact />
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fffaf6] overflow-x-hidden">
      <Navbar />
      <div className="pt-16">

        {/* Warm Ivory-Peach Top Header & Integrated Portrait Showcase */}
        <div className="bg-gradient-to-b from-[#fff1e6] via-[#fff7f0] to-[#fffaf6] border-b border-orange-100/80 pb-5">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-4">
            {/* Compact Top Action Bar */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <button onClick={() => router.back()}
                className="inline-flex items-center gap-1.5 bg-white hover:bg-orange-50 text-[#431407]
                           text-xs sm:text-sm font-bold px-3 py-2 rounded-xl border border-orange-200/80
                           shadow-sm transition-colors">
                <ChevronLeft className="w-4 h-4 text-[#c2410c]" /> {t('Back', 'वापस')}
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (navigator.share) {
                      navigator.share({ title: profile.name, url: window.location.href })
                    } else {
                      navigator.clipboard.writeText(window.location.href)
                      toast.success(t('Link copied!', 'लिंक कॉपी हो गया!'))
                    }
                  }}
                  aria-label={t('Share', 'शेयर')}
                  className="w-9 h-9 bg-white hover:bg-orange-50 rounded-xl flex items-center
                             justify-center text-[#7c2d12] transition-colors border border-orange-200/80 shadow-sm">
                  <Share2 className="w-4 h-4" />
                </button>
                <button onClick={() => setShowReport(true)}
                  aria-label={t('Report', 'रिपोर्ट')}
                  className="w-9 h-9 bg-white hover:bg-red-50 rounded-xl flex items-center
                             justify-center text-stone-500 hover:text-red-600 transition-colors border border-orange-200/80 shadow-sm">
                  <Flag className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Clean Responsive Identity & Multi-Photo Showcase Card */}
            <div className="bg-white rounded-3xl border border-orange-100 shadow-sm p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                {/* Main Portrait with inline multi-photo arrows */}
                <div className="w-full sm:w-44 flex-shrink-0 flex flex-col items-center">
                  <div className="relative w-44 h-48 sm:w-44 sm:h-48 rounded-2xl overflow-hidden border-2 border-orange-100 shadow-md bg-stone-100">
                    {activePhotoUrl && !imgError ? (
                      <button
                        type="button"
                        onClick={() => setLightboxOpen(true)}
                        className="w-full h-full block focus:outline-none group"
                        aria-label={t('Zoom photo', 'फोटो बड़ा करें')}
                      >
                        <img src={activePhotoUrl} onError={() => setImgError(true)}
                          className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-300"
                          alt={profile.name} />
                        <span className="absolute top-2 left-2 bg-black/60 text-white text-[10px] font-bold
                                         px-2 py-0.5 rounded-lg flex items-center gap-1">
                          <ZoomIn className="w-3 h-3" />
                          {gallery.length > 1 ? `${activePhotoIdx + 1}/${gallery.length}` : t('Zoom', 'देखें')}
                        </span>
                      </button>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-5xl font-black"
                        style={{ background: `linear-gradient(135deg,${avBg},${avBg}CC)`, color: avColor }}>
                        {profile.name?.charAt(0)}
                      </div>
                    )}

                    {/* Inline Carousel Arrows when multiple photos exist */}
                    {gallery.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActivePhotoIdx(i => (i - 1 + gallery.length) % gallery.length)
                            setImgError(false)
                          }}
                          aria-label={t('Previous photo', 'पिछली फोटो')}
                          className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center shadow"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActivePhotoIdx(i => (i + 1) % gallery.length)
                            setImgError(false)
                          }}
                          aria-label={t('Next photo', 'अगली फोटो')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center shadow"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    <div className={`absolute bottom-2 right-2 w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow-sm bg-emerald-500`}>
                      <Check className="w-3.5 h-3.5 text-white" />
                    </div>
                  </div>

                  {/* Fixed-Size Multi-Photo Thumbnail Strip (uses explicit valid w-11 h-11!) */}
                  {gallery.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5 mt-2.5 flex-wrap max-w-full">
                      {gallery.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => { setActivePhotoIdx(idx); setImgError(false) }}
                          className={`w-11 h-11 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all bg-stone-100
                            ${activePhotoIdx === idx
                              ? 'border-[#c2410c] ring-2 ring-orange-200 scale-105'
                              : 'border-orange-100 opacity-70 hover:opacity-100'}`}
                        >
                          <img src={url} alt={`${profile.name} ${idx + 1}`} className="w-full h-full object-cover block" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Identity Meta */}
                <div className="flex-1 min-w-0 text-center sm:text-left w-full">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1.5">
                    <h1 className="text-2xl sm:text-3xl font-black text-[#431407]"
                      style={{ fontFamily: 'Georgia,serif', letterSpacing: '-0.5px' }}>
                      {profile.name}
                    </h1>
                    {profile.plan === 'gold' && (
                      <span className="flex items-center gap-1 bg-amber-100 border border-amber-300
                                       text-amber-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
                        <Crown className="w-3 h-3 fill-amber-500 text-amber-700" /> Gold
                      </span>
                    )}
                    {profile.plan === 'silver' && (
                      <span className="bg-slate-100 border border-slate-300 text-slate-700
                                       text-xs font-bold px-2.5 py-0.5 rounded-full">Silver</span>
                    )}
                    {isOnline && (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-2.5 py-0.5 rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> {t('Online now', 'अभी ऑनलाइन')}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1.5 text-stone-500 text-xs sm:text-sm mb-3.5">
                    {profile.date_of_birth && (
                      <span className="flex items-center gap-1 font-medium text-stone-700">
                        <Calendar className="w-3.5 h-3.5 text-[#c2410c]" />
                        {getAge(profile.date_of_birth)} {t('years', 'वर्ष')}
                      </span>
                    )}
                    {profile.height_cm && (
                      <span>· {profile.height_cm} cm</span>
                    )}
                    {(profile.city || profile.state) && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#c2410c]" />
                        {[profile.city, profile.state].filter(Boolean).join(', ')}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mb-4">
                    {communityLabel && (
                      <span className="inline-flex items-center gap-1 bg-orange-50 text-[#9a3412] border border-orange-200 text-xs font-bold px-3 py-1 rounded-full">
                        🏘️ {communityLabel}
                      </span>
                    )}
                    {profile.sammelan_verified && (
                      <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-800 border border-purple-200 text-xs font-bold px-3 py-1 rounded-full">
                        🎊 {t('Sammelan Verified', 'सम्मेलन सत्यापित')}
                      </span>
                    )}
                    {insight.gotraSafe === true && (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-3 py-1 rounded-full">
                        <ShieldCheck className="w-3.5 h-3.5" /> {t('Gotra Safe', 'गोत्र सुरक्षित')}
                      </span>
                    )}
                    {insight.gotraSafe === false && (
                      <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-1 rounded-full">
                        ⚠ {t('Same Gotra', 'समान गोत्र')}
                      </span>
                    )}
                  </div>

                  {/* Quick Highlight Row right inside top card */}
                  <div className="grid grid-cols-2 gap-2 text-left">
                    {[
                      { label: t('Education', 'शिक्षा'), val: profile.education || t('Not specified', '—') },
                      { label: t('Profession', 'व्यवसाय'), val: profile.occupation || t('Not specified', '—') },
                      { label: t('Gotra', 'गोत्र'), val: profile.gotra || t('Not specified', '—') },
                      { label: t('Match Score', 'मिलान स्कोर'), val: `${insight.score}% ${t('Match', 'मिलान')}` },
                    ].map(item => (
                      <div key={item.label} className="bg-[#fffaf6] rounded-xl px-3 py-2 border border-orange-100/80">
                        <p className="text-[10px] text-stone-400 uppercase font-semibold">{item.label}</p>
                        <p className="text-xs font-bold text-[#431407] truncate capitalize mt-0.5">{item.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MAIN CONTENT */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 pb-28 md:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">

            {/* LEFT DOSSIER (2 cols) */}
            <div className="lg:col-span-2 space-y-4">

              {/* MOBILE PRIMARY ACTIONS — Accessible immediately without scrolling */}
              <div className="lg:hidden bg-white rounded-3xl border border-orange-200 p-4 shadow-sm animate-fade-up">
                {renderActionDeck()}
                <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-orange-50">
                  <button
                    onClick={handleShareBiodata}
                    className="flex items-center justify-center gap-1.5 bg-[#fffaf6] hover:bg-orange-50 border border-orange-200 text-[#9a3412] text-xs font-bold py-2.5 rounded-xl transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" /> {t('WhatsApp', 'बायोडाटा')}
                  </button>
                  <a
                    href={`/api/biodata-card/${profile.id}`}
                    download={`wedly-biodata-${(profile.name || 'profile').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                    className="flex items-center justify-center gap-1.5 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#7c2d12] text-xs font-bold py-2.5 rounded-xl transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> {t('Save Card', 'कार्ड सेव')}
                  </a>
                </div>
              </div>

              {/* Interactive Dossier Tabs — Eliminates long scrolling */}
              <div className="bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
                <div className="grid grid-cols-3 border-b border-orange-50 bg-[#fffaf6]/60 p-1.5 gap-1">
                  {[
                    { id: 'overview' as DossierTab, label: t('Overview', 'परिचय') },
                    { id: 'family' as DossierTab, label: t('Family & Gotra', 'परिवार व गोत्र') },
                    { id: 'career' as DossierTab, label: t('Career', 'करियर') },
                  ].map(tabItem => (
                    <button
                      key={tabItem.id}
                      type="button"
                      onClick={() => setDossierTab(tabItem.id)}
                      className={`py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all
                        ${dossierTab === tabItem.id
                          ? 'bg-[#c2410c] text-white shadow-sm'
                          : 'text-stone-600 hover:bg-orange-50'}`}
                    >
                      {tabItem.label}
                    </button>
                  ))}
                </div>

                {dossierTab === 'overview' && (
                  <div className="p-5 space-y-5 animate-fade-up">
                    {/* AI Family Compatibility Report Card */}
                    <div className="bg-gradient-to-br from-[#fff5eb] via-[#fffaf6] to-amber-50/70 border border-orange-200 rounded-2xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-[#c2410c] text-white flex items-center justify-center flex-shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-black text-[#431407]">
                              {t('AI Family & Gotra Compatibility Advisor', 'AI पारिवारिक व गोत्र मिलान रिपोर्ट')}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {t('Detailed alignment & conversation checklist for families', 'दोनों परिवारों के लिए तालमेल विश्लेषण और चर्चा बिंदु')}
                            </p>
                          </div>
                        </div>
                        {!aiReport && (
                          <button
                            type="button"
                            onClick={loadAiReport}
                            disabled={loadingAiReport}
                            className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors shadow-sm disabled:opacity-60"
                          >
                            {loadingAiReport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                            {loadingAiReport ? t('Analyzing…', 'जाँच हो रही…') : t('Analyze Match ✨', 'AI रिपोर्ट देखें ✨')}
                          </button>
                        )}
                      </div>

                      {aiReport && (
                        <div className="mt-3.5 pt-3.5 border-t border-orange-200/70 space-y-3 animate-fade-up">
                          <p className="text-xs sm:text-sm font-bold text-[#7c2d12] bg-white border border-orange-100 rounded-xl px-3.5 py-2.5">
                            {aiReport.headline}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {aiReport.pillars?.map((pillar: any, idx: number) => (
                              <div key={idx} className="bg-white rounded-xl p-3 border border-orange-100">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="text-[11px] font-bold text-[#431407]">{pillar.title}</span>
                                  <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase
                                    ${pillar.status === 'strong' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : pillar.status === 'attention' ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                        : 'bg-orange-50 text-orange-700 border border-orange-200'}`}>
                                    {pillar.status === 'strong' ? t('Strong', 'उत्तम') : pillar.status === 'attention' ? t('Discuss', 'ध्यान दें') : t('Good', 'अच्छा')}
                                  </span>
                                </div>
                                <p className="text-[11px] text-stone-600 leading-relaxed">{pillar.summary}</p>
                              </div>
                            ))}
                          </div>
                          {Array.isArray(aiReport.conversationQuestions) && aiReport.conversationQuestions.length > 0 && (
                            <div className="bg-white rounded-xl p-3 border border-orange-100">
                              <p className="text-[10px] font-extrabold text-[#c2410c] uppercase tracking-wider mb-1.5">
                                {t('Suggested Family Discussion Points', 'परिवार से चर्चा के सुझाव')}
                              </p>
                              <ul className="space-y-1 text-[11px] text-stone-700">
                                {aiReport.conversationQuestions.map((q: string, qIdx: number) => (
                                  <li key={qIdx} className="flex items-start gap-1.5">
                                    <span className="text-[#c2410c] font-bold">•</span>
                                    <span>{q}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {profile.about_me && (
                      <div>
                        <h2 className="font-bold text-[#431407] text-xs uppercase tracking-wider mb-2 flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 text-orange-500 fill-orange-400" /> {t('About & Expectations', 'व्यक्तिगत परिचय')}
                        </h2>
                        <p className="text-stone-600 text-sm leading-relaxed bg-[#fffaf6] p-3.5 rounded-2xl border border-orange-50">
                          {profile.about_me}
                        </p>
                      </div>
                    )}

                    <div>
                      <h2 className="font-bold text-[#431407] text-xs uppercase tracking-wider mb-3 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-orange-500" /> {t('Personal Details', 'व्यक्तिगत विवरण')}
                      </h2>
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { icon: Calendar, label: 'Age', hindi: 'उम्र', val: profile.date_of_birth ? `${getAge(profile.date_of_birth)} ${t('years', 'वर्ष')}` : null },
                          { icon: Users, label: 'Gender', hindi: 'लिंग', val: profile.gender === 'male' ? t('Male', 'पुरुष') : t('Female', 'महिला') },
                          { icon: Home, label: 'Height', hindi: 'ऊंचाई', val: profile.height_cm ? `${profile.height_cm} cm` : null },
                          { icon: Heart, label: 'Marital Status', hindi: 'विवाह स्थिति', val: profile.marital_status?.replace(/_/g, ' ') },
                          { icon: Star, label: 'Complexion', hindi: 'रंग', val: profile.complexion },
                          { icon: Users, label: 'Gotra', hindi: 'गोत्र', val: profile.gotra },
                        ].filter(r => r.val).map(row => (
                          <div key={row.label} className="bg-[#fffaf6] rounded-2xl p-3 border border-orange-50">
                            <div className="flex items-center gap-1.5 mb-1">
                              <row.icon className="w-3 h-3 text-orange-500" />
                              <span className="text-[10px] text-stone-400 font-semibold uppercase tracking-wide">{t(row.label, row.hindi)}</span>
                            </div>
                            <div className="text-sm font-bold text-stone-800 capitalize">{row.val}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {dossierTab === 'family' && (
                  <div className="p-5 space-y-4 animate-fade-up">
                    <h2 className="font-bold text-[#431407] text-xs uppercase tracking-wider flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5 text-orange-500" /> {t('Family Background', 'पारिवारिक विवरण')}
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { label: 'Father', hindi: 'पिता का नाम', val: profile.father_name },
                        { label: 'Mother', hindi: 'माता का नाम', val: profile.mother_name },
                        { label: 'Brothers', hindi: 'भाई', val: profile.brothers != null ? `${profile.brothers}` : null },
                        { label: 'Sisters', hindi: 'बहन', val: profile.sisters != null ? `${profile.sisters}` : null },
                        { label: 'Family Type', hindi: 'परिवार प्रकार', val: profile.family_type },
                        { label: 'Native / City', hindi: 'स्थान', val: [profile.city, profile.state].filter(Boolean).join(', ') || null },
                      ].filter(r => r.val).map(row => (
                        <div key={row.label} className="bg-[#fffaf6] rounded-2xl p-3.5 border border-orange-50">
                          <div className="text-[10px] text-stone-400 uppercase font-semibold tracking-wide mb-0.5">{t(row.label, row.hindi)}</div>
                          <div className="text-sm font-bold text-stone-800 capitalize">{row.val}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {dossierTab === 'career' && (
                  <div className="p-5 space-y-3 animate-fade-up">
                    <h2 className="font-bold text-[#431407] text-xs uppercase tracking-wider flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5 text-orange-500" /> {t('Education & Profession', 'शिक्षा व कार्यक्षेत्र')}
                    </h2>
                    {[
                      { icon: GraduationCap, label: 'Highest Education', hindi: 'उच्चतम शिक्षा', val: profile.education || t('Not specified', 'जानकारी उपलब्ध नहीं') },
                      { icon: Briefcase, label: 'Occupation', hindi: 'व्यवसाय / नौकरी', val: profile.occupation || t('Not specified', 'जानकारी उपलब्ध नहीं') },
                      { icon: Star, label: 'Annual Income', hindi: 'वार्षिक आय', val: profile.annual_income || t('Discussed with family', 'परिवार से चर्चा योग्य') },
                      { icon: MapPin, label: 'Work / Current City', hindi: 'कार्य शहर', val: [profile.city, profile.state].filter(Boolean).join(', ') || t('India', 'भारत') },
                    ].map(row => (
                      <div key={row.label} className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#fffaf6] border border-orange-50">
                        <div className="w-9 h-9 bg-orange-100/70 rounded-xl flex items-center justify-center flex-shrink-0">
                          <row.icon className="w-4 h-4 text-[#c2410c]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[10px] text-stone-400 font-semibold uppercase tracking-wide">{t(row.label, row.hindi)}</div>
                          <div className="text-sm font-bold text-stone-800 mt-0.5 truncate">{row.val}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT SIDEBAR (Desktop Sticky Actions + Share + Safety) */}
            <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <div className="hidden lg:block bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
                <div className="h-2 bg-gradient-to-r from-[#ea580c] via-[#c2410c] to-amber-400" />
                <div className="p-5 space-y-4">
                  <div className="text-center pb-4 border-b border-stone-100">
                    <div className="font-black text-[#431407] text-base" style={{ fontFamily: 'Georgia,serif' }}>
                      {profile.name?.split(' ')[0]}
                    </div>
                    <div className="text-stone-400 text-xs mt-1">
                      {profile.date_of_birth ? `${getAge(profile.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}
                      {profile.city ? ` · ${profile.city}` : ''}
                    </div>
                  </div>
                  {renderActionDeck()}
                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-stone-100">
                    <button
                      onClick={handleShareBiodata}
                      className="flex items-center justify-center gap-1.5 bg-[#fffaf6] hover:bg-orange-50 border border-orange-200 text-[#9a3412] text-xs font-bold py-2 rounded-xl transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" /> {t('WhatsApp', 'बायोडाटा')}
                    </button>
                    <a
                      href={`/api/biodata-card/${profile.id}`}
                      download={`wedly-biodata-${(profile.name || 'profile').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                      className="flex items-center justify-center gap-1.5 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#7c2d12] text-xs font-bold py-2 rounded-xl transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> {t('Card PNG', 'कार्ड सेव')}
                    </a>
                  </div>
                </div>
              </div>

              <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4">
                <div className="flex items-start gap-2.5">
                  <Shield className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-orange-700 mb-1">{t('Safety First', 'सुरक्षा सर्वप्रथम')}</p>
                    <p className="text-[11px] text-orange-600/80 leading-relaxed">
                      {t(
                        "Always meet in public places. Involve your family. Never send money to someone you haven't met.",
                        'हमेशा सार्वजनिक स्थान पर मिलें और परिवार को साथ रखें। अपरिचित व्यक्ति को कभी पैसे न भेजें।'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <button onClick={() => setShowReport(true)}
                className="w-full flex items-center justify-center gap-2 text-stone-400
                           hover:text-red-500 text-xs font-medium transition-colors py-2">
                <Flag className="w-3.5 h-3.5" /> {t('Report this profile', 'प्रोफाइल की रिपोर्ट करें')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxOpen && gallery.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label={t('Close preview', 'बंद करें')}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative max-w-2xl w-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
            {gallery.length > 1 && (
              <button
                type="button"
                onClick={() => setActivePhotoIdx(i => (i - 1 + gallery.length) % gallery.length)}
                className="absolute left-2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <img
              src={gallery[activePhotoIdx]}
              alt={profile.name}
              className="max-h-[75vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
            {gallery.length > 1 && (
              <button
                type="button"
                onClick={() => setActivePhotoIdx(i => (i + 1) % gallery.length)}
                className="absolute right-2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="flex items-center gap-2 mt-4" onClick={e => e.stopPropagation()}>
              {gallery.map((url, idx) => (
                <button
                  key={`lb-${url}-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  className={`w-12 h-12 rounded-xl overflow-hidden border-2 transition-all
                    ${activePhotoIdx === idx ? 'border-orange-400 scale-105' : 'border-white/30 opacity-60 hover:opacity-100'}`}
                >
                  <img src={url} alt={`${profile.name} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Report modal */}
      {showReport && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center
                        bg-black/50 px-4 pb-4 sm:pb-0"
          onClick={() => setShowReport(false)}>
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm"
            onClick={e => e.stopPropagation()}>
            <h3 className="font-bold text-stone-900 text-base mb-1">{t('Report Profile', 'प्रोफाइल रिपोर्ट करें')}</h3>
            <p className="text-stone-400 text-xs mb-5">
              {t('Select a reason. Our team reviews within 24 hours.', 'कारण चुनें। हमारी टीम 24 घंटे में समीक्षा करती है।')}
            </p>
            <div className="space-y-2 mb-5">
              {[
                t('Fake profile / fake photo', 'नकली प्रोफाइल या फोटो'),
                t('Inappropriate content', 'अनुचित सामग्री'),
                t('Spam or scam', 'स्पैम या धोखाधड़ी'),
                t('Harassment', 'उत्पीड़न'),
                t('Underage profile', 'नाबालिग प्रोफाइल'),
                t('Other', 'अन्य कारण'),
              ].map(reason => (
                <button key={reason} onClick={() => handleReport(reason)}
                  className="w-full text-left text-sm px-4 py-3 rounded-xl border border-stone-200
                             hover:border-red-300 hover:bg-red-50 hover:text-red-700 transition-all">
                  {reason}
                </button>
              ))}
            </div>
            <button onClick={() => setShowReport(false)}
              className="w-full py-3 bg-stone-100 text-stone-600 font-semibold rounded-2xl text-sm
                         hover:bg-stone-200 transition-colors">
              {t('Cancel', 'रद्द करें')}
            </button>
          </div>
        </div>
      )}

      <div className="hidden md:block">
        <Footer />
      </div>
    </div>
  )
}
