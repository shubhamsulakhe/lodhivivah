import type { Metadata } from 'next'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { getPublicSamajStats, SAMAJ_LANDING_PAGES, SITE_URL } from '@/lib/seo'
import { getCommunityLogo } from '@/lib/communities'
import { ArrowRight, CalendarHeart, FileText, ShieldCheck, Sparkles, Users } from 'lucide-react'

export const revalidate = 3600

export const metadata: Metadata = {
  title: 'Samaj Matrimony Directory — Lodhi, Kurmi, Pawar, Kirar, Yadav & More',
  description:
    'Browse verified Indian community matrimony directories on Wedly — Lodhi Kshatriya, Kurmi, Pawar, Kirar, Yadav, Teli & Gond Samaj with Gotra check and Parichay Sammelans.',
  alternates: { canonical: `${SITE_URL}/samaj` },
  openGraph: {
    title: 'Samaj Matrimony Directory | Wedly',
    description: 'Verified Samaj matrimony communities, city hubs & Parichay Sammelans on Wedly.',
    url: `${SITE_URL}/samaj`,
  },
}

export default async function SamajDirectoryPage() {
  const stats = await getPublicSamajStats()

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />

      <main className="pt-24 pb-20 px-4 sm:px-8 max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200 px-3.5 py-1.5 rounded-full text-xs font-bold text-[#9a3412] mb-4">
            <Users className="w-3.5 h-3.5 text-[#c2410c]" />
            <span>
              {stats.totalApproved > 0
                ? `${stats.totalApproved}+ Verified Profiles Live Across India`
                : 'Verified Indian Samaj Communities'}
            </span>
          </div>
          <h1
            className="text-3xl sm:text-5xl font-black text-[#431407] leading-tight mb-3"
            style={{ fontFamily: 'Georgia,serif', letterSpacing: '-1px' }}
          >
            Find Matches in <span className="text-[#c2410c]">Your Own Samaj</span>
          </h1>
          <p className="text-stone-600 text-sm sm:text-base leading-relaxed">
            Human-verified family profiles, Gotra compatibility safety, 10-second WhatsApp biodata card maker &amp; digital Parichay Sammelans — free to join.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login?next=/onboard"
              className="inline-flex items-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white font-bold text-sm px-6 py-3 rounded-2xl shadow-md shadow-orange-200 transition-colors"
            >
              Register Free <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/biodata-maker"
              className="inline-flex items-center gap-2 bg-white hover:bg-orange-50 text-[#9a3412] border border-orange-200 font-bold text-sm px-5 py-3 rounded-2xl transition-colors"
            >
              <FileText className="w-4 h-4 text-[#c2410c]" /> Free WhatsApp Biodata Maker
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
          {SAMAJ_LANDING_PAGES.map(page => {
            const count = stats.countsByCommunity[page.communityKey] || 0
            const logoUrl = getCommunityLogo(page.communityKey)
            return (
              <Link
                key={page.slug}
                href={`/samaj/${page.slug}`}
                className="group bg-white hover:bg-[#fffaf6] border border-orange-100 hover:border-orange-300 rounded-2xl p-5 transition-all hover:shadow-md flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={page.nameEn}
                          className="w-8 h-8 rounded-full object-cover border border-amber-200 flex-shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center text-xs font-black text-[#c2410c] flex-shrink-0">
                          {page.nameEn.charAt(0)}
                        </div>
                      )}
                      <span className="text-[11px] font-bold text-[#c2410c] truncate">{page.nameHi}</span>
                    </div>
                    {count > 0 && (
                      <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full flex-shrink-0">
                        {count}+ live
                      </span>
                    )}
                  </div>
                  <h2
                    className="font-black text-base text-[#431407] group-hover:text-[#c2410c] transition-colors mb-1.5"
                    style={{ fontFamily: 'Georgia,serif' }}
                  >
                    {page.nameEn}
                  </h2>
                  <p className="text-xs text-stone-500 leading-relaxed line-clamp-2">
                    {page.descriptionEn}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#c2410c] pt-2 border-t border-orange-50">
                  Explore {page.cityFilter ? `${page.cityFilter} ` : ''}Matches <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </Link>
            )
          })}
        </div>

        {/* Highlight Banner for Events + Biodata Tool */}
        <div className="bg-gradient-to-r from-[#5c1d0c] to-[#c2410c] rounded-3xl p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-lg">
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-200 mb-1.5">
              Zero-Cost Samaj Tools
            </p>
            <h2 className="text-2xl font-black mb-2" style={{ fontFamily: 'Georgia,serif' }}>
              Got a WhatsApp Biodata or Samaj Event?
            </h2>
            <p className="text-xs sm:text-sm text-orange-100 leading-relaxed">
              Convert plain WhatsApp text into a clean shareable PNG card in 10 seconds, or launch your Sanstha’s online Parichay Sammelan registration free.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 flex-shrink-0">
            <Link
              href="/biodata-maker"
              className="inline-flex items-center gap-1.5 bg-white text-[#431407] font-bold text-xs px-4 py-3 rounded-xl hover:bg-orange-50 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#c2410c]" /> Open Biodata Maker
            </Link>
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs px-4 py-3 rounded-xl transition-colors"
            >
              <CalendarHeart className="w-4 h-4" /> Host / Join Sammelan
            </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Human Verified Profiles
          </span>
          <span>Gotra Safety Built-In</span>
          <span>Mobile Numbers Hidden Publicly</span>
        </div>
      </main>

      <Footer />
    </div>
  )
}
