'use client'
import { Suspense, useEffect, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { getCommunityLabel, getCommunityLogo } from '@/lib/communities'
import { GOTRA, STATES } from '@/lib/utils'
import { useLang } from '@/components/LanguageProvider'
import Logo from '@/components/Logo'
import {
  Camera, Check, CheckCircle2, Crown, Languages,
  Loader2, ShieldCheck, Sparkles, UserCheck, ArrowRight
} from 'lucide-react'
import toast from 'react-hot-toast'

function ClaimProfileContent() {
  const params = useParams<{ id: string }>()
  const searchParams = useSearchParams()
  const router = useRouter()
  const { lang, toggleLang, t } = useLang()

  const regId = String(params?.id || '')
  const sig = searchParams.get('k') || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reg, setReg] = useState<any>(null)
  const [event, setEvent] = useState<any>(null)
  const [user, setUser] = useState<any>(null)
  const [viewerProfile, setViewerProfile] = useState<any>(null)

  const [photoUrl, setPhotoUrl] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [gotra, setGotra] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('Madhya Pradesh')
  const [phone, setPhone] = useState('')
  const [maritalStatus, setMaritalStatus] = useState('never_married')
  const [aboutMe, setAboutMe] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadClaimDetails()
  }, [regId, sig])

  async function loadClaimDetails() {
    setLoading(true)
    setError(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      setUser(session?.user || null)

      const headers: Record<string, string> = {}
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`
      }

      const res = await fetch(
        `/api/events/claim?id=${encodeURIComponent(regId)}&k=${encodeURIComponent(sig)}`,
        { headers, cache: 'no-store' }
      )
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || t('Invalid or expired claim link.', 'यह क्लेम लिंक अमान्य या समाप्त हो चुका है।'))
        return
      }

      setReg(data.registration)
      setEvent(data.event)
      setViewerProfile(data.viewerProfile || null)
      setCity(data.registration?.city || '')
      setState(data.registration?.state || 'Madhya Pradesh')
      setPhone(data.registration?.mobile || '')
    } catch {
      setError(t('Could not load registration details.', 'पंजीयन विवरण लोड नहीं हो सका।'))
    } finally {
      setLoading(false)
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !user) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('Photo must be under 5MB', 'फोटो 5MB से कम होनी चाहिए'))
      return
    }
    setUploadingPhoto(true)
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
      const path = `${user.id}/claim_${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('profile-photos')
        .upload(path, file, { upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage
        .from('profile-photos')
        .getPublicUrl(path)
      setPhotoUrl(publicUrl)
      toast.success(t('Photo uploaded! 📸', 'फोटो अपलोड हो गई! 📸'))
    } catch {
      toast.error(t('Photo upload failed — try a JPG/PNG under 5MB.', 'फोटो अपलोड विफल रहा।'))
    } finally {
      setUploadingPhoto(false)
      e.target.value = ''
    }
  }

  async function handleClaimSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) {
      router.push(`/login?next=${encodeURIComponent(`/claim/${regId}?k=${sig}`)}`)
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/events/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          regId,
          sig,
          community: event?.community || 'lodhi_kshatriya',
          gotra,
          city,
          state,
          phone,
          photoUrl,
          marital_status: maritalStatus,
          about_me: aboutMe,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data?.error || t('Could not activate profile', 'प्रोफ़ाइल सक्रिय नहीं हो सकी'))
        return
      }
      toast.success(t('🎊 Welcome to Wedly! Your profile is activated.', '🎊 बधाई हो! आपकी Wedly प्रोफ़ाइल सक्रिय हो गई!'), { duration: 5000 })
      router.push('/dashboard?claimed=1')
      router.refresh()
    } catch {
      toast.error(t('Network error. Please try again.', 'नेटवर्क त्रुटि। पुनः प्रयास करें।'))
    } finally {
      setSubmitting(false)
    }
  }

  const eventLogo = event?.banner_url || getCommunityLogo(event?.community)
  const loginReturnUrl = `/login?next=${encodeURIComponent(`/claim/${regId}?k=${sig}`)}`

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-orange-200 border-t-[#c2410c] rounded-full animate-spin mx-auto mb-3" />
          <p className="text-stone-500 text-sm">{t('Verifying your Sammelan invite…', 'आपका सम्मेलन आमंत्रण जाँच रहे हैं…')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fffaf6] pb-16">
      {/* Header */}
      <div className="bg-white/95 border-b border-orange-100 sticky top-0 z-30">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {eventLogo ? (
              <img src={eventLogo} alt={event?.organizer || 'Event'} className="w-9 h-9 rounded-full object-cover border border-orange-200 flex-shrink-0" />
            ) : (
              <Logo size="sm" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-black text-[#431407] truncate" style={{ fontFamily: 'Georgia,serif' }}>
                {event?.organizer || 'Wedly Samaj Sammelan'}
              </p>
              <p className="text-[10px] text-[#c2410c] font-semibold truncate">
                {getCommunityLabel(event?.community || 'lodhi_kshatriya')} · {t('Official Profile Claim', 'प्रोफ़ाइल सक्रियण')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLang}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-orange-200 bg-[#fffaf6] text-[#7c2d12] text-xs font-bold flex-shrink-0"
          >
            <Languages className="w-3.5 h-3.5 text-[#c2410c]" />
            <span>{lang === 'hi' ? 'EN' : 'हिंदी'}</span>
          </button>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 pt-6 space-y-5">
        {error || !reg ? (
          <div className="bg-white rounded-3xl border border-orange-100 p-8 text-center shadow-sm">
            <div className="text-5xl mb-3">🔗</div>
            <h1 className="text-xl font-black text-[#431407] mb-2" style={{ fontFamily: 'Georgia,serif' }}>
              {t('Link Unavailable', 'लिंक उपलब्ध नहीं है')}
            </h1>
            <p className="text-sm text-stone-500 mb-6">{error}</p>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 bg-[#c2410c] text-white text-sm font-bold px-6 py-3 rounded-2xl"
            >
              {t('View Samaj Events →', 'सम्मेलन पेज देखें →')}
            </Link>
          </div>
        ) : reg.claimed_profile_id ? (
          <div className="bg-white rounded-3xl border border-emerald-200 p-8 text-center shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
              <UserCheck className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-black text-[#431407] mb-2" style={{ fontFamily: 'Georgia,serif' }}>
              {t('Already Claimed!', 'प्रोफ़ाइल पहले से सक्रिय है!')}
            </h1>
            <p className="text-sm text-stone-500 mb-6">
              {t(
                `${reg.name}'s Sammelan registration is already linked to a Wedly account.`,
                `${reg.name} का सम्मेलन पंजीयन पहले ही Wedly प्रोफ़ाइल से जुड़ चुका है।`
              )}
            </p>
            <Link
              href={user ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2 bg-[#c2410c] text-white text-sm font-bold px-6 py-3 rounded-2xl"
            >
              {user ? t('Go to Dashboard →', 'डैशबोर्ड पर जाएं →') : t('Sign In →', 'लॉगिन करें →')}
            </Link>
          </div>
        ) : (
          <>
            {/* Verified Invite Card */}
            <div className="bg-gradient-to-br from-[#fff5eb] via-white to-amber-50/70 rounded-3xl border border-orange-200 p-5 sm:p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" /> {t('Sammelan Verified Registration', 'सम्मेलन सत्यापित पंजीयन')}
                </span>
              </div>

              <h1 className="text-2xl font-black text-[#431407] mb-1" style={{ fontFamily: 'Georgia,serif' }}>
                {t(`Namaste ${reg.name}!`, `नमस्ते ${reg.name} जी!`)}
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mb-4">
                {t(
                  `Your details from ${event?.organizer || 'the Samaj Sammelan'} are ready. Just verify and add 1 face photo to unlock matches & live chat on Wedly — 100% free.`,
                  `${event?.organizer || 'समाज सम्मेलन'} में दिया गया आपका विवरण तैयार है। केवल लॉगिन करके 1 फोटो जोड़ें और मुफ्त रिश्ते व सुरक्षित चैट शुरू करें।`
                )}
              </p>

              {/* Prefilled summary table */}
              <div className="grid grid-cols-2 gap-2.5 bg-white/90 rounded-2xl p-3.5 border border-orange-100 text-xs">
                {[
                  { l: t('Candidate', 'श्रेणी'), v: reg.candidate_type },
                  { l: t('DOB', 'जन्मतिथि'), v: reg.date_of_birth },
                  { l: t('Father', 'पिता'), v: reg.father_name },
                  { l: t('Mother', 'माता'), v: reg.mother_name },
                  { l: t('Education', 'शिक्षा'), v: reg.education },
                  { l: t('Profession', 'व्यवसाय'), v: reg.occupation },
                  { l: t('Mobile', 'मोबाइल'), v: reg.mobile || reg.mobile_masked },
                  { l: t('Address', 'पता'), v: reg.address },
                ].map(item => (
                  <div key={item.l} className="min-w-0">
                    <p className="text-[10px] text-stone-400 font-semibold uppercase">{item.l}</p>
                    <p className="font-bold text-stone-800 truncate">{item.v || '—'}</p>
                  </div>
                ))}
              </div>
            </div>

            {!user ? (
              /* Step 1 for logged-out families */
              <div className="bg-white rounded-3xl border border-orange-100 p-6 text-center shadow-sm space-y-4">
                <Sparkles className="w-8 h-8 text-[#c2410c] mx-auto" />
                <div>
                  <h2 className="text-lg font-black text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Step 1: Verify Your Account', 'स्टेप 1: अपना अकाउंट सत्यापित करें')}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    {t(
                      'Sign in via 1-tap Google or Email OTP — you will return straight here to activate.',
                      'Google या ईमेल OTP से लॉगिन करें — लॉगिन होते ही आप वापस यहीं आ जाएंगे।'
                    )}
                  </p>
                </div>
                <Link
                  href={loginReturnUrl}
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white font-bold text-sm py-3.5 rounded-2xl shadow-md shadow-orange-200 transition-colors"
                >
                  {t('Sign In / Create Account to Claim →', 'लॉगिन करें और प्रोफ़ाइल पाएं →')}
                </Link>
              </div>
            ) : viewerProfile && viewerProfile.completeness >= 40 ? (
              <div className="bg-white rounded-3xl border border-orange-200 p-6 text-center shadow-sm space-y-4">
                <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                <div>
                  <h2 className="text-lg font-black text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                    {t(`Signed in as ${viewerProfile.name}`, `आप ${viewerProfile.name} के रूप में लॉगिन हैं`)}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    {t(
                      'You already have an active Wedly profile under this email. Open Dashboard to manage it.',
                      'इस ईमेल पर आपकी Wedly प्रोफ़ाइल पहले से मौजूद है।'
                    )}
                  </p>
                </div>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center gap-2 bg-[#c2410c] text-white font-bold text-sm px-6 py-3 rounded-2xl"
                >
                  {t('Open My Dashboard →', 'मेरा डैशबोर्ड खोलें →')}
                </Link>
              </div>
            ) : (
              /* Step 2: 1-Screen Activation Form */
              <form onSubmit={handleClaimSubmit} className="bg-white rounded-3xl border border-orange-100 p-5 sm:p-6 shadow-sm space-y-5">
                <div>
                  <h2 className="text-lg font-black text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Finish & Go Live in 30 Seconds', '30 सेकंड में प्रोफ़ाइल लाइव करें')}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {t('Upload 1 clear portrait photo & confirm Gotra/City for accurate match alerts.', 'सही मिलान के लिए 1 साफ फोटो और गोत्र/शहर कन्फर्म करें।')}
                  </p>
                </div>

                {/* Photo upload */}
                <div className="bg-[#fffaf6] border border-orange-100 rounded-2xl p-4 flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-orange-100 border-2 border-orange-200 flex items-center justify-center flex-shrink-0">
                    {photoUrl ? (
                      <img src={photoUrl} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="w-6 h-6 text-[#c2410c]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-[#431407]">
                      {photoUrl ? t('Photo Ready ✓', 'फोटो तैयार ✓') : t('Add Solo Profile Photo *', 'अपनी साफ फोटो जोड़ें *')}
                    </p>
                    <p className="text-[11px] text-stone-500 mb-2">
                      {t('Photos with a clear face go live immediately.', 'साफ चेहरे की फोटो से प्रोफ़ाइल तुरंत लाइव होती है।')}
                    </p>
                    <label className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-3.5 py-2 rounded-xl cursor-pointer transition-colors">
                      {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                      {uploadingPhoto ? t('Uploading…', 'अपलोड हो रहा…') : photoUrl ? t('Change Photo', 'फोटो बदलें') : t('Upload Photo', 'फोटो चुनें')}
                      <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1.5">{t('Gotra (for Gotra-Safe matching)', 'गोत्र')}</label>
                    <select value={gotra} onChange={e => setGotra(e.target.value)} className="input text-sm">
                      <option value="">{t('Select Gotra', 'गोत्र चुनें')}</option>
                      {GOTRA.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1.5">{t('Marital Status', 'विवाह स्थिति')}</label>
                    <select value={maritalStatus} onChange={e => setMaritalStatus(e.target.value)} className="input text-sm">
                      <option value="never_married">{t('Never Married', 'अविवाहित')}</option>
                      <option value="divorced">{t('Divorced', 'तलाकशुदा')}</option>
                      <option value="widowed">{t('Widowed', 'विधवा / विधुर')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1.5">{t('City', 'शहर')}</label>
                    <input value={city} onChange={e => setCity(e.target.value)} placeholder="Bhopal" className="input text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1.5">{t('State', 'राज्य')}</label>
                    <select value={state} onChange={e => setState(e.target.value)} className="input text-sm">
                      {STATES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-stone-600 mb-1.5">{t('Contact / WhatsApp Number', 'मोबाइल / WhatsApp नंबर')}</label>
                    <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="10-digit mobile" className="input text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-stone-600 mb-1.5">{t('About & Partner Preference (Optional)', 'अपने बारे में (वैकल्पिक)')}</label>
                    <textarea
                      rows={2}
                      value={aboutMe}
                      onChange={e => setAboutMe(e.target.value)}
                      placeholder={t('Family values, partner preferences…', 'परिवार व जीवनसाथी की अपेक्षाएं…')}
                      className="input text-sm resize-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto}
                  className="w-full flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white font-bold text-sm py-3.5 rounded-2xl shadow-md shadow-orange-200 transition-colors disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {t('Activate My Wedly Profile →', 'मेरी Wedly प्रोफ़ाइल सक्रिय करें →')}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function ClaimPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-orange-200 border-t-[#c2410c] rounded-full animate-spin" />
      </div>
    }>
      <ClaimProfileContent />
    </Suspense>
  )
}
