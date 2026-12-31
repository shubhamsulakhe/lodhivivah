'use client'
import { Suspense, useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Logo from '@/components/Logo'
import { useLang } from '@/components/LanguageProvider'
import {
  Mail, Eye, EyeOff, ArrowRight, ArrowLeft,
  Loader2, CheckCircle, RefreshCw, Lock, KeyRound, Languages,
  ShieldCheck, Sparkles, FileText
} from 'lucide-react'
import toast from 'react-hot-toast'

type Step = 'email' | 'otp' | 'reset-password'
type AuthMode = 'otp' | 'password'

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawNext = searchParams.get('next') || ''
  const nextPath = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null
  const { lang, toggleLang, t } = useLang()

  const [step, setStep] = useState<Step>('email')
  const [authMode, setAuthMode] = useState<AuthMode>('otp')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirm] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [loading, setLoading] = useState(false)
  const [password, setPassword] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [isReset, setIsReset] = useState(false)
  const [liveCount, setLiveCount] = useState<number | null>(null)
  const [liveStates, setLiveStates] = useState<number | null>(null)
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    fetch('/api/stats/live')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d) return
        if (typeof d.totalProfiles === 'number' && d.totalProfiles > 0) setLiveCount(d.totalProfiles)
        if (typeof d.totalStates === 'number' && d.totalStates > 0) setLiveStates(d.totalStates)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(c => c - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [countdown])

  function handleOtpChange(i: number, val: string) {
    if (val.length > 1) val = val.slice(-1)
    const clean = val.replace(/\D/g, '')
    const next = [...otp]
    next[i] = clean
    setOtp(next)
    if (clean && i < 5) otpRefs.current[i + 1]?.focus()
  }

  function handleOtpKey(i: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !otp[i] && i > 0) otpRefs.current[i - 1]?.focus()
  }

  function handleOtpPaste(e: React.ClipboardEvent) {
    e.preventDefault()
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    const next = ['', '', '', '', '', '']
    digits.split('').forEach((d, i) => { next[i] = d })
    setOtp(next)
    otpRefs.current[Math.min(digits.length, 5)]?.focus()
  }

  async function handleSendOTP(forReset = false) {
    if (!email || !email.includes('@')) {
      toast.error(t('Enter a valid email address', 'सही ईमेल पता दर्ज करें'))
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: !forReset },
      })
      if (error) throw error
      toast.success(t('6-digit OTP sent to your email!', 'आपके ईमेल पर 6 अंकों का OTP भेजा गया है!'))
      setStep('otp')
      setOtp(['', '', '', '', '', ''])
      setCountdown(120)
      setIsReset(forReset)
      setTimeout(() => otpRefs.current[0]?.focus(), 100)
    } catch (e: any) {
      toast.error(e.message || t('Failed to send OTP', 'OTP भेजने में समस्या आई'))
    } finally {
      setLoading(false)
    }
  }

  async function routeAfterAuth(userId?: string) {
    const { data: profile } = userId
      ? await supabase
          .from('profiles')
          .select('id, completeness')
          .eq('user_id', userId)
          .maybeSingle()
      : { data: null }

    if (!profile) {
      toast.success(t("Welcome to Wedly! Let's complete your profile.", 'Wedly में स्वागत है! आइए अपनी प्रोफाइल बनाएं।'))
      router.push('/onboard')
      return
    }

    toast.success(t('Welcome back!', 'पुनः स्वागत है!'))
    router.push(nextPath || '/dashboard')
    router.refresh()
  }

  async function handleVerifyOTP() {
    const token = otp.join('')
    if (token.length !== 6) {
      toast.error(t('Enter complete 6-digit OTP', 'पूरा 6 अंकों का OTP दर्ज करें'))
      return
    }
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' })
      if (error) throw error

      if (isReset) {
        setStep('reset-password')
        return
      }

      if (nextPath && nextPath !== '/onboard') {
        const { data: profile } = data.user?.id
          ? await supabase.from('profiles').select('id').eq('user_id', data.user.id).maybeSingle()
          : { data: null }
        if (!profile) {
          router.push('/onboard')
          return
        }
        toast.success(t('Signed in! Continuing…', 'लॉगिन सफल! आगे बढ़ रहे हैं…'))
        router.push(nextPath)
        router.refresh()
        return
      }

      await routeAfterAuth(data.user?.id)
    } catch {
      toast.error(t('Invalid or expired OTP. Please try again.', 'गलत या समाप्त OTP। कृपया पुनः प्रयास करें।'))
    } finally {
      setLoading(false)
    }
  }

  async function handleResetPassword() {
    if (!newPass || newPass.length < 6) {
      toast.error(t('Minimum 6 characters required', 'कम से कम 6 अक्षर दर्ज करें'))
      return
    }
    if (newPass !== confirmPass) {
      toast.error(t('Passwords do not match', 'पासवर्ड मेल नहीं खा रहे'))
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPass })
      if (error) throw error
      toast.success(t('Password updated!', 'पासवर्ड बदल दिया गया!'))
      router.push(nextPath || '/dashboard')
      router.refresh()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault()
    if (!email || !password) {
      toast.error(t('Enter email and password', 'ईमेल और पासवर्ड दर्ज करें'))
      return
    }
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      await routeAfterAuth(data.user?.id)
    } catch {
      toast.error(t('Invalid email or password', 'गलत ईमेल या पासवर्ड'))
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleLogin() {
    setLoading(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''}`,
      },
    })
    if (error) {
      toast.error(error.message)
      setLoading(false)
    }
  }

  const otpFilled = otp.join('').length === 6
  const passStrength = newPass.length === 0 ? 0 : newPass.length < 4 ? 1 : newPass.length < 6 ? 2 : newPass.length < 10 ? 3 : 4
  const passColors = ['', 'bg-red-400', 'bg-yellow-400', 'bg-blue-400', 'bg-emerald-500']
  const passLabels = lang === 'hi'
    ? ['', 'कमज़ोर', 'ठीक', 'अच्छा', 'मज़बूत']
    : ['', 'Weak', 'Fair', 'Good', 'Strong']

  return (
    <div className="min-h-screen flex bg-[#fffaf6]">
      {/* LEFT DESKTOP BRAND PANEL */}
      <div
        className="hidden lg:flex w-5/12 flex-col justify-between p-12 relative overflow-hidden"
        style={{ background: 'linear-gradient(145deg,#431407 0%,#7c2d12 38%,#c2410c 82%,#ea580c 100%)' }}
      >
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle,rgba(255,255,255,0.6) 1px,transparent 1px)', backgroundSize: '26px 26px' }}
        />
        <div
          className="absolute -bottom-10 -right-4 text-[240px] font-black text-white/5 select-none leading-none"
          style={{ fontFamily: 'Georgia,serif' }}
        >
          W
        </div>

        <div className="relative z-10">
          <Logo variant="light" size="lg" />
        </div>

        <div className="relative z-10 max-w-sm my-auto">
          {liveCount !== null && (
            <div className="inline-flex items-center gap-2 bg-white/10 border border-white/15 px-3 py-1 rounded-full text-[11px] font-bold text-amber-200 mb-5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {liveCount}+ {t('Verified Profiles Live', 'सत्यापित प्रोफाइल लाइव')}
            </div>
          )}

          <h2 className="text-white font-black text-3xl leading-tight mb-3" style={{ fontFamily: 'Georgia,serif' }}>
            {t('Trusted Matrimony,', 'भरोसेमंद समाज')}<br />
            <em style={{ fontStyle: 'italic', fontWeight: 300, color: '#fdba74' }}>
              {t('Built for Families.', 'विवाह मंच।')}
            </em>
          </h2>
          <p className="text-white/70 text-sm leading-relaxed mb-8">
            {t(
              'Manual profile verification, Gotra matching, WhatsApp biodata fill & live Samaj Sammelans — free to start.',
              'सत्यापित प्रोफाइल, गोत्र मिलान, WhatsApp बायोडाटा ऑटो-फिल और समाज सम्मेलन — शुरुआत बिल्कुल मुफ्त।'
            )}
          </p>

          <div className="space-y-3">
            {[
              {
                icon: ShieldCheck,
                title: t('Human-Verified Profiles', 'सत्यापित व सुरक्षित प्रोफाइल'),
                desc: t(
                  liveStates ? `Active across ${liveStates}+ Indian states` : 'Real families, direct & safe connect',
                  liveStates ? `${liveStates}+ राज्यों से जुड़े परिवार` : 'असली परिवार, सुरक्षित संपर्क'
                ),
              },
              {
                icon: Sparkles,
                title: t('Wedly AI & Gotra Filter', 'AI मैच व गोत्र जाँच'),
                desc: t('Ask by Hindi/English voice or search strictly', 'हिंदी/अंग्रेजी वॉइस से सटीक रिश्ते खोजें'),
              },
              {
                icon: FileText,
                title: t('10-Second WhatsApp Biodata', 'WhatsApp बायोडाटा ऑटो-फिल'),
                desc: t('Auto-fills your profile & generates PNG card', 'बायोडाटा पेस्ट करते ही प्रोफाइल व कार्ड तैयार'),
              },
            ].map(item => (
              <div key={item.title} className="flex items-start gap-3 bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl p-3.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0">
                  <item.icon className="w-4 h-4 text-amber-200" />
                </div>
                <div className="min-w-0">
                  <p className="text-white text-xs font-bold">{item.title}</p>
                  <p className="text-white/65 text-[11px] leading-snug mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-white/45 text-xs">
          © 2026 Wedly · wedly.co.in
        </p>
      </div>

      {/* RIGHT AUTH PANEL */}
      <div className="w-full lg:w-7/12 flex flex-col min-h-screen relative overflow-y-auto px-4 sm:px-8 py-5">
        <div
          className="absolute top-0 right-0 w-72 h-72 rounded-full pointer-events-none opacity-35"
          style={{ background: 'radial-gradient(circle,rgba(249,115,22,0.18) 0%,transparent 70%)' }}
        />

        {/* Top Utility Strip */}
        <div className="max-w-md w-full mx-auto flex items-center justify-between relative z-10 mb-4 sm:mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 hover:text-[#9a3412] bg-white border border-orange-200/80 px-3 py-1.5 rounded-xl shadow-sm transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('Home', 'होम')}</span>
          </Link>

          <button
            type="button"
            onClick={toggleLang}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-orange-200 bg-white text-[#7c2d12] text-xs font-bold shadow-sm hover:bg-orange-50 transition-colors"
          >
            <Languages className="w-3.5 h-3.5 text-[#c2410c]" />
            <span>{lang === 'hi' ? 'EN' : 'हिंदी'}</span>
          </button>
        </div>

        {/* Main Centered Card */}
        <div className="flex-1 flex flex-col justify-center max-w-md w-full mx-auto relative z-10 py-2">
          <div className="lg:hidden mb-5 flex justify-center">
            <Logo size="md" />
          </div>

          <div className="bg-white rounded-[28px] border border-orange-200/75 shadow-[0_18px_48px_rgba(67,20,7,0.08)] p-5 sm:p-8">
            {/* STEP 1: EMAIL / GOOGLE / PASSWORD */}
            {step === 'email' && (
              <div>
                <div className="mb-5">
                  <h1 className="text-2xl font-black text-[#431407] tracking-tight" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Sign In or Join Free', 'लॉगिन करें या मुफ्त जुड़ें')}
                  </h1>
                  <p className="text-stone-500 text-xs sm:text-sm mt-1">
                    {t('Takes 10 seconds · New users go straight to profile setup', '10 सेकंड में जुड़ें · नए सदस्य सीधे प्रोफाइल बना सकते हैं')}
                  </p>
                </div>

                {/* 1-Tap Google OAuth */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 bg-[#fffaf6] hover:bg-orange-50/70 border border-orange-200 text-stone-800 font-bold text-sm py-3.5 rounded-2xl transition-all shadow-sm disabled:opacity-50"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                  </svg>
                  {t('Continue with Google', 'Google से आगे बढ़ें')}
                </button>

                <div className="flex items-center gap-3 my-4">
                  <div className="flex-1 h-px bg-orange-100" />
                  <span className="text-[11px] text-stone-400 font-semibold uppercase tracking-wider">{t('or', 'या')}</span>
                  <div className="flex-1 h-px bg-orange-100" />
                </div>

                {/* Crisp Mode Switcher */}
                <div className="grid grid-cols-2 bg-[#fffaf6] border border-orange-100 rounded-2xl p-1 mb-4">
                  <button
                    type="button"
                    onClick={() => setAuthMode('otp')}
                    className={`py-2 rounded-xl text-xs font-bold transition-all
                      ${authMode === 'otp' ? 'bg-white text-[#c2410c] shadow-sm border border-orange-100' : 'text-stone-500 hover:text-stone-700'}`}
                  >
                    {t('Email OTP (Fastest)', 'ईमेल OTP (आसान)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('password')}
                    className={`py-2 rounded-xl text-xs font-bold transition-all
                      ${authMode === 'password' ? 'bg-white text-[#c2410c] shadow-sm border border-orange-100' : 'text-stone-500 hover:text-stone-700'}`}
                  >
                    {t('Password', 'पासवर्ड')}
                  </button>
                </div>

                <form
                  onSubmit={
                    authMode === 'otp'
                      ? e => {
                          e.preventDefault()
                          handleSendOTP(false)
                        }
                      : handlePasswordLogin
                  }
                  className="space-y-4"
                >
                  <div>
                    <label className="text-xs font-bold text-stone-600 block mb-1.5">
                      {t('Email Address', 'ईमेल पता')}
                    </label>
                    <div className="relative group">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 group-focus-within:text-[#c2410c] transition-colors" />
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full pl-10 pr-4 py-3 bg-[#fffaf6] border border-orange-200/80 rounded-2xl text-sm font-medium text-stone-800 outline-none focus:border-[#c2410c] focus:bg-white transition-all"
                        autoFocus
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  {authMode === 'password' && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-stone-600">{t('Password', 'पासवर्ड')}</label>
                        <button
                          type="button"
                          onClick={() => handleSendOTP(true)}
                          className="text-[11px] font-bold text-[#c2410c] hover:underline"
                        >
                          {t('Forgot password?', 'पासवर्ड भूल गए?')}
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder={t('Enter your password', 'अपना पासवर्ड दर्ज करें')}
                          className="w-full pl-10 pr-11 py-3 bg-[#fffaf6] border border-orange-200/80 rounded-2xl text-sm font-medium text-stone-800 outline-none focus:border-[#c2410c] focus:bg-white transition-all"
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(p => !p)}
                          aria-label="Toggle password visibility"
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                        >
                          {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !email || (authMode === 'password' && !password)}
                    className="w-full bg-gradient-to-r from-[#c2410c] to-[#ea580c] hover:from-[#9a3412] hover:to-[#c2410c] disabled:opacity-45 text-white font-bold text-sm py-3.5 rounded-2xl shadow-md shadow-orange-200/70 transition-all flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : authMode === 'otp' ? (
                      <>
                        <span>{t('Send 6-Digit OTP', '6 अंकों का OTP भेजें')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        <span>{t('Sign In', 'लॉगिन करें')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="text-[11px] text-stone-400 text-center mt-4">
                  {authMode === 'otp'
                    ? t('No password required · 100% free registration', 'बिना पासवर्ड तुरंत लॉगिन व मुफ्त रजिस्ट्रेशन')
                    : t('Use Email OTP above if signing up for the first time', 'पहली बार जुड़ने के लिए ऊपर "ईमेल OTP" चुनें')}
                </p>
              </div>
            )}

            {/* STEP 2: OTP */}
            {step === 'otp' && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email')
                    setOtp(['', '', '', '', '', ''])
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-[#c2410c] mb-5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> {t('Change email', 'ईमेल बदलें')}
                </button>

                <div className="w-12 h-12 bg-orange-50 border border-orange-200 rounded-2xl flex items-center justify-center mb-4">
                  <Mail className="w-5 h-5 text-[#c2410c]" />
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-[#431407] mb-1" style={{ fontFamily: 'Georgia,serif' }}>
                  {isReset ? t('Verify OTP to Reset', 'रीसेट के लिए OTP दर्ज करें') : t('Enter 6-Digit OTP', '6 अंकों का OTP दर्ज करें')}
                </h2>
                <p className="text-stone-500 text-xs sm:text-sm mb-6">
                  {t('Sent to', 'भेजा गया:')} <strong className="text-stone-800">{email}</strong>
                </p>

                <div className="flex gap-2 sm:gap-2.5 justify-center mb-6" onPaste={handleOtpPaste}>
                  {otp.map((digit, i) => (
                    <input
                      key={i}
                      ref={el => { otpRefs.current[i] = el }}
                      type="tel"
                      inputMode="numeric"
                      autoComplete={i === 0 ? 'one-time-code' : 'off'}
                      maxLength={1}
                      value={digit}
                      onChange={e => handleOtpChange(i, e.target.value)}
                      onKeyDown={e => handleOtpKey(i, e)}
                      className={`w-10 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-black rounded-xl border-2 outline-none transition-all
                        ${digit
                          ? 'border-[#c2410c] bg-orange-50 text-[#9a3412]'
                          : 'border-orange-200/80 hover:border-orange-300 focus:border-[#c2410c] bg-[#fffaf6]'}`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleVerifyOTP}
                  disabled={loading || !otpFilled}
                  className="w-full bg-gradient-to-r from-[#c2410c] to-[#ea580c] hover:from-[#9a3412] hover:to-[#c2410c] disabled:opacity-45 text-white font-bold text-sm py-3.5 rounded-2xl shadow-md shadow-orange-200/70 transition-all flex items-center justify-center gap-2 mb-4"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{t('Verify & Continue', 'सत्यापित करें और आगे बढ़ें')}</span>
                    </>
                  )}
                </button>

                <div className="text-center">
                  {countdown > 0 ? (
                    <p className="text-stone-400 text-xs">
                      {t('Resend code in', 'दोबारा भेजें:')}{' '}
                      <span className="font-bold text-[#c2410c]">{countdown}s</span>
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendOTP(isReset)}
                      disabled={loading}
                      className="text-[#c2410c] text-xs font-bold hover:underline inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> {t('Resend OTP', 'OTP फिर से भेजें')}
                    </button>
                  )}
                  <p className="text-stone-400 text-[11px] mt-1">
                    {t('Also check Spam / Promotions folder if delayed', 'देरी होने पर Spam / Promotions फ़ोल्डर देखें')}
                  </p>
                </div>
              </div>
            )}

            {/* STEP 3: RESET PASSWORD */}
            {step === 'reset-password' && (
              <div>
                <div className="w-12 h-12 bg-orange-50 border border-orange-200 rounded-2xl flex items-center justify-center mb-4">
                  <KeyRound className="w-5 h-5 text-[#c2410c]" />
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-[#431407] mb-1" style={{ fontFamily: 'Georgia,serif' }}>
                  {t('Set New Password', 'नया पासवर्ड सेट करें')}
                </h2>
                <p className="text-stone-500 text-xs mb-5">
                  {t('Account:', 'खाता:')} <strong className="text-stone-800">{email}</strong>
                </p>

                <div className="space-y-4 mb-6">
                  <div>
                    <label className="text-xs font-bold text-stone-600 block mb-1.5">{t('New Password', 'नया पासवर्ड')}</label>
                    <div className="relative">
                      <input
                        type={showNew ? 'text' : 'password'}
                        value={newPass}
                        onChange={e => setNewPass(e.target.value)}
                        placeholder={t('Minimum 6 characters', 'कम से कम 6 अक्षर')}
                        className="w-full px-4 py-3 pr-11 bg-[#fffaf6] border border-orange-200/80 rounded-2xl text-sm outline-none focus:border-[#c2410c] focus:bg-white"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew(p => !p)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400"
                      >
                        {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {newPass.length > 0 && (
                      <div className="mt-2">
                        <div className="flex gap-1.5 mb-1">
                          {[1, 2, 3, 4].map(i => (
                            <div
                              key={i}
                              className={`h-1.5 flex-1 rounded-full transition-all ${passStrength >= i ? passColors[passStrength] : 'bg-stone-200'}`}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] font-semibold text-stone-500">
                          {passLabels[passStrength]}
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-bold text-stone-600 block mb-1.5">{t('Confirm Password', 'पासवर्ड पुष्टि करें')}</label>
                    <input
                      type="password"
                      value={confirmPass}
                      onChange={e => setConfirm(e.target.value)}
                      placeholder={t('Re-enter password', 'दोबारा दर्ज करें')}
                      className={`w-full px-4 py-3 bg-[#fffaf6] border rounded-2xl text-sm outline-none
                        ${confirmPass && confirmPass !== newPass ? 'border-red-300' : confirmPass && confirmPass === newPass ? 'border-emerald-400' : 'border-orange-200/80'}`}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={loading || !newPass || newPass !== confirmPass || newPass.length < 6}
                  className="w-full bg-gradient-to-r from-[#c2410c] to-[#ea580c] hover:from-[#9a3412] hover:to-[#c2410c] disabled:opacity-45 text-white font-bold text-sm py-3.5 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><KeyRound className="w-4 h-4" /> {t('Save & Continue', 'सेव करें और आगे बढ़ें')}</>}
                </button>
              </div>
            )}
          </div>

          <p className="text-center text-[11px] text-stone-400 mt-5">
            {t('By continuing you agree to our', 'आगे बढ़कर आप हमारी')}{' '}
            <Link href="/terms" className="text-[#c2410c] font-semibold hover:underline">{t('Terms', 'शर्तें')}</Link>
            {' '}{t('&', 'और')}{' '}
            <Link href="/privacy" className="text-[#c2410c] font-semibold hover:underline">{t('Privacy Policy', 'गोपनीयता नीति')}</Link>
            {lang === 'hi' ? ' से सहमत हैं' : ''}
          </p>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
          <div className="w-10 h-10 border-2 border-orange-200 border-t-[#c2410c] rounded-full animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  )
}
