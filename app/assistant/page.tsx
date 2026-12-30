'use client'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import WedlyAiClient from '@/components/WedlyAiClient'
import { useLang } from '@/components/LanguageProvider'
import { Sparkles, Mic, ShieldCheck } from 'lucide-react'

export default function AssistantPage() {
  const { t } = useLang()

  return (
    <div className="min-h-screen bg-[#fffaf6] pb-24 md:pb-12">
      <Navbar />
      <div className="pt-[74px] sm:pt-20 max-w-4xl mx-auto px-4 sm:px-6">
        <div className="py-3 sm:py-4 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <div className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 px-3 py-1 rounded-full text-[11px] font-bold text-[#9a3412] mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#c2410c]" /> {t('Wedly Vivah Concierge', 'Wedly AI विवाह सहायक')}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
              {t('Find Matches Just by Speaking or Asking', 'बोलकर या पूछकर सही जीवनसाथी खोजें')}
            </h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span className="inline-flex items-center gap-1 bg-white border border-orange-100 px-2.5 py-1.5 rounded-xl font-semibold">
              <Mic className="w-3.5 h-3.5 text-[#c2410c]" /> {t('Hindi & English Voice', 'हिंदी / अंग्रेजी वॉइस')}
            </span>
            <span className="inline-flex items-center gap-1 bg-white border border-orange-100 px-2.5 py-1.5 rounded-xl font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {t('Gotra Checked', 'गोत्र सुरक्षित')}
            </span>
          </div>
        </div>

        <WedlyAiClient variant="full" />
      </div>

      <div className="hidden md:block mt-8">
        <Footer />
      </div>
    </div>
  )
}
