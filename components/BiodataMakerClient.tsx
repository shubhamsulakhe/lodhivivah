'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { COMMUNITIES, getCommunityLabel } from '@/lib/communities'
import { parseBiodataText } from '@/lib/biodataParser'
import { useLang } from '@/components/LanguageProvider'
import { SITE_URL } from '@/lib/seoConfig'
import { renderBiodataCanvasPng } from '@/lib/clientCardCanvas'
import { cmToFeet, getAge } from '@/lib/utils'
import {
  ArrowRight,
  Camera,
  Check,
  Download,
  FileText,
  Loader2,
  Lock,
  MessageCircle,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'

const SAMPLE_BIODATA = `Name: Rahul Singh Lodhi
Gender: Groom
DOB: 14/08/1998
Height: 5'9"
Community: Lodhi Kshatriya
Gotra: Kashyap
Education: B.Tech (Computer Science)
Occupation: Software Engineer (TCS)
Income: 11 LPA
Father Name: Shri Rameshwar Lodhi
City: Bhopal, Madhya Pradesh
Mobile: 9876543210`

async function resizePhotoToJpegDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const size = 360
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas unavailable'))
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = Math.max(0, (img.width - minSide) / 2)
        const sy = Math.max(0, (img.height - minSide) / 2)
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.88))
      }
      img.onerror = () => reject(new Error('Invalid image'))
      img.src = String(reader.result || '')
    }
    reader.onerror = () => reject(new Error('Could not read file'))
    reader.readAsDataURL(file)
  })
}

