'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import {
  Save, Camera, Loader2, ArrowLeft,
  Check, Trash2, Star, X, ShieldCheck, ImagePlus, Sparkles
} from 'lucide-react'
import { STATES, EDUCATION, OCCUPATION, GOTRA, INCOME, HEIGHTS } from '@/lib/utils'
import { useLang } from '@/components/LanguageProvider'
import { computeProfileCompleteness } from '@/lib/subscriptions'
import toast from 'react-hot-toast'

interface PhotoItem {
  id?: string
  photo_url: string
  is_primary: boolean
  sort_order: number
}

const COMMUNITIES = [
  { value: 'lodhi_kshatriya', label: 'Lodhi Kshatriya · लोधी क्षत्रिय' },
  { value: 'yadav', label: 'Yadav Samaj · यादव समाज' },
  { value: 'kurmi', label: 'Kurmi Samaj · कुर्मी समाज' },
  { value: 'kirar', label: 'Kirar Samaj · किरार समाज' },
  { value: 'teli', label: 'Teli Samaj · तेली समाज' },
  { value: 'rajput', label: 'Rajput Samaj · राजपूत समाज' },
  { value: 'brahmin', label: 'Brahmin Samaj · ब्राह्मण समाज' },
  { value: 'kshatriya', label: 'Kshatriya Samaj · क्षत्रिय समाज' },
  { value: 'other', label: 'Other Community · अन्य' },
]

const SECTIONS = [
  { id: 'basic', label: 'Basic Info', hindi: 'बुनियादी जानकारी' },
  { id: 'family', label: 'Family', hindi: 'परिवार' },
  { id: 'career', label: 'Education', hindi: 'शिक्षा' },
  { id: 'location', label: 'Location', hindi: 'स्थान' },
  { id: 'about', label: 'About', hindi: 'बारे में' },
]

