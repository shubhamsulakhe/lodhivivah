'use client'
import Link from 'next/link'
import Logo from './Logo'
import { useLang } from './LanguageProvider'

export default function Footer() {
  const { lang, t } = useLang()

  return (
    <footer className="bg-gradient-to-b from-[#fff7f0] to-[#ffedd5] border-t border-orange-200/80 text-[#431407]">
      {/* Main footer */}
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">

          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo variant="dark" size="md" showTagline className="mb-4"/>
            <p className="text-stone-600 text-sm leading-relaxed mb-3 max-w-xs">
              {t(
                "India's trusted community matrimony app. Verified profiles, live chat, voice calls & samaj events.",
                'भारत का भरोसेमंद समाज विवाह ऐप। सत्यापित प्रोफ़ाइल, लाइव चैट, वॉइस कॉल व परिचय सम्मेलन।'
              )}
            </p>
            <p className="text-[#c2410c] font-semibold text-xs">
              {t('भारत का भरोसेमंद समाज विवाह मंच', 'अपना समाज, अपना विश्वास')}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-[#7c2d12] text-xs font-extrabold uppercase tracking-widest mb-4">
              {t('Platform', 'प्लेटफ़ॉर्म')}
            </h4>
            <div className="flex flex-col gap-2.5">
              {[
                { href:'/profiles',      label:'Browse Profiles',     hindi:'प्रोफ़ाइल देखें' },
                { href:'/kundli-milan',  label:'36-Gun Kundli Milan', hindi:'कुंडली व गोत्र मिलान' },
                { href:'/biodata-maker', label:'Free Biodata Maker',  hindi:'मुफ्त बायोडाटा कार्ड' },
                { href:'/samaj',         label:'Samaj Directory',     hindi:'समाज डायरेक्टरी' },
                { href:'/login?next=/onboard', label:'Register Free', hindi:'मुफ्त रजिस्टर' },
                { href:'/assistant',     label:'AI Match ✨',          hindi:'AI मैच खोज ✨' },
                { href:'/premium',       label:'Premium Plans',       hindi:'प्रीमियम प्लान' },
                { href:'/events',        label:'Samaj Events',        hindi:'परिचय सम्मेलन' },
              ].map(l => (
                <Link key={l.href} href={l.href}
                  className="text-stone-600 hover:text-[#c2410c] text-sm font-medium transition-colors flex items-center gap-2 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">{t(l.label, l.hindi)}</span>
                </Link>
              ))}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('wedly:open-install'))}
                className="text-[#c2410c] hover:text-[#9a3412] text-sm font-bold transition-colors flex items-center gap-1.5 text-left mt-1"
              >
                <span>📱 {t('Install Mobile App', 'मोबाइल ऐप इंस्टॉल करें')}</span>
              </button>
            </div>
          </div>

          {/* Communities */}
          <div>
            <h4 className="text-[#7c2d12] text-xs font-extrabold uppercase tracking-widest mb-4">
              {t('Communities', 'प्रमुख समाज')}
            </h4>
            <div className="flex flex-col gap-2.5">
              {[
                { href:'/samaj/lodhi-kshatriya', name:'Lodhi Kshatriya', hindi:'लोधी क्षत्रिय' },
                { href:'/samaj/pawar',           name:'Pawar Samaj',     hindi:'पवार समाज'     },
                { href:'/samaj/kirar',           name:'Kirar Samaj',     hindi:'किरार समाज'    },
                { href:'/samaj/kurmi',           name:'Kurmi Samaj',     hindi:'कुर्मी समाज'   },
                { href:'/samaj/yadav',           name:'Yadav Samaj',     hindi:'यादव समाज'     },
                { href:'/samaj',                 name:'All Samaj Hubs →', hindi:'सभी समाज देखें →' },
              ].map(c => (
                <Link key={c.href} href={c.href} className="flex items-center gap-2 group">
                  <span className="w-2 h-2 rounded-full flex-shrink-0 bg-emerald-500"/>
                  <span className="text-sm font-medium text-stone-700 group-hover:text-[#c2410c] transition-colors">{t(c.name, c.hindi)}</span>
                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                    {t('Live', 'सक्रिय')}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Company */}
          <div>
            <h4 className="text-[#7c2d12] text-xs font-extrabold uppercase tracking-widest mb-4">
              {t('Support & Legal', 'सहायता व नियम')}
            </h4>
            <div className="flex flex-col gap-2.5">
              {[
                { href:'/about',   label:'About Wedly',    hindi:'Wedly के बारे में' },
                { href:'/contact', label:'Contact Us',     hindi:'संपर्क करें'       },
                { href:'/help',    label:'Help Center',    hindi:'सहायता केंद्र'     },
                { href:'/privacy', label:'Privacy Policy', hindi:'गोपनीयता नीति'    },
                { href:'/terms',   label:'Terms of Use',   hindi:'उपयोग की शर्तें'   },
              ].map(l => (
                <Link key={l.href} href={l.href}
                  className="text-stone-600 hover:text-[#c2410c] text-sm font-medium transition-colors">
                  {t(l.label, l.hindi)}
                </Link>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-orange-200/80">
              <p className="text-stone-500 text-xs font-semibold mb-1.5">{t('Support', 'सहायता')}</p>
              <a href="mailto:support@wedly.co.in"
                className="text-[#c2410c] hover:text-[#9a3412] text-xs font-bold transition-colors block">
                support@wedly.co.in
              </a>
              <a href="https://wedly.co.in" target="_blank" rel="noopener noreferrer"
                className="text-stone-600 hover:text-[#c2410c] text-xs font-medium transition-colors block mt-1">
                wedly.co.in
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-orange-200/80 bg-[#fff3e6]/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-4 flex flex-col sm:flex-row
                        items-center justify-between gap-3">
          <p className="text-stone-500 text-xs text-center sm:text-left font-medium">
            © 2026 Wedly. {t('Made with ❤️ for Indian families', 'भारतीय परिवारों के लिए ❤️ से निर्मित')}
          </p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="text-stone-500 hover:text-[#c2410c] text-xs font-medium transition-colors">{t('Privacy', 'गोपनीयता')}</Link>
            <Link href="/terms"   className="text-stone-500 hover:text-[#c2410c] text-xs font-medium transition-colors">{t('Terms', 'शर्तें')}</Link>
            <Link href="/contact" className="text-stone-500 hover:text-[#c2410c] text-xs font-medium transition-colors">{t('Contact', 'संपर्क')}</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