export default function BiodataMakerClient() {
  const router = useRouter()
  const { t } = useLang()

  const [rawText, setRawText] = useState('')
  const [form, setForm] = useState({
    name: '',
    gender: 'male' as 'male' | 'female',
    date_of_birth: '',
    age: '',
    height_cm: '',
    community: 'lodhi_kshatriya',
    gotra: '',
    education: '',
    occupation: '',
    annual_income: '',
    father_name: '',
    city: '',
    state: '',
    phone: '',
    about_me: '',
  })
  const [hideMobile, setHideMobile] = useState(true)
  const [theme, setTheme] = useState<'saffron' | 'royal_maroon' | 'cream_gold'>('saffron')
  const [photoDataUri, setPhotoDataUri] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null)

  function setField(key: string, val: string) {
    setForm(prev => ({ ...prev, [key]: val }))
  }

  function handleAutoFill(textToParse = rawText) {
    const src = textToParse.trim()
    if (!src) {
      toast.error(t('Paste WhatsApp biodata text first', 'पहले WhatsApp बायोडाटा पेस्ट करें'))
      return
    }
    const parsed = parseBiodataText(src)
    setForm(prev => ({
      ...prev,
      name: parsed.name || prev.name,
      gender: parsed.gender || prev.gender,
      date_of_birth: parsed.date_of_birth || prev.date_of_birth,
      height_cm: parsed.height_cm || prev.height_cm,
      community: parsed.community || prev.community,
      gotra: parsed.gotra || prev.gotra,
      education: parsed.education || prev.education,
      occupation: parsed.occupation || prev.occupation,
      annual_income: parsed.annual_income || prev.annual_income,
      father_name: parsed.father_name || prev.father_name,
      city: parsed.city || prev.city,
      state: parsed.state || prev.state,
      phone: parsed.phone || prev.phone,
      about_me: parsed.about_me || prev.about_me,
    }))
    toast.success(t('Fields auto-filled cleanly! ✨ Review & download PNG.', 'जानकारी अपने आप भर गई! ✨ जांच कर PNG डाउनलोड करें।'))
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const jpeg = await resizePhotoToJpegDataUri(file)
      setPhotoDataUri(jpeg)
      toast.success(t('Photo ready for card!', 'फोटो कार्ड के लिए तैयार है!'))
    } catch {
      toast.error(t('Please select a JPG or PNG image', 'कृपया साफ JPG या PNG फोटो चुनें'))
    }
  }

  async function generatePng(downloadAfter: boolean) {
    if (!form.name.trim()) {
      toast.error(t('Enter candidate name first', 'कृपया उम्मीदवार का नाम लिखें'))
      return
    }
    setGenerating(true)
    try {
      const samaj = getCommunityLabel(form.community || '') || 'Samaj Family'
      const age = form.date_of_birth ? getAge(form.date_of_birth) : null
      const ageText = age && age >= 18 && age <= 70 ? `${age} yrs` : form.age || 'Eligible'
      const hNum = Number(form.height_cm)
      const heightText = !isNaN(hNum) && hNum >= 120 && hNum <= 220 ? cmToFeet(hNum) : ''
      const subtitle = [samaj, ageText, heightText].filter(Boolean).join('  •  ')
      const cleanPhone = String(form.phone || '').replace(/\D/g, '').slice(0, 10)
      const location = [form.city, form.state].filter(Boolean).join(', ') || 'India'

      const rows = [
        { label: t('Education', 'शिक्षा'), value: form.education || '—' },
        { label: t('Occupation', 'व्यवसाय'), value: form.occupation || '—' },
        ...(form.annual_income ? [{ label: t('Income', 'आय'), value: form.annual_income }] : []),
        { label: t('Location', 'निवास'), value: location },
        { label: t('Gotra', 'गोत्र'), value: form.gotra || t('Ask family', 'परिवार से पूछें') },
        {
          label: !hideMobile && cleanPhone ? t('Contact', 'संपर्क') : t('Father', 'पिता'),
          value: !hideMobile && cleanPhone ? `+91 ${cleanPhone}` : form.father_name || 'Verified Family',
        },
      ]

      const blob = await renderBiodataCanvasPng({
        name: form.name.trim(),
        roleLabel: form.gender === 'female' ? 'BRIDE BIODATA' : 'GROOM BIODATA',
        subtitle,
        rows,
        photoDataUri,
        theme,
      })
      const url = URL.createObjectURL(blob)
      setPreviewBlobUrl(prev => {
        if (prev) URL.revokeObjectURL(prev)
        return url
      })

      if (downloadAfter) {
        const a = document.createElement('a')
        const slug = form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'wedly'
        a.href = url
        a.download = `wedly-biodata-${slug}.png`
        a.click()
        toast.success(t('Biodata PNG downloaded! Share in family WhatsApp groups 📲', 'बायोडाटा कार्ड डाउनलोड हो गया! परिवार के WhatsApp पर भेजें 📲'))
      } else {
        toast.success(t('Live PNG card updated!', 'कार्ड प्रीव्यू अपडेट हो गया!'))
      }
    } catch {
      toast.error(t('Could not generate card right now', 'कार्ड बनाने में समस्या आई'))
    } finally {
      setGenerating(false)
    }
  }

  function handleSaveToWedly() {
    if (typeof window !== 'undefined') {
      const payload = JSON.stringify({
        name: form.name,
        gender: form.gender,
        date_of_birth: form.date_of_birth,
        height_cm: form.height_cm,
        community: form.community,
        gotra: form.gotra,
        education: form.education,
        occupation: form.occupation,
        annual_income: form.annual_income,
        city: form.city,
        state: form.state,
        phone: form.phone,
      })
      try {
        sessionStorage.setItem('wedly_prefill', payload)
        localStorage.setItem('wedly_prefill', payload)
      } catch {}
    }
    router.push('/login?next=/onboard')
  }

  function shareToolOnWhatsApp() {
    const text = `Namaste 🙏 Created a clean Samaj Matrimony Biodata PNG Card in 10 seconds for free — without login! Try it here: ${SITE_URL}/biodata-maker`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-24 pb-24 md:pb-16">
      {/* Hero Header */}
      <div className="text-center max-w-2xl mx-auto mb-8">
        <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200 px-3.5 py-1.5 rounded-full text-xs font-bold text-[#9a3412] mb-3">
          <Sparkles className="w-3.5 h-3.5 text-[#c2410c]" />
          <span>{t('Zero Login · 100% Free PNG Biodata Tool', 'बिना लॉगिन · 10 सेकंड में मुफ्त बायोडाटा कार्ड')}</span>
        </div>
        <h1
          className="text-3xl sm:text-5xl font-black text-[#431407] leading-tight mb-2.5"
          style={{ fontFamily: 'Georgia,serif', letterSpacing: '-1px' }}
        >
          {t('WhatsApp Text → ', 'WhatsApp टेक्स्ट → ')}
          <span className="text-[#c2410c]">{t('Royal Biodata Card', 'सुंदर बायोडाटा कार्ड')}</span>
        </h1>
        <p className="text-stone-600 text-sm sm:text-base">
          {t(
            'Paste any messy family bio forwarded on WhatsApp — get a clean shareable PNG card for groups & save directly to find matching Rishtey.',
            'परिवार के WhatsApp ग्रुप का बायोडाटा पेस्ट करें — तुरंत सुंदर PNG कार्ड पाएं और सीधे मैच खोजें।'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Paste + Quick Form */}
        <div className="lg:col-span-7 bg-white border border-orange-100 rounded-3xl p-5 sm:p-7 shadow-sm space-y-5">
          {/* WhatsApp Smart Paste Box */}
          <div className="bg-[#fffaf6] border border-orange-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-extrabold text-[#431407] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#c2410c]" />
                {t('Step 1: Paste WhatsApp Biodata (Optional)', 'स्टेप 1: WhatsApp बायोडाटा पेस्ट करें')}
              </label>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_BIODATA)
                  handleAutoFill(SAMPLE_BIODATA)
                }}
                className="text-[11px] font-bold text-[#c2410c] hover:underline"
              >
                {t('Try Sample Example ✨', 'उदाहरण भरें ✨')}
              </button>
            </div>
            <textarea
              value={rawText}
              onChange={e => setRawText(e.target.value)}
              rows={4}
              placeholder={t(
                'Paste Hindi or English WhatsApp biodata message here (Name, DOB, Height, Gotra, Job, City, Mobile)...',
                'यहाँ हिंदी या अंग्रेजी में बायोडाटा पेस्ट करें (नाम, जन्मतिथि, ऊँचाई, गोत्र, शिक्षा, नौकरी, शहर)...'
              )}
              className="w-full bg-white border border-orange-100 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-[#c2410c] resize-none"
            />
            <button
              type="button"
              onClick={() => handleAutoFill()}
              className="inline-flex items-center gap-1.5 bg-[#431407] hover:bg-[#5c1d0c] text-white text-xs font-bold px-4 py-2 rounded-xl transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-300" />
              {t('Auto-Fill Fields Below', 'नीचे अपने-आप भरें')}
            </button>
          </div>

          {/* Step 2: Review / Edit */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-sm font-extrabold text-[#431407]">
                {t('Step 2: Quick Card Details (Hindi & English Supported)', 'स्टेप 2: कार्ड विवरण जांचें (हिंदी व अंग्रेजी दोनों)')}
              </h2>
              <label className="inline-flex items-center gap-1.5 bg-orange-50 hover:bg-orange-100 text-[#9a3412] border border-orange-200 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                {photoDataUri ? t('Change Photo', 'फोटो बदलें') : t('Add Photo (Optional)', 'फोटो जोड़ें')}
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoPick} />
              </label>
            </div>

            {photoDataUri && (
              <div className="flex items-center gap-3 bg-[#fffaf6] border border-orange-100 rounded-xl p-2.5">
                <img src={photoDataUri} alt="" className="w-12 h-12 rounded-xl object-cover border border-orange-200" />
                <div className="text-xs text-stone-600 flex-1">{t('Photo cropped & ready for card', 'फोटो कार्ड के लिए तैयार है')}</div>
                <button
                  type="button"
                  onClick={() => setPhotoDataUri(null)}
                  className="text-xs text-red-600 font-bold p-1"
                  aria-label="Remove photo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">{t('Candidate Name *', 'उम्मीदवार का नाम *')}</label>
                <input
                  value={form.name}
                  onChange={e => setField('name', e.target.value)}
                  placeholder="e.g. Rahul Singh Lodhi"
                  className="input"
                />
              </div>
              <div>
                <label className="label">{t('Bride / Groom', 'युवक / युवती')}</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: 'male', label: t('Groom (युवक)', 'युवक') },
                    { val: 'female', label: t('Bride (युवती)', 'युवती') },
                  ].map(g => (
                    <button
                      key={g.val}
                      type="button"
                      onClick={() => setField('gender', g.val)}
                      className={`py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                        form.gender === g.val
                          ? 'bg-[#c2410c] text-white border-[#c2410c]'
                          : 'bg-[#fffaf6] text-stone-600 border-stone-200'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label">{t('Samaj / Community', 'समाज')}</label>
                <select
                  value={form.community}
                  onChange={e => setField('community', e.target.value)}
                  className="input"
                >
                  {COMMUNITIES.map(c => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{t('Gotra', 'गोत्र')}</label>
                <input
                  value={form.gotra}
                  onChange={e => setField('gotra', e.target.value)}
                  placeholder="e.g. Kashyap / Bharadwaj"
                  className="input"
                />
              </div>

              <div>
                <label className="label">{t('Date of Birth (or Age)', 'जन्मतिथि')}</label>
                <input
                  type="date"
                  value={form.date_of_birth}
                  onChange={e => setField('date_of_birth', e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label className="label">{t('Height (in cm)', 'ऊँचाई (cm)')}</label>
                <input
                  value={form.height_cm}
                  onChange={e => setField('height_cm', e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                  placeholder="e.g. 173 (5'8)"
                  className="input"
                />
              </div>

              <div>
                <label className="label">{t('Education', 'शिक्षा')}</label>
                <input
                  value={form.education}
                  onChange={e => setField('education', e.target.value)}
                  placeholder="e.g. B.Tech / MBA / BA"
                  className="input"
                />
              </div>
              <div>
                <label className="label">{t('Job / Business', 'व्यवसाय / नौकरी')}</label>
                <input
                  value={form.occupation}
                  onChange={e => setField('occupation', e.target.value)}
                  placeholder="e.g. Software Engineer"
                  className="input"
                />
              </div>

              <div>
                <label className="label">{t('Income (Optional)', 'वार्षिक आय')}</label>
                <input
                  value={form.annual_income}
                  onChange={e => setField('annual_income', e.target.value)}
                  placeholder="e.g. 10 LPA"
                  className="input"
                />
              </div>
              <div>
                <label className="label">{t("Father's Name", 'पिता का नाम')}</label>
                <input
                  value={form.father_name}
                  onChange={e => setField('father_name', e.target.value)}
                  placeholder="e.g. Shri Rameshwar Singh"
                  className="input"
                />
              </div>

              <div>
                <label className="label">{t('City', 'शहर')}</label>
                <input
                  value={form.city}
                  onChange={e => setField('city', e.target.value)}
                  placeholder="e.g. Bhopal"
                  className="input"
                />
              </div>
              <div>
                <label className="label">{t('State', 'राज्य')}</label>
                <input
                  value={form.state}
                  onChange={e => setField('state', e.target.value)}
                  placeholder="e.g. Madhya Pradesh"
                  className="input"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="label mb-0">{t('Mobile Number (For Profile Save / Card)', 'मोबाइल नंबर')}</label>
                  <button
                    type="button"
                    onClick={() => setHideMobile(v => !v)}
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      hideMobile
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    {hideMobile ? t('Hidden on PNG (Safe)', 'PNG कार्ड पर छुपाया गया') : t('Shown on PNG', 'कार्ड पर दिखेगा')}
                  </button>
                </div>
                <input
                  value={form.phone}
                  onChange={e => setField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  className="input"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Card Preview + Viral & Profile Conversion CTAs */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
          <div className="bg-white border border-orange-100 rounded-3xl p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#9a3412]">
                {t('Card Preview', 'बायोडाटा कार्ड झलक')}
              </span>
              <button
                type="button"
                disabled={generating}
                onClick={() => generatePng(false)}
                className="text-xs font-bold text-[#c2410c] hover:underline disabled:opacity-50"
              >
                {generating ? t('Rendering…', 'बन रहा है…') : t('Refresh Preview ↻', 'प्रीव्यू अपडेट करें ↻')}
              </button>
            </div>

            {/* 3 Designer Card Themes */}
            <div className="flex items-center gap-1.5 mb-3">
              {[
                { id: 'saffron' as const, label: t('Saffron', 'केसरिया'), dot: 'bg-[#c2410c]' },
                { id: 'royal_maroon' as const, label: t('Maroon', 'शाही मैरून'), dot: 'bg-[#881337]' },
                { id: 'cream_gold' as const, label: t('Gold', 'स्वर्ण'), dot: 'bg-[#b45309]' },
              ].map(th => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => {
                    setTheme(th.id)
                    setPreviewBlobUrl(null)
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all ${
                    theme === th.id
                      ? 'bg-[#431407] text-white border-[#431407]'
                      : 'bg-[#fffaf6] text-stone-600 border-orange-100 hover:bg-orange-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${th.dot}`} />
                  {th.label}
                </button>
              ))}
            </div>

            {previewBlobUrl ? (
              <img
                src={previewBlobUrl}
                alt="Generated Biodata Card"
                className="w-full rounded-2xl border border-orange-100 shadow-sm mb-4"
              />
            ) : (
              <div
                className={`rounded-2xl overflow-hidden mb-4 border-2 ${
                  theme === 'royal_maroon'
                    ? 'bg-[#fff5f7] border-rose-200'
                    : theme === 'cream_gold'
                      ? 'bg-[#fefce8] border-amber-300'
                      : 'bg-[#fffaf6] border-orange-200'
                }`}
              >
                <div
                  className={`p-4 text-white bg-gradient-to-br ${
                    theme === 'royal_maroon'
                      ? 'from-[#4c0519] via-[#881337] to-[#be123c]'
                      : theme === 'cream_gold'
                        ? 'from-[#3b2204] via-[#78350f] to-[#b45309]'
                        : 'from-[#5c1d0c] via-[#9a3412] to-[#ea580c]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider opacity-85 mb-2">
                    <span>{form.gender === 'female' ? 'BRIDE BIODATA' : 'GROOM BIODATA'}</span>
                    <span>Wedly Biodata</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {photoDataUri ? (
                      <img src={photoDataUri} alt="" className="w-14 h-14 rounded-2xl object-cover border-2 border-white/80" />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center font-black text-2xl">
                        {(form.name || 'W').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-black text-base truncate">{form.name || t('Your Name Here', 'आपका नाम यहाँ')}</p>
                      <p className="text-xs text-orange-100 truncate">
                        {COMMUNITIES.find(c => c.value === form.community)?.label} {form.city ? `· ${form.city}` : ''}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="p-4 space-y-2 text-xs">
                  {[
                    ['Education', form.education || '—'],
                    ['Occupation', form.occupation || '—'],
                    ['Gotra', form.gotra || '—'],
                    ['Father', form.father_name || '—'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between bg-white border border-orange-100 rounded-xl px-3 py-2">
                      <span className="font-bold text-[#9a3412]">{k}</span>
                      <span className="font-semibold text-stone-700 truncate max-w-[180px]">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={generating}
                onClick={() => generatePng(true)}
                className="w-full flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white font-bold text-sm py-3.5 rounded-2xl shadow-md shadow-orange-200 transition-colors disabled:opacity-60"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {t('Download PNG Biodata Card', 'PNG बायोडाटा कार्ड डाउनलोड करें')}
              </button>

              <button
                type="button"
                onClick={shareToolOnWhatsApp}
                className="w-full flex items-center justify-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs py-3 rounded-2xl transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                {t('Share Free Maker in Samaj Group', 'समाज WhatsApp ग्रुप में शेयर करें')}
              </button>
            </div>
          </div>

          {/* Convert directly into live Wedly profile */}
          <div className="bg-gradient-to-br from-[#fff3e6] via-white to-[#fef3c7] border border-orange-200 rounded-3xl p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Check className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="font-black text-sm text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                  {t('Want Matching Verified Profiles Now?', 'क्या तुरंत सटीक रिश्ते देखना चाहते हैं?')}
                </h3>
                <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                  {t(
                    'All fields you just filled auto-transfer to Wedly registration — zero re-typing. Complete 80% + photo to unlock 7-day Silver free!',
                    'आपकी ऊपर भरी जानकारी सीधे Wedly में ऑटो-सेव हो जाएगी। 80% + फोटो पर 7-दिन का मुफ्त Silver ट्रायल पाएं!'
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveToWedly}
              className="w-full flex items-center justify-center gap-2 bg-[#431407] hover:bg-[#5c1d0c] text-white font-bold text-xs py-3 rounded-xl transition-colors"
            >
              {t('Save Profile & See Matching Rishtey', 'प्रोफ़ाइल सेव करें व रिश्ते देखें')}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