export default function ProfileEditPage() {
  const router = useRouter()
  const { lang, t } = useLang()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profile, setProfile] = useState<any>(null)
  const [form, setForm] = useState<any>({})
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [activeSection, setActiveSection] = useState('basic')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [aiBioLoading, setAiBioLoading] = useState(false)
  const [aiBioOptions, setAiBioOptions] = useState<{ style: string; text: string }[]>([])

  useEffect(() => { loadProfile() }, [])

  async function loadProfile() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    const { data: prof } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle()
    if (!prof) { router.push('/onboard'); return }
    setProfile(prof)
    setForm({ ...prof })

    const { data: gallery } = await supabase
      .from('profile_photos')
      .select('id, photo_url, is_primary, sort_order')
      .eq('profile_id', prof.id)
      .order('sort_order', { ascending: true })

    if (gallery && gallery.length > 0) {
      setPhotos(gallery)
    } else if (prof.photo_url) {
      setPhotos([{ photo_url: prof.photo_url, is_primary: true, sort_order: 0 }])
    } else {
      setPhotos([])
    }
    setLoading(false)
  }

  function update(k: string, v: any) { setForm((p: any) => ({ ...p, [k]: v })) }

  async function handleGenerateAiBio() {
    if (aiBioLoading) return
    setAiBioLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'bio', form, lang }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Could not generate bio')
      setAiBioOptions(data.options || [])
      toast.success(t('✨ 2 bio options generated!', '✨ AI ने 2 परिचय विकल्प तैयार किए!'))
    } catch {
      toast.error(t('Could not generate AI bio right now', 'अभी AI परिचय तैयार नहीं हो सका'))
    } finally {
      setAiBioLoading(false)
    }
  }

  async function handleSave() {
    setSaving(true)
    try {
      const comp = computeProfileCompleteness({ ...profile, ...form, photo_url: form.photo_url || profile?.photo_url })
      const { error } = await supabase.from('profiles').update({
        name: form.name,
        gender: form.gender,
        date_of_birth: form.date_of_birth || null,
        community: form.community,
        phone: form.phone,
        whatsapp: form.whatsapp || form.phone,
        gotra: form.gotra || null,
        height_cm: form.height_cm ? Number(form.height_cm) : null,
        complexion: form.complexion,
        marital_status: form.marital_status,
        father_name: form.father_name,
        mother_name: form.mother_name,
        brothers: Number(form.brothers) || 0,
        sisters: Number(form.sisters) || 0,
        family_type: form.family_type,
        family_status: form.family_status,
        education: form.education,
        occupation: form.occupation,
        annual_income: form.annual_income,
        about_me: form.about_me,
        city: form.city,
        state: form.state,
        district: form.district,
        completeness: comp.pct,
      }).eq('id', profile.id)
      if (error) throw error

      // Sync subscription milestone (auto-unlocks 7-day Silver trial if approved & >=80% + photo)
      let trialMessage = ''
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (session?.access_token) {
          const syncRes = await fetch('/api/subscriptions/sync', {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
          })
          if (syncRes.ok) {
            const syncData = await syncRes.json()
            if (syncData.trialGranted) {
              trialMessage = t('🎁 7-Day Free Silver Unlocked!', '🎁 7-दिन का मुफ्त Silver ट्रायल सक्रिय!')
            }
          }
        }
      } catch {}

      toast.success(trialMessage || t('Profile updated!', 'प्रोफाइल अपडेट हो गई!'))
      router.push('/dashboard')
    } catch (e: any) {
      toast.error(e.message || t('Failed to save', 'सेव करने में समस्या आई'))
    } finally { setSaving(false) }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files || [])
    if (selected.length === 0) return

    const remainingSlots = Math.max(0, 5 - photos.length)
    if (remainingSlots === 0) {
      toast.error(t('Maximum 5 photos allowed', 'अधिकतम 5 फोटो ही अपलोड की जा सकती हैं'))
      e.target.value = ''
      return
    }

    const files = selected.slice(0, remainingSlots)
    if (selected.length > remainingSlots) {
      toast(t(`Uploading first ${remainingSlots} photos (max 5 total)`, `केवल ${remainingSlots} फोटो अपलोड हो रही हैं (अधिकतम 5)`))
    }

    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error(t('Each photo must be under 5MB', 'प्रत्येक फोटो 5MB से कम होनी चाहिए'))
        e.target.value = ''
        return
      }
    }

    setPhotoUploading(true)
    try {
      const uploadedItems: PhotoItem[] = []
      let currentCount = photos.length
      let primaryUrl = form.photo_url || ''

      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
        const path = `${profile.id}/photo_${Date.now()}_${i}.${ext}`
        const { error: upErr } = await supabase.storage
          .from('profile-photos').upload(path, file, { upsert: true })
        if (upErr) throw upErr

        const { data: { publicUrl } } = supabase.storage
          .from('profile-photos').getPublicUrl(path)

        const isPrimary = currentCount === 0 && !primaryUrl
        const { data: insertedRow } = await supabase
          .from('profile_photos')
          .insert({
            profile_id: profile.id,
            photo_url: publicUrl,
            is_primary: isPrimary,
            sort_order: currentCount,
          })
          .select('id, photo_url, is_primary, sort_order')
          .maybeSingle()

        if (isPrimary) {
          primaryUrl = publicUrl
          await supabase.from('profiles').update({ photo_url: publicUrl }).eq('id', profile.id)
        }

        uploadedItems.push(
          insertedRow || { photo_url: publicUrl, is_primary: isPrimary, sort_order: currentCount }
        )
        currentCount++
      }

      setPhotos(prev => [...prev, ...uploadedItems])
      if (primaryUrl && primaryUrl !== form.photo_url) {
        setForm((p: any) => ({ ...p, photo_url: primaryUrl }))
      }
      toast.success(
        files.length > 1
          ? t(`${files.length} photos added!`, `${files.length} फोटो जोड़ी गईं!`)
          : t('Photo added to gallery!', 'फोटो गैलरी में जुड़ गई!')
      )
    } catch {
      toast.error(t('Photo upload failed. Please try a JPG/PNG under 5MB.', 'फोटो अपलोड विफल। कृपया 5MB से कम JPG/PNG चुनें।'))
    } finally {
      setPhotoUploading(false)
      e.target.value = ''
    }
  }

  async function handleSetPrimary(target: PhotoItem) {
    try {
      await supabase.from('profiles').update({ photo_url: target.photo_url }).eq('id', profile.id)
      const hasRows = photos.some(p => p.id)
      if (hasRows) {
        await supabase.from('profile_photos').update({ is_primary: false }).eq('profile_id', profile.id)
      }
      let syncedTarget = target
      if (target.id) {
        await supabase.from('profile_photos').update({ is_primary: true }).eq('id', target.id)
      } else {
        const { data: inserted } = await supabase
          .from('profile_photos')
          .insert({
            profile_id: profile.id,
            photo_url: target.photo_url,
            is_primary: true,
            sort_order: 0,
          })
          .select('id, photo_url, is_primary, sort_order')
          .maybeSingle()
        if (inserted) syncedTarget = inserted
      }

      setForm((p: any) => ({ ...p, photo_url: target.photo_url }))
      setPhotos(prev =>
        prev.map(p =>
          p.photo_url === target.photo_url && p.id === target.id
            ? { ...syncedTarget, is_primary: true }
            : { ...p, is_primary: false }
        )
      )
      toast.success(t('Main profile photo updated!', 'मुख्य प्रोफाइल फोटो बदल दी गई!'))
    } catch {
      toast.error(t('Could not update main photo', 'मुख्य फोटो अपडेट नहीं हो पाई'))
    }
  }

  async function handleRemovePhoto(target: PhotoItem, index: number) {
    try {
      if (target.id) {
        await supabase.from('profile_photos').delete().eq('id', target.id)
      }
      const remaining = photos.filter((_, idx) => idx !== index)
      const wasPrimary = target.is_primary || form.photo_url === target.photo_url

      if (wasPrimary) {
        const nextPrimary = remaining[0] || null
        await supabase
          .from('profiles')
          .update({ photo_url: nextPrimary ? nextPrimary.photo_url : null })
          .eq('id', profile.id)
        if (nextPrimary) {
          if (nextPrimary.id) {
            await supabase.from('profile_photos').update({ is_primary: true }).eq('id', nextPrimary.id)
          }
          remaining[0] = { ...nextPrimary, is_primary: true }
        }
        setForm((p: any) => ({ ...p, photo_url: nextPrimary ? nextPrimary.photo_url : null }))
      }

      setPhotos(remaining)
      toast.success(t('Photo removed', 'फोटो हटा दी गई'))
    } catch {
      toast.error(t('Could not remove photo', 'फोटो हटाई नहीं जा सकी'))
    }
  }

  if (loading) return (
    <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
      <div className="w-10 h-10 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin" />
    </div>
  )

  const inputClass = "w-full border border-stone-200 rounded-xl px-4 py-3 text-sm text-stone-800 outline-none focus:border-orange-400 focus:bg-white transition-all bg-[#fffaf6] placeholder:text-stone-400"
  const selectClass = inputClass
  const labelClass = "block text-xs font-semibold text-stone-500 mb-1.5 uppercase tracking-wide"

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <div className="pt-20 pb-24 md:pb-16 max-w-3xl mx-auto px-4 sm:px-6">

        {/* Header */}
        <div className="flex items-center justify-between py-6 sm:py-8">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()}
              className="w-9 h-9 rounded-xl bg-white border border-stone-200 flex items-center
                         justify-center hover:bg-stone-50 transition-colors text-stone-600">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-black text-[#431407]"
                style={{ fontFamily: 'Georgia,serif' }}>{t('Edit Profile', 'प्रोफाइल एडिट करें')}</h1>
              <p className="text-orange-500 text-xs font-medium">
                {t('प्रोफाइल सुधारें · Update your details', 'अपनी जानकारी अपडेट करें')}
              </p>
            </div>
          </div>
          <button onClick={handleSave} disabled={saving}
            className="flex items-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white
                       font-bold text-sm px-5 py-2.5 rounded-xl transition-all
                       shadow-md shadow-orange-200 disabled:opacity-60">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? t('Saving…', 'सेव हो रहा है…') : t('Save Changes', 'सेव करें')}
          </button>
        </div>

        {/* Multi-Photo Gallery */}
        <div className="bg-white rounded-2xl border border-orange-100 p-5 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <div className="relative flex-shrink-0">
                {form.photo_url ? (
                  <img src={form.photo_url}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-orange-100"
                    alt="Profile" />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-orange-50 border-2 border-orange-200
                                  flex items-center justify-center text-xl font-black text-orange-400">
                    {form.name?.charAt(0)}
                  </div>
                )}
                {photoUploading && (
                  <div className="absolute inset-0 bg-white/80 rounded-2xl flex items-center justify-center">
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                  </div>
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-stone-800 text-sm">{t('Profile Photos', 'प्रोफाइल फोटो')}</p>
                  <span className="text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-full">
                    {photos.length}/5
                  </span>
                </div>
                <p className="text-stone-400 text-xs mt-0.5">
                  {t('Upload up to 5 photos · Max 5MB each', 'अधिकतम 5 फोटो अपलोड करें · 5MB तक')}
                </p>
              </div>
            </div>

            {photos.length < 5 && (
              <label className="flex items-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white
                                 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer transition-colors shadow-sm">
                <Camera className="w-3.5 h-3.5" />
                {photoUploading
                  ? t('Uploading…', 'अपलोड हो रहा…')
                  : photos.length > 0
                    ? t('Add More Photos', 'और फोटो जोड़ें')
                    : t('Upload Photo', 'फोटो अपलोड करें')}
                <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} disabled={photoUploading} />
              </label>
            )}
          </div>

          {/* Face Photo Guidance */}
          <div className="flex items-start gap-2.5 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3.5 py-2.5 mb-4">
            <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-800 leading-relaxed">
              <strong className="font-semibold">{t('Photo Tip:', 'फोटो टिप:')}</strong>{' '}
              {t(
                'Clear solo front-face photos receive 3x more responses. Avoid group photos, sunglasses, or blurry screenshots.',
                'साफ चेहरे की सोलो फोटो पर 3 गुना अधिक रिस्पॉन्स मिलते हैं। ग्रुप फोटो, चश्मे या धुंधले स्क्रीनशॉट से बचें।'
              )}
            </p>
          </div>

          {/* 5-Slot Gallery Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {photos.map((photo, idx) => {
              const isMain = photo.is_primary || form.photo_url === photo.photo_url
              return (
                <div key={photo.id || `${photo.photo_url}-${idx}`}
                  className={`relative aspect-[3/4] rounded-xl overflow-hidden border-2 bg-orange-50 group
                    ${isMain ? 'border-[#c2410c]' : 'border-stone-200'}`}>
                  <img src={photo.photo_url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(photo, idx)}
                    aria-label={t('Remove photo', 'फोटो हटाएं')}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 hover:bg-red-600
                               text-white flex items-center justify-center transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {isMain ? (
                    <span className="absolute bottom-1.5 left-1.5 right-1.5 text-center bg-[#c2410c]/95
                                     text-white text-[10px] font-bold py-1 rounded-lg flex items-center justify-center gap-1">
                      <Star className="w-2.5 h-2.5 fill-white" /> {t('Main', 'मुख्य')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSetPrimary(photo)}
                      className="absolute bottom-1.5 left-1.5 right-1.5 bg-white/95 hover:bg-orange-50
                                 text-stone-800 text-[10px] font-bold py-1 rounded-lg shadow transition-colors">
                      {t('Set Main', 'मुख्य बनाएं')}
                    </button>
                  )}
                </div>
              )
            })}

            {Array.from({ length: Math.max(0, 5 - photos.length) }).map((_, emptyIdx) => (
              <label key={`empty-${emptyIdx}`}
                className="aspect-[3/4] rounded-xl border-2 border-dashed border-orange-200 hover:border-orange-400
                           bg-[#fffaf6] hover:bg-orange-50/60 flex flex-col items-center justify-center gap-1
                           cursor-pointer transition-colors text-orange-500">
                <ImagePlus className="w-5 h-5" />
                <span className="text-[10px] font-semibold">{t('Add Photo', 'फोटो जोड़ें')}</span>
                <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} disabled={photoUploading} />
              </label>
            ))}
          </div>
        </div>

        {/* Section tabs — horizontal scroll on mobile */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-5 hide-scrollbar">
          {SECTIONS.map(s => (
            <button key={s.id} onClick={() => setActiveSection(s.id)}
              className={`flex-shrink-0 px-4 py-2 rounded-xl text-xs font-semibold transition-all
                ${activeSection === s.id
                  ? 'bg-[#c2410c] text-white shadow-md shadow-orange-200'
                  : 'bg-white border border-stone-200 text-stone-600 hover:border-orange-300'}`}>
              {t(s.label, s.hindi)}
              <span className={`block text-[9px] mt-0.5 ${activeSection === s.id ? 'text-orange-200' : 'text-stone-400'}`}>
                {lang === 'hi' ? s.label : s.hindi}
              </span>
            </button>
          ))}
        </div>

        {/* Form sections */}
        <div className="bg-white rounded-2xl border border-orange-100 p-5 sm:p-6">

          {/* BASIC */}
          {activeSection === 'basic' && (
            <div className="space-y-4">
              <h2 className="font-bold text-stone-800 mb-4">{t('Basic Information · बुनियादी जानकारी', 'बुनियादी जानकारी · Basic Info')}</h2>
              <div>
                <label className={labelClass}>{t('Full Name *', 'पूरा नाम *')}</label>
                <input value={form.name || ''} onChange={e => update('name', e.target.value)}
                  placeholder={t('Your full name', 'आपका पूरा नाम')} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t('Gender *', 'लिंग *')}</label>
                <div className="grid grid-cols-2 gap-3">
                  {[{ v: 'male', en: 'Male · पुरुष', hi: 'पुरुष (वर)' }, { v: 'female', en: 'Female · महिला', hi: 'महिला (वधू)' }].map(g => (
                    <button key={g.v} type="button" onClick={() => update('gender', g.v)}
                      className={`py-3 rounded-xl border text-sm font-medium transition-all
                        ${form.gender === g.v ? 'bg-orange-50 border-orange-400 text-orange-700' : 'border-stone-200 text-stone-600'}`}>
                      {t(g.en, g.hi)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass}>{t('Date of Birth', 'जन्म तिथि')}</label>
                <input type="date" value={form.date_of_birth || ''}
                  onChange={e => update('date_of_birth', e.target.value)}
                  max={new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
                  className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t('Community', 'समाज')}</label>
                <select value={form.community || ''} onChange={e => update('community', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select Community', 'समाज चुनें')}</option>
                  {COMMUNITIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('Gotra', 'गोत्र')}</label>
                <select value={form.gotra || ''} onChange={e => update('gotra', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select Gotra', 'गोत्र चुनें')}</option>
                  {GOTRA?.map((g: string) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('Mobile Number', 'मोबाइल नंबर')}</label>
                <div className="flex gap-2">
                  <div className="border border-stone-200 rounded-xl px-3 py-3 text-sm font-medium
                  text-stone-600 bg-stone-50 flex-shrink-0 flex items-center">
                    +91
                  </div>
                  <input
                    type="tel"
                    value={form.phone || ''}
                    maxLength={10}
                    onChange={e => update('phone', e.target.value.replace(/\D/g, ''))}
                    placeholder={t('10-digit number', '10 अंकों का मोबाइल नंबर')}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>{t('Height', 'ऊंचाई')}</label>
                <select value={form.height_cm || ''} onChange={e => update('height_cm', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select Height', 'ऊंचाई चुनें')}</option>
                  {HEIGHTS?.map((h: any) => (
                    <option key={typeof h === 'object' ? h.value : h} value={typeof h === 'object' ? h.value : h}>
                      {typeof h === 'object' ? h.label : h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('Marital Status', 'वैवाहिक स्थिति')}</label>
                <select value={form.marital_status || ''} onChange={e => update('marital_status', e.target.value)}
                  className={selectClass}>
                  <option value="never_married">{t('Never Married · अविवाहित', 'अविवाहित')}</option>
                  <option value="divorced">{t('Divorced · तलाकशुदा', 'तलाकशुदा')}</option>
                  <option value="widowed">{t('Widowed · विधवा/विधुर', 'विधवा/विधुर')}</option>
                </select>
              </div>
            </div>
          )}

          {/* FAMILY */}
          {activeSection === 'family' && (
            <div className="space-y-4">
              <h2 className="font-bold text-stone-800 mb-4">{t('Family Details · परिवार', 'परिवार का विवरण')}</h2>
              <div>
                <label className={labelClass}>{t("Father's Name", 'पिता का नाम')}</label>
                <input value={form.father_name || ''} onChange={e => update('father_name', e.target.value)}
                  placeholder={t('e.g. Ram Kumar', 'जैसे: राम कुमार')} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t("Mother's Name", 'माता का नाम')}</label>
                <input value={form.mother_name || ''} onChange={e => update('mother_name', e.target.value)}
                  placeholder={t('e.g. Sita Devi', 'जैसे: सीता देवी')} className={inputClass} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>{t('Brothers', 'भाई')}</label>
                  <input type="number" min={0} max={10} value={form.brothers ?? 0}
                    onChange={e => update('brothers', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>{t('Sisters', 'बहन')}</label>
                  <input type="number" min={0} max={10} value={form.sisters ?? 0}
                    onChange={e => update('sisters', e.target.value)} className={inputClass} />
                </div>
              </div>
              <div>
                <label className={labelClass}>{t('Family Type', 'परिवार का प्रकार')}</label>
                <div className="grid grid-cols-2 gap-3">
                  {[{ v: 'nuclear', en: 'Nuclear · एकल', hi: 'एकल परिवार' }, { v: 'joint', en: 'Joint · संयुक्त', hi: 'संयुक्त परिवार' }].map(ft => (
                    <button key={ft.v} type="button" onClick={() => update('family_type', ft.v)}
                      className={`py-3 rounded-xl border text-sm font-medium transition-all
                        ${form.family_type === ft.v ? 'bg-orange-50 border-orange-400 text-orange-700' : 'border-stone-200 text-stone-600'}`}>
                      {t(ft.en, ft.hi)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* CAREER */}
          {activeSection === 'career' && (
            <div className="space-y-4">
              <h2 className="font-bold text-stone-800 mb-4">{t('Education & Career · शिक्षा और करियर', 'शिक्षा और करियर')}</h2>
              <div>
                <label className={labelClass}>{t('Education', 'शिक्षा')}</label>
                <select value={form.education || ''} onChange={e => update('education', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select Education', 'शिक्षा चुनें')}</option>
                  {EDUCATION?.map((e: string) => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('Occupation', 'व्यवसाय / नौकरी')}</label>
                <select value={form.occupation || ''} onChange={e => update('occupation', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select Occupation', 'व्यवसाय चुनें')}</option>
                  {OCCUPATION?.map((o: string) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('Annual Income', 'वार्षिक आय')}</label>
                <select value={form.annual_income || ''} onChange={e => update('annual_income', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select Income', 'वार्षिक आय चुनें')}</option>
                  {INCOME?.map((i: string) => <option key={i} value={i}>{i}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* LOCATION */}
          {activeSection === 'location' && (
            <div className="space-y-4">
              <h2 className="font-bold text-stone-800 mb-4">{t('Location · स्थान', 'निवास स्थान')}</h2>
              <div>
                <label className={labelClass}>{t('State', 'राज्य')}</label>
                <select value={form.state || ''} onChange={e => update('state', e.target.value)}
                  className={selectClass}>
                  <option value="">{t('Select State', 'राज्य चुनें')}</option>
                  {STATES?.map((s: string) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('City', 'शहर / कस्बा')}</label>
                <input value={form.city || ''} onChange={e => update('city', e.target.value)}
                  placeholder={t('e.g. Jabalpur', 'जैसे: जबलपुर')} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>{t('District', 'जिला')}</label>
                <input value={form.district || ''} onChange={e => update('district', e.target.value)}
                  placeholder={t('e.g. Jabalpur', 'जैसे: जबलपुर')} className={inputClass} />
              </div>
            </div>
          )}

          {/* ABOUT */}
          {activeSection === 'about' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h2 className="font-bold text-stone-800">{t('About You · अपने बारे में', 'अपने बारे में')}</h2>
                <button
                  type="button"
                  onClick={handleGenerateAiBio}
                  disabled={aiBioLoading}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-[#ea580c] to-[#c2410c] hover:from-[#c2410c] hover:to-[#9a3412] text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-sm transition-all disabled:opacity-60"
                >
                  {aiBioLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {t('Write Bio with AI ✨', 'AI से परिचय लिखवाएं ✨')}
                </button>
              </div>

              {aiBioOptions.length > 0 && (
                <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-3.5 space-y-2.5 animate-fade-up">
                  <p className="text-[11px] font-bold text-[#9a3412]">
                    {t('Tap an AI draft to use & customize:', 'पसंदीदा AI परिचय चुनने के लिए क्लिक करें:')}
                  </p>
                  {aiBioOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        update('about_me', opt.text)
                        setAiBioOptions([])
                        toast.success(t('Bio applied!', 'परिचय भर दिया गया!'))
                      }}
                      className="w-full text-left bg-white hover:bg-orange-50 border border-orange-200/80 rounded-xl p-3 transition-colors"
                    >
                      <span className="text-[10px] font-extrabold text-[#c2410c] uppercase tracking-wide block mb-1">
                        {opt.style} · {t('Tap to apply →', 'चुनें →')}
                      </span>
                      <p className="text-xs text-stone-700 leading-relaxed">{opt.text}</p>
                    </button>
                  ))}
                </div>
              )}

              <div>
                <label className={labelClass}>{t('About Yourself', 'स्वयं एवं परिवार का परिचय')}</label>
                <textarea value={form.about_me || ''}
                  onChange={e => update('about_me', e.target.value)}
                  rows={6}
                  placeholder={t(
                    "Write about yourself, your family background, hobbies, and what you're looking for in a life partner…",
                    'अपने बारे में, परिवार, शौक और जीवनसाथी के लिए अपनी अपेक्षाएं लिखें…'
                  )}
                  className={`${inputClass} resize-none leading-relaxed`} />
                <p className="text-xs text-stone-400 mt-1.5">
                  {(form.about_me || '').length} {t('characters', 'अक्षर')}
                </p>
              </div>

              {/* Danger zone */}
              <div className="mt-8 pt-6 border-t border-red-100">
                <p className="text-xs font-bold text-red-500 uppercase tracking-wider mb-3">
                  {t('Danger Zone', 'अकाउंट हटाएं')}
                </p>
                <button
                  onClick={async () => {
                    if (!confirm(t(
                      'Are you sure? This will permanently delete your profile and cannot be undone.',
                      'क्या आप सुनिश्चित हैं? इससे आपकी प्रोफाइल हमेशा के लिए डिलीट हो जाएगी।'
                    ))) return
                    await supabase.from('profiles').delete().eq('id', profile.id)
                    await supabase.auth.signOut()
                    router.push('/')
                    toast.success(t('Account deleted.', 'अकाउंट हटा दिया गया।'))
                  }}
                  className="flex items-center gap-2 text-red-600 hover:text-red-700 text-xs
                             font-semibold border border-red-200 hover:border-red-300 px-4 py-2.5
                             rounded-xl transition-all hover:bg-red-50">
                  <Trash2 className="w-3.5 h-3.5" /> {t('Delete my account', 'मेरा अकाउंट डिलीट करें')}
                </button>
              </div>
            </div>
          )}

          {/* Save button at bottom */}
          <div className="mt-6 pt-5 border-t border-stone-100 flex gap-3">
            <button onClick={() => router.back()}
              className="px-5 py-3 bg-stone-100 text-stone-600 font-semibold text-sm
                         rounded-xl hover:bg-stone-200 transition-colors">
              {t('Cancel', 'रद्द करें')}
            </button>
            <button onClick={handleSave} disabled={saving}
              className="flex-1 flex items-center justify-center gap-2 bg-[#c2410c]
                         hover:bg-[#9a3412] text-white font-bold text-sm py-3 rounded-xl
                         transition-colors disabled:opacity-60">
              {saving
                ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('Saving…', 'सेव हो रहा है…')}</>
                : <><Check className="w-4 h-4" /> {t('Save Changes', 'परिवर्तन सेव करें')}</>}
            </button>
          </div>
        </div>
      </div>
      <div className="hidden md:block">
        <Footer />
      </div>
    </div>
  )
}