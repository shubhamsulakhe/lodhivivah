'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { COMMUNITIES } from '@/lib/communities'
import { GOTRA } from '@/lib/utils'
import { useLang } from '@/components/LanguageProvider'
import { KundliMatchResult } from '@/lib/vedicKundli'
import { SITE_URL } from '@/lib/seoConfig'
import { renderKundliCanvasPng } from '@/lib/clientCardCanvas'
import {
  ArrowRight,
  CheckCircle2,
  Download,
  HeartHandshake,
  Info,
  Loader2,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stars,
} from 'lucide-react'
import toast from 'react-hot-toast'

interface PartyState {
  name: string
  dob: string
  birthTime: string
  gotra: string
  community: string
}

const SAMPLE_GROOM: PartyState = {
  name: 'Rahul Singh Lodhi',
  dob: '1998-08-14',
  birthTime: '09:30',
  gotra: 'Kashyap',
  community: 'lodhi_kshatriya',
}

const SAMPLE_BRIDE: PartyState = {
  name: 'Priya Patel',
  dob: '2000-02-19',
  birthTime: '16:45',
  gotra: 'Bharadwaj',
  community: 'lodhi_kshatriya',
}

export default function KundliMilanClient() {
  const router = useRouter()
  const { lang, t } = useLang()

  const [groom, setGroom] = useState<PartyState>({
    name: '',
    dob: '',
    birthTime: '',
    gotra: '',
    community: 'lodhi_kshatriya',
  })
  const [bride, setBride] = useState<PartyState>({
    name: '',
    dob: '',
    birthTime: '',
    gotra: '',
    community: 'lodhi_kshatriya',
  })

  const [loading, setLoading] = useState(false)
  const [downloadingCard, setDownloadingCard] = useState(false)
  const [result, setResult] = useState<KundliMatchResult | null>(null)
  const [liveCount, setLiveCount] = useState(0)
  const [aiSummary, setAiSummary] = useState<string | null>(null)

  async function runCalculation(gData = groom, bData = bride) {
    if ((!gData.name.trim() && !gData.dob) || (!bData.name.trim() && !bData.dob)) {
      toast.error(
        t(
          'Enter Name or Birth Date for both Groom and Bride',
          'कृपया वर और वधू दोनों का नाम या जन्मतिथि दर्ज करें'
        )
      )
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/kundli-milan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groom: gData, bride: bData, lang }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Calculation failed')
      setResult(data.result)
      setLiveCount(data.liveMatchingCount || 0)
      setAiSummary(data.aiSummary || null)
    } catch (e: any) {
      toast.error(e.message || t('Something went wrong', 'गणना में समस्या आई'))
    } finally {
      setLoading(false)
    }
  }

  async function downloadScoreCard() {
    if (!result) return
    setDownloadingCard(true)
    try {
      const blob = await renderKundliCanvasPng(result)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `wedly-kundli-${result.totalScore}-36.png`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(t('36-Gun Score Card downloaded!', '36-गुण स्कोर कार्ड डाउनलोड हो गया!'))
    } catch {
      toast.error(t('Could not download score card', 'कार्ड डाउनलोड नहीं हो सका'))
    } finally {
      setDownloadingCard(false)
    }
  }

  function shareOnWhatsApp() {
    if (!result) return
    const text = `🕉️ *Wedly 36-Gun Ashtakoot Milan*\n${result.groom.name} (${result.groom.rashi.nameHi}) ❤️ ${result.bride.name} (${result.bride.rashi.nameHi})\n✅ *Score:* ${result.totalScore} / 36 Gun — ${result.verdictHi}\n\nCheck yours free in 5s: ${SITE_URL}/kundli-milan`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  function exploreMatchingProfiles() {
    if (typeof window !== 'undefined') {
      const p = JSON.stringify({
        name: groom.name,
        dob: groom.dob,
        date_of_birth: groom.dob,
        gotra: groom.gotra,
        community: groom.community,
        gender: 'male',
      })
      try {
        sessionStorage.setItem('wedly_prefill', p)
        localStorage.setItem('wedly_prefill', p)
      } catch {}
    }
    router.push('/login?next=/onboard')
  }

  const tierColors =
    result?.tier === 'uttam' || result?.tier === 'shreshtha'
      ? { ring: 'border-emerald-300 bg-emerald-50 text-emerald-800', badge: 'bg-emerald-600 text-white' }
      : result?.tier === 'madhyam'
        ? { ring: 'border-amber-300 bg-amber-50 text-amber-900', badge: 'bg-amber-600 text-white' }
        : { ring: 'border-rose-300 bg-rose-50 text-rose-800', badge: 'bg-rose-600 text-white' }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-24 pb-24 md:pb-16">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto mb-8">
        <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200 px-3.5 py-1.5 rounded-full text-xs font-bold text-[#9a3412] mb-3">
          <Stars className="w-3.5 h-3.5 text-[#c2410c]" />
          <span>{t('Sidereal Vedic Ashtakoot · 100% Free', 'वैदिक अष्टकूट गणना · गोत्र सुरक्षा सहित')}</span>
        </div>
        <h1
          className="text-3xl sm:text-5xl font-black text-[#431407] leading-tight mb-2.5"
          style={{ fontFamily: 'Georgia,serif', letterSpacing: '-1px' }}
        >
          {t('36-Gun ', '36-गुण ')}
          <span className="text-[#c2410c]">{t('Kundli & Gotra Milan', 'कुंडली व गोत्र मिलान')}</span>
        </h1>
        <p className="text-stone-600 text-sm sm:text-base">
          {t(
            'Real planetary Moon Nakshatra calculation with Bhakoot & Nadi Parihar rules — enter birth date or match by Rashi name.',
            'जन्मतिथि व समय से सटीक नक्षत्र, राशि व 8 कूट मिलान — जन्म समय न होने पर नाम से भी जांचें।'
          )}
        </p>
      </div>

      {/* Groom & Bride Form Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
        {/* Groom */}
        <div className="bg-white border border-orange-200/80 rounded-3xl p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#9a3412] bg-orange-50 border border-orange-200 px-3 py-1 rounded-full">
              👨 {t("Groom's Details", 'वर की जानकारी')}
            </span>
            <button
              type="button"
              onClick={() => {
                setGroom(SAMPLE_GROOM)
                setBride(SAMPLE_BRIDE)
                runCalculation(SAMPLE_GROOM, SAMPLE_BRIDE)
              }}
              className="text-[11px] font-bold text-[#c2410c] hover:underline"
            >
              {t('Try Sample ✨', 'उदाहरण जांचें ✨')}
            </button>
          </div>

          <div>
            <label className="label">{t('Name', 'नाम')}</label>
            <input
              value={groom.name}
              onChange={e => setGroom(p => ({ ...p, name: e.target.value }))}
              placeholder={t('e.g. Rahul Singh Lodhi', 'जैसे: राहुल सिंह लोधी')}
              className="input"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">{t('Birth Date', 'जन्मतिथि')}</label>
              <input
                type="date"
                value={groom.dob}
                onChange={e => setGroom(p => ({ ...p, dob: e.target.value }))}
                className="input"
              />
            </div>
            <div>
              <label className="label">{t('Birth Time (Optional)', 'जन्म समय (वैकल्पिक)')}</label>
              <input
                type="time"
                value={groom.birthTime}
                onChange={e => setGroom(p => ({ ...p, birthTime: e.target.value }))}
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">{t('Samaj', 'समाज')}</label>
              <select
                value={groom.community}
                onChange={e => {
                  const val = e.target.value
                  setGroom(p => ({ ...p, community: val }))
                  setBride(p => ({ ...p, community: val }))
                }}
                className="input"
              >
                {COMMUNITIES.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">{t('Gotra (Optional)', 'गोत्र (वैकल्पिक)')}</label>
              <select
                value={groom.gotra}
                onChange={e => setGroom(p => ({ ...p, gotra: e.target.value }))}
                className="input"
              >
                <option value="">{t('Select Gotra', 'गोत्र चुनें')}</option>
                {GOTRA.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Bride */}
        <div className="bg-white border border-rose-200/80 rounded-3xl p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-800 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full">
              👰 {t("Bride's Details", 'वधू की जानकारी')}
            </span>
          </div>

          <div>
            <label className="label">{t('Name', 'नाम')}</label>
            <input
              value={bride.name}
              onChange={e => setBride(p => ({ ...p, name: e.target.value }))}
              placeholder={t('e.g. Priya Patel', 'जैसे: प्रिया पटेल')}
              className="input"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">{t('Birth Date', 'जन्मतिथि')}</label>
              <input
                type="date"
                value={bride.dob}
                onChange={e => setBride(p => ({ ...p, dob: e.target.value }))}
                className="input"
              />
            </div>
            <div>
              <label className="label">{t('Birth Time (Optional)', 'जन्म समय (वैकल्पिक)')}</label>
              <input
                type="time"
                value={bride.birthTime}
                onChange={e => setBride(p => ({ ...p, birthTime: e.target.value }))}
                className="input"
              />
            </div>
          </div>

          <div>
            <label className="label">{t('Gotra (Optional)', 'गोत्र (वैकल्पिक)')}</label>
            <select
              value={bride.gotra}
              onChange={e => setBride(p => ({ ...p, gotra: e.target.value }))}
              className="input"
            >
              <option value="">{t('Select Gotra', 'गोत्र चुनें')}</option>
              {GOTRA.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Primary CTA */}
      <div className="flex justify-center mb-8">
        <button
          type="button"
          disabled={loading}
          onClick={() => runCalculation()}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#9a3412] to-[#c2410c] hover:from-[#7c2d12] hover:to-[#9a3412] text-white font-bold text-base px-8 py-4 rounded-2xl shadow-lg shadow-orange-200 transition-all hover:-translate-y-0.5 disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <HeartHandshake className="w-5 h-5" />}
          {loading ? t('Calculating Planetary Match…', 'ग्रह व नक्षत्र गणना हो रही है…') : t('Check 36-Gun Compatibility', '36-गुण मिलान देखें')}
        </button>
      </div>

      {/* Live Match Results */}
      {result && (
        <div className="space-y-5 animate-fade-up">
          {/* Top Verdict Banner */}
          <div className="bg-white border border-orange-200 rounded-3xl p-5 sm:p-7 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className={`border-2 rounded-3xl px-5 py-4 text-center flex-shrink-0 ${tierColors.ring}`}>
                  <div className="text-3xl sm:text-4xl font-black leading-none" style={{ fontFamily: 'Georgia,serif' }}>
                    {result.totalScore}
                    <span className="text-base font-bold opacity-60">/36</span>
                  </div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider mt-1">
                    {t('Ashtakoot Gun', 'अष्टकूट गुण')}
                  </p>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className={`text-[11px] font-bold px-3 py-0.5 rounded-full ${tierColors.badge}`}>
                      {lang === 'hi' ? result.verdictHi : result.verdictEn}
                    </span>
                    {result.gotraSafe === true && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        <ShieldCheck className="w-3.5 h-3.5" /> {t('Gotra Safe', 'गोत्र सुरक्षित')}
                      </span>
                    )}
                    {result.gotraSafe === false && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full">
                        <ShieldAlert className="w-3.5 h-3.5" /> {t('Same Gotra Alert', 'समान गोत्र चेतावनी')}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-[#431407]">
                    {result.groom.name} ({lang === 'hi' ? result.groom.rashi.nameHi : result.groom.rashi.nameEn}) ↔{' '}
                    {result.bride.name} ({lang === 'hi' ? result.bride.rashi.nameHi : result.bride.rashi.nameEn})
                  </p>

                  {aiSummary && (
                    <p className="text-xs sm:text-sm text-stone-600 mt-1.5 leading-relaxed">
                      ✨ {aiSummary}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 flex-shrink-0">
                <button
                  type="button"
                  disabled={downloadingCard}
                  onClick={downloadScoreCard}
                  className="inline-flex items-center gap-1.5 bg-[#431407] hover:bg-[#5c1d0c] text-white text-xs font-bold px-4 py-2.5 rounded-xl disabled:opacity-50"
                >
                  {downloadingCard ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  {t('Score Card PNG', 'स्कोर कार्ड PNG')}
                </button>
                <button
                  type="button"
                  onClick={shareOnWhatsApp}
                  className="inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold px-4 py-2.5 rounded-xl"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  {t('WhatsApp', 'WhatsApp शेयर')}
                </button>
              </div>
            </div>

            {/* Rashi / Nakshatra Comparison Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5 pt-5 border-t border-orange-100 text-xs">
              {[
                { label: t('Groom Nakshatra & Rashi', 'वर राशि व नक्षत्र'), data: result.groom },
                { label: t('Bride Nakshatra & Rashi', 'वधू राशि व नक्षत्र'), data: result.bride },
              ].map(side => (
                <div key={side.label} className="bg-[#fffaf6] border border-orange-100 rounded-2xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{side.label}</p>
                    <p className="font-bold text-[#431407] mt-0.5">
                      {side.data.rashi.nameEn} · {side.data.nakshatra.nameEn} ({t(`Pada ${side.data.pada}`, `चरण ${side.data.pada}`)})
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {side.data.ganaLabel} · {side.data.nadiLabel} {t('Nadi', 'नाड़ी')}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold bg-white border border-orange-100 text-stone-600 px-2 py-1 rounded-lg flex-shrink-0">
                    {side.data.source === 'drik_dob_time'
                      ? 'Drik (Time)'
                      : side.data.source === 'drik_dob_noon'
                        ? 'Drik (Noon)'
                        : 'Name Rashi'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 8 Ashtakoot Pillars */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {result.kootas.map(k => {
              const pct = Math.round((k.score / k.max) * 100)
              const barColor =
                k.status === 'excellent'
                  ? 'bg-emerald-500'
                  : k.status === 'good'
                    ? 'bg-amber-500'
                    : k.status === 'caution'
                      ? 'bg-orange-400'
                      : 'bg-rose-500'
              return (
                <div key={k.key} className="bg-white border border-orange-100 rounded-2xl p-4 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-bold text-xs sm:text-sm text-[#431407]">
                        {lang === 'hi' ? `${k.nameHi} (${k.nameEn})` : k.nameEn}
                      </span>
                      <span className="text-xs font-black text-[#c2410c]">
                        {k.score}/{k.max}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden mb-2">
                      <div className={`h-full ${barColor} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-snug">
                    {lang === 'hi' ? k.summaryHi : k.summaryEn}
                  </p>
                </div>
              )
            })}
          </div>

          {/* Notes & Exceptions */}
          {(lang === 'hi' ? result.notesHi : result.notesEn).length > 0 && (
            <div className="bg-[#fffaf6] border border-orange-200 rounded-2xl p-4 space-y-1.5">
              {(lang === 'hi' ? result.notesHi : result.notesEn).map((note, idx) => (
                <p key={idx} className="text-xs text-[#7c2d12] flex items-start gap-2 font-medium">
                  <Info className="w-4 h-4 text-[#c2410c] flex-shrink-0 mt-0.5" />
                  <span>{note}</span>
                </p>
              ))}
            </div>
          )}

          {/* Live Samaj Conversion Strip */}
          <div className="bg-gradient-to-r from-[#5c1d0c] to-[#c2410c] rounded-3xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200 mb-1 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> {t('Live Wedly Community Match', 'Wedly लाइव समाज मिलान')}
              </p>
              <h2 className="text-xl font-black" style={{ fontFamily: 'Georgia,serif' }}>
                {liveCount > 0
                  ? t(`${liveCount}+ Verified Samaj Profiles Match Your Gotra Safely`, `आपके गोत्र के अनुसार ${liveCount}+ सत्यापित रिश्ते सक्रिय हैं`)
                  : t('Browse Verified Samaj Profiles Free', 'मुफ्त रजिस्टर कर सत्यापित रिश्ते देखें')}
              </h2>
              <p className="text-xs text-orange-100 mt-1">
                {t(
                  'Your details carry over automatically — zero re-typing. Complete 80% + photo for 7-day free Silver!',
                  'आपकी जानकारी ऑटो-सेव होगी। 80% प्रोफ़ाइल + फोटो पर 7-दिन का मुफ्त Silver ट्रायल पाएं!'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={exploreMatchingProfiles}
              className="inline-flex items-center justify-center gap-2 bg-white text-[#431407] hover:bg-orange-50 font-bold text-xs px-5 py-3.5 rounded-xl flex-shrink-0 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {t('See Matching Profiles', 'रिश्ते देखें')}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
