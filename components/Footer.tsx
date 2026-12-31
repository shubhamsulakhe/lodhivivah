'use client'
import Link from 'next/link'
import Logo from './Logo'
import { useLang } from './LanguageProvider'

export default function Footer() {
  const { lang, t } = useLang()

  return (
    <footer className="bg-[#1a0800] text-white">
      {/* Main footer */}
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">

          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo variant="light" size="md" showTagline className="mb-4"/>
            <p className="text-white/50 text-sm leading-relaxed mb-3 max-w-xs">
              {t(
                "India's trusted community matrimony app. Verified profiles, live chat, voice calls & samaj events.",
                'भारत का भरोसेमंद समाज विवाह ऐप। सत्यापित प्रोफ़ाइल, लाइव चैट, वॉइस कॉल व परिचय सम्मेलन।'
              )}
            </p>
            <p className="text-orange-400/70 text-xs">
              {t('भारत का भरोसेमंद समाज विवाह मंच', 'अपना समाज, अपना विश्वास')}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white/80 text-xs font-semibold uppercase tracking-widest mb-4">
              {t('Platform', 'प्लेटफ़ॉर्म')}
            </h4>
            <div className="flex flex-col gap-2.5">
              {[
                { href:'/profiles',  label:'Browse Profiles',  hindi:'प्रोफ़ाइल देखें' },
                { href:'/login?next=/onboard', label:'Register Free', hindi:'मुफ्त रजिस्टर' },
                { href:'/login',     label:'Login',            hindi:'लॉगिन'           },
                { href:'/assistant', label:'AI Match ✨',       hindi:'AI मैच खोज ✨'    },
                { href:'/premium',   label:'Premium Plans',    hindi:'प्रीमियम प्लान' },
                { href:'/events',    label:'Samaj Events',     hindi:'परिचय सम्मेलन'  },
                { href:'/dashboard', label:'Dashboard',        hindi:'डैशबोर्ड'        },
              ].map(l => (
                <Link key={l.href} href={l.href}
                  className="text-white/50 hover:text-white text-sm transition-colors flex items-center gap-2 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">{t(l.label, l.hindi)}</span>
                  <span className="text-[10px] text-white/25 group-hover:text-orange-400/60 transition-colors">
                    {lang === 'hi' ? l.label : l.hindi}
                  </span>
                </Link>
              ))}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event('wedly:open-install'))}
                className="text-orange-300/80 hover:text-orange-200 text-sm font-semibold transition-colors flex items-center gap-1.5 text-left mt-1"
              >
                <span>📱 {t('Install Mobile App', 'मोबाइल ऐप इंस्टॉल करें')}</span>
              </button>
            </div>
          </div>

          {/* Communities */}
          <div>
            <h4 className="text-white/80 text-xs font-semibold uppercase tracking-widest mb-4">
              {t('Communities', 'प्रमुख समाज')}
            </h4>
            <div className="flex flex-col gap-2.5">
              {[
                { name:'Lodhi Kshatriya', hindi:'लोधी क्षत्रिय', active:true  },
                { name:'Pawar Samaj',     hindi:'पवार समाज',     active:true },
                { name:'Kirar Samaj',     hindi:'किरार समाज',    active:true },
                { name:'Kurmi Samaj',     hindi:'कुर्मी समाज',   active:true },
                { name:'Yadav Samaj',     hindi:'यादव समाज',     active:true },
                { name:'Rajput & More',   hindi:'राजपूत व अन्य', active:true },
              ].map(c => (
                <div key={c.name} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-emerald-400"/>
                  <span className="text-sm text-white/75">{t(c.name, c.hindi)}</span>
                  <span className="text-[9px] text-emerald-400/80 font-medium">{t('Live', 'सक्रिय')}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Company */}
          <div>
            <h4 className="text-white/80 text-xs font-semibold uppercase tracking-widest mb-4">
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
                  className="text-white/50 hover:text-white text-sm transition-colors">
                  {t(l.label, l.hindi)}
                </Link>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-white/10">
              <p className="text-white/35 text-xs mb-2">{t('Support', 'सहायता')}</p>
              <a href="mailto:support@wedly.co.in"
                className="text-orange-400/70 hover:text-orange-400 text-xs transition-colors block">
                support@wedly.co.in
              </a>
              <a href="https://wedly.co.in" target="_blank" rel="noopener noreferrer"
                className="text-orange-400/70 hover:text-orange-400 text-xs transition-colors block mt-1">
                wedly.co.in
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-4 flex flex-col sm:flex-row
                        items-center justify-between gap-3">
          <p className="text-white/35 text-xs text-center sm:text-left">
            © 2026 Wedly. {t('Made with ❤️ for Indian families', 'भारतीय परिवारों के लिए ❤️ से निर्मित')}
          </p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="text-white/35 hover:text-white/60 text-xs transition-colors">{t('Privacy', 'गोपनीयता')}</Link>
            <Link href="/terms"   className="text-white/35 hover:text-white/60 text-xs transition-colors">{t('Terms', 'शर्तें')}</Link>
            <Link href="/contact" className="text-white/35 hover:text-white/60 text-xs transition-colors">{t('Contact', 'संपर्क')}</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
