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
  Calendar, Home, Star, Download, X, ZoomIn, ShieldCheck
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import { Notifications } from '@/lib/notifications'
import { computeMatchInsight, formatWhatsAppBiodata } from '@/lib/matchScore'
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

    // If an old accepted interest has no active chat (e.g. post-unmatch cleanup), treat as reset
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
    return myProfile?.is_premium && interest?.status === 'accepted' && Boolean(chatId)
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
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <div className="pt-16 sm:pt-20">

        {/* HERO */}
        <div className="relative">
          <div className="h-36 sm:h-52 bg-gradient-to-br from-[#5c1d0c] via-[#7c2d12] to-[#9a3412] relative overflow-hidden">
            <div className="absolute inset-0 opacity-[0.08]"
              style={{ backgroundImage: 'radial-gradient(circle,rgba(255,255,255,0.5) 1px,transparent 1px)', backgroundSize: '20px 20px' }} />
            <div className="absolute top-0 right-0 w-64 h-64 rounded-full opacity-15 pointer-events-none"
              style={{ background: 'radial-gradient(circle,#f97316 0%,transparent 70%)', transform: 'translate(20%,-20%)' }} />
            <div className="absolute top-4 left-4 sm:top-6 sm:left-6">
              <button onClick={() => router.back()}
                className="flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-white
                           text-xs sm:text-sm font-medium px-3 py-2 rounded-xl border border-white/20
                           hover:bg-white/30 transition-colors">
                <ChevronLeft className="w-4 h-4" /> {t('Back', 'वापस')}
              </button>
            </div>
            <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-2">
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
                className="w-9 h-9 bg-white/20 backdrop-blur-sm rounded-xl flex items-center
                           justify-center text-white hover:bg-white/30 transition-colors border border-white/20">
                <Share2 className="w-4 h-4" />
              </button>
              <button onClick={() => setShowReport(true)}
                aria-label={t('Report', 'रिपोर्ट')}
                className="w-9 h-9 bg-white/20 backdrop-blur-sm rounded-xl flex items-center
                           justify-center text-white hover:bg-white/30 transition-colors border border-white/20">
                <Flag className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4 -mt-14 sm:-mt-20 mb-4 relative z-10">
              <div className="relative flex-shrink-0">
                {activePhotoUrl && !imgError ? (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="relative group block focus:outline-none"
                    aria-label={t('Zoom photo', 'फोटो बड़ा करें')}
                  >
                    <img src={activePhotoUrl} onError={() => setImgError(true)}
                      className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl sm:rounded-3xl object-cover
                                 border-4 border-white shadow-xl"
                      alt={profile.name} />
                    <span className="absolute top-2 left-2 bg-black/60 text-white text-[10px] font-bold
                                     px-2 py-0.5 rounded-lg flex items-center gap-1 opacity-90 group-hover:opacity-100">
                      <ZoomIn className="w-3 h-3" />
                      {gallery.length > 1 ? `${activePhotoIdx + 1}/${gallery.length}` : t('Zoom', 'देखें')}
                    </span>
                  </button>
                ) : (
                  <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl sm:rounded-3xl
                                  border-4 border-white shadow-xl flex items-center justify-center
                                  text-4xl sm:text-5xl font-black"
                    style={{ background: `linear-gradient(135deg,${avBg},${avBg}CC)`, color: avColor }}>
                    {profile.name?.charAt(0)}
                  </div>
                )}
                <div className={`absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full border-2 border-white flex items-center justify-center shadow-sm
                  ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500'}`}>
                  <Check className="w-4 h-4 text-white" />
                </div>
              </div>

              <div className="flex-1 pb-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="text-2xl sm:text-3xl font-black text-[#431407]"
                    style={{ fontFamily: 'Georgia,serif', letterSpacing: '-0.5px' }}>
                    {profile.name}
                  </h1>
                  {profile.plan === 'gold' && (
                    <span className="flex items-center gap-1 bg-yellow-100 border border-yellow-300
                                     text-yellow-800 text-xs font-bold px-2.5 py-1 rounded-full">
                      <Crown className="w-3 h-3 fill-yellow-600" />Gold
                    </span>
                  )}
                  {profile.plan === 'silver' && (
                    <span className="bg-slate-100 border border-slate-300 text-slate-700
                                     text-xs font-bold px-2.5 py-1 rounded-full">Silver</span>
                  )}
                  {isOnline && (
                    <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> {t('Online now', 'अभी ऑनलाइन')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-stone-500 text-xs sm:text-sm">
                  {profile.date_of_birth && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      {getAge(profile.date_of_birth)} {t('years', 'वर्ष')}
                    </span>
                  )}
                  {profile.height_cm && (
                    <span>· {profile.height_cm} cm</span>
                  )}
                  {(profile.city || profile.state) && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-stone-400" />
                      {[profile.city, profile.state].filter(Boolean).join(', ')}
                    </span>
                  )}
                  {communityLabel && (
                    <span className="flex items-center gap-1 bg-orange-50 text-orange-700
                                     border border-orange-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                      🏘️ {communityLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Thumbnail switcher when profile has multiple gallery photos */}
            {gallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-3 no-scrollbar">
                {gallery.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => { setActivePhotoIdx(idx); setImgError(false) }}
                    className={`relative w-13 h-13 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all
                      ${activePhotoIdx === idx
                        ? 'border-[#c2410c] ring-2 ring-orange-200'
                        : 'border-orange-100 opacity-75 hover:opacity-100'}`}
                  >
                    <img src={url} alt={`${profile.name} ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* MAIN CONTENT */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pb-24 md:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">

            {/* LEFT DOSSIER (2 cols) */}
            <div className="lg:col-span-2 space-y-4">

              {/* At-a-glance Highlights Strip + Match Score */}
              <div className="bg-white rounded-3xl border border-orange-100 p-4 sm:p-5 shadow-sm space-y-4 animate-fade-up">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#7c2d12] to-[#c2410c] text-white flex flex-col items-center justify-center flex-shrink-0 shadow-sm">
                      <span className="text-sm font-black leading-none">{insight.score}%</span>
                      <span className="text-[9px] text-orange-200 uppercase mt-0.5">{t('Match', 'मिलान')}</span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#431407]">{t('Compatibility & Gotra Check', 'गोत्र व तालमेल जाँच')}</p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {insight.sameCommunity && (
                          <span className="text-[10px] bg-orange-50 border border-orange-200 text-orange-700 px-2 py-0.5 rounded-full font-semibold">
                            ✓ {t('Same Samaj', 'समान समाज')}
                          </span>
                        )}
                        {insight.gotraSafe === true && (
                          <span className="text-[10px] bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-0.5">
                            <ShieldCheck className="w-3 h-3" /> {t('Gotra Safe', 'गोत्र सुरक्षित')}
                          </span>
                        )}
                        {insight.gotraSafe === false && (
                          <span className="text-[10px] bg-amber-100 border border-amber-300 text-amber-800 px-2 py-0.5 rounded-full font-semibold">
                            ⚠ {t('Same Gotra', 'समान गोत्र')}
                          </span>
                        )}
                        {insight.sameCity && (
                          <span className="text-[10px] bg-stone-50 border border-stone-200 text-stone-600 px-2 py-0.5 rounded-full font-semibold">
                            📍 {t('Same City', 'एक ही शहर')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleShareBiodata}
                      className="flex items-center gap-1.5 bg-[#fffaf6] hover:bg-orange-50 border border-orange-200 text-[#9a3412] text-xs font-bold px-3 py-2 rounded-xl transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" /> {t('WhatsApp', 'बायोडाटा')}
                    </button>
                    <a
                      href={`/api/biodata-card/${profile.id}`}
                      download={`wedly-biodata-${(profile.name || 'profile').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                      className="flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" /> {t('Save Card', 'कार्ड सेव')}
                    </a>
                  </div>
                </div>

                {/* Scannable 4-pill quick highlights */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-orange-50">
                  {[
                    { label: t('Education', 'शिक्षा'), val: profile.education || t('Not specified', '—') },
                    { label: t('Profession', 'व्यवसाय'), val: profile.occupation || t('Not specified', '—') },
                    { label: t('Gotra', 'गोत्र'), val: profile.gotra || t('Not specified', '—') },
                    { label: t('Marital Status', 'विवाह स्थिति'), val: profile.marital_status?.replace(/_/g, ' ') || t('Never Married', 'अविवाहित') },
                  ].map(item => (
                    <div key={item.label} className="bg-[#fffaf6] rounded-xl px-3 py-2 border border-orange-50">
                      <p className="text-[10px] text-stone-400 uppercase font-medium">{item.label}</p>
                      <p className="text-xs font-bold text-[#431407] truncate capitalize mt-0.5">{item.val}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* MOBILE PRIMARY ACTIONS — Accessible immediately without scrolling */}
              <div className="lg:hidden bg-white rounded-3xl border border-orange-200 p-4 shadow-sm animate-fade-up">
                {renderActionDeck()}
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

            {/* RIGHT SIDEBAR (Desktop Sticky Actions + Safety) */}
            <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <div className="hidden lg:block bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
                <div className="h-2 bg-gradient-to-r from-[#7c2d12] via-[#c2410c] to-[#f97316]" />
                <div className="p-5">
                  <div className="text-center mb-4 pb-4 border-b border-stone-100">
                    <div className="font-black text-stone-900 text-base" style={{ fontFamily: 'Georgia,serif' }}>
                      {profile.name?.split(' ')[0]}
                    </div>
                    <div className="text-stone-400 text-xs mt-1">
                      {profile.date_of_birth ? `${getAge(profile.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}
                      {profile.city ? ` · ${profile.city}` : ''}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 mt-2 flex-wrap">
                      <span className="flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700
                                       border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">
                        <Check className="w-2.5 h-2.5" /> {t('Verified', 'सत्यापित')}
                      </span>
                      {communityLabel && (
                        <span className="text-[10px] bg-orange-50 text-orange-700 border border-orange-200
                                         px-2 py-0.5 rounded-full font-semibold">
                          {communityLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  {renderActionDeck()}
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
