import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import {
  getPublicSamajStats,
  getSamajPageBySlug,
  SAMAJ_LANDING_PAGES,
  SITE_URL,
} from '@/lib/seo'
import { getCommunityLogo } from '@/lib/communities'
import {
  ArrowRight,
  CalendarHeart,
  CheckCircle2,
  FileText,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'

export const revalidate = 3600

export function generateStaticParams() {
  return SAMAJ_LANDING_PAGES.map(p => ({ slug: p.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string }
}): Promise<Metadata> {
  const cfg = getSamajPageBySlug(params.slug)
  if (!cfg) return {}

  const url = `${SITE_URL}/samaj/${cfg.slug}`
  return {
    title: `${cfg.nameEn} (${cfg.nameHi})`,
    description: cfg.descriptionEn,
    keywords: cfg.keywords,
    alternates: { canonical: url },
    openGraph: {
      title: `${cfg.nameEn} | Wedly`,
      description: cfg.descriptionEn,
      url,
      type: 'website',
      images: [{ url: `${SITE_URL}/android-chrome-512x512.png`, width: 512, height: 512 }],
    },
  }
}

export default async function SamajLandingPage({ params }: { params: { slug: string } }) {
  const cfg = getSamajPageBySlug(params.slug)
  if (!cfg) notFound()

  const stats = await getPublicSamajStats(cfg.communityKey, cfg.cityFilter)
  const logoUrl = getCommunityLogo(cfg.communityKey)
  const displayCount = cfg.cityFilter && stats.cityCount > 0 ? stats.cityCount : stats.communityCount

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: cfg.faqs.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.a,
      },
    })),
  }

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <main className="pt-24 pb-20 px-4 sm:px-8 max-w-5xl mx-auto">
        {/* Hero */}
        <section className="bg-white border border-orange-100 rounded-3xl p-6 sm:p-10 shadow-sm mb-8">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            {logoUrl && (
              <img
                src={logoUrl}
                alt={cfg.nameEn}
                className="w-11 h-11 rounded-full object-cover border border-amber-200 shadow-sm"
              />
            )}
            <span className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 text-[#9a3412] text-xs font-bold px-3.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {displayCount > 0
                ? `${displayCount}+ Verified Profiles Live`
                : `${stats.totalApproved > 0 ? `${stats.totalApproved}+` : 'Verified'} Community Matrimony`}
            </span>
            {cfg.cityFilter && (
              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold px-3 py-1 rounded-full">
                <MapPin className="w-3 h-3" /> {cfg.cityFilter}
              </span>
            )}
          </div>

          <p className="text-xs font-bold text-[#c2410c] uppercase tracking-wider mb-1">
            {cfg.nameHi}
          </p>
          <h1
            className="text-3xl sm:text-5xl font-black text-[#431407] leading-tight mb-3"
            style={{ fontFamily: 'Georgia,serif', letterSpacing: '-1px' }}
          >
            {cfg.headlineEn}
          </h1>
          <p className="text-stone-600 text-sm sm:text-base leading-relaxed max-w-2xl mb-2">
            {cfg.descriptionEn}
          </p>
          <p className="text-stone-500 text-xs sm:text-sm leading-relaxed max-w-2xl mb-6">
            {cfg.descriptionHi}
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/login?next=/onboard"
              className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#9a3412] to-[#c2410c] hover:from-[#7c2d12] hover:to-[#9a3412] text-white font-bold text-sm px-6 py-3.5 rounded-2xl shadow-md shadow-orange-200 transition-all"
            >
              Register Free in 2 Mins <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/biodata-maker"
              className="inline-flex items-center justify-center gap-2 bg-[#fffaf6] hover:bg-orange-50 border border-orange-200 text-[#9a3412] font-bold text-sm px-5 py-3.5 rounded-2xl transition-colors"
            >
              <FileText className="w-4 h-4 text-[#c2410c]" /> Free WhatsApp Biodata Card Maker
            </Link>
            <Link
              href="/assistant"
              className="inline-flex items-center justify-center gap-2 bg-white hover:bg-orange-50 border border-stone-200 text-stone-700 font-bold text-sm px-5 py-3.5 rounded-2xl transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#c2410c]" /> Ask AI Matchmaker
            </Link>
          </div>
        </section>

        {/* Anonymized Verified Member Previews */}
        {stats.previews.length > 0 && (
          <section className="mb-8">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-xl font-black text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                  Verified Sample Profiles
                </h2>
                <p className="text-xs text-stone-500">
                  Names, photos &amp; phone numbers stay protected until you log in safely.
                </p>
              </div>
              <Link href="/profiles" className="text-xs font-bold text-[#c2410c] hover:underline flex-shrink-0">
                Browse All →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {stats.previews.map((p, idx) => (
                <div
                  key={`${p.displayName}-${idx}`}
                  className="bg-white border border-orange-100 rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-100 to-amber-50 border border-orange-200 flex items-center justify-center font-black text-lg text-[#9a3412] flex-shrink-0">
                      {p.initial}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#431407] truncate">
                        {p.displayName} {p.age ? `· ${p.age} yrs` : ''}
                      </p>
                      <p className="text-xs text-stone-500 truncate">
                        {p.city} · {p.occ}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full flex-shrink-0">
                    ✓ Verified
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Active Samaj Event Highlight */}
        {stats.events.length > 0 && (
          <section className="mb-8">
            <h2 className="text-xl font-black text-[#431407] mb-3" style={{ fontFamily: 'Georgia,serif' }}>
              Live Samaj Parichay Sammelan
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {stats.events.map((ev: any) => (
                <div
                  key={ev.id}
                  className="bg-gradient-to-br from-[#fff3e6] to-white border border-orange-200 rounded-2xl p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full mb-2">
                      <CalendarHeart className="w-3 h-3" /> Registration Open
                    </span>
                    <h3 className="font-black text-base text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                      {ev.title_hindi || ev.title}
                    </h3>
                    <p className="text-xs text-stone-600 mt-1">
                      {ev.organizer} {ev.event_date ? `· ${ev.event_date}` : ''}
                    </p>
                  </div>
                  <Link
                    href={`/events?slug=${encodeURIComponent(ev.slug)}`}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                  >
                    Submit Sammelan Form Free →
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Why Families Prefer Wedly */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {[
            {
              title: 'Zero Fake Profiles',
              desc: 'Every account is reviewed before listing so parents never waste time with dead or spam profiles.',
            },
            {
              title: '10s WhatsApp Biodata Card',
              desc: 'Paste text biodatas forwarded in family groups to auto-create a clean PNG card & profile instantly.',
            },
            {
              title: 'Direct Contact Safety',
              desc: 'No public phone leaks and free 7-day Silver unlock on completing 80% profile + photo.',
            },
          ].map(card => (
            <div key={card.title} className="bg-white border border-orange-100 rounded-2xl p-5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-2" />
              <h3 className="font-bold text-sm text-[#431407] mb-1">{card.title}</h3>
              <p className="text-xs text-stone-500 leading-relaxed">{card.desc}</p>
            </div>
          ))}
        </section>

        {/* FAQs */}
        <section className="mb-10">
          <h2 className="text-xl font-black text-[#431407] mb-4" style={{ fontFamily: 'Georgia,serif' }}>
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {cfg.faqs.map(faq => (
              <div key={faq.q} className="bg-white border border-orange-100 rounded-2xl p-5">
                <h3 className="font-bold text-sm text-[#431407] mb-1.5">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Internal SEO Mesh across Samaj Communities */}
        <section className="bg-white border border-orange-100 rounded-2xl p-5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-stone-500 mb-3">
            Explore More Samaj Directories
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMAJ_LANDING_PAGES.filter(p => p.slug !== cfg.slug).map(p => (
              <Link
                key={p.slug}
                href={`/samaj/${p.slug}`}
                className="text-xs font-semibold text-[#7c2d12] bg-[#fffaf6] hover:bg-orange-50 border border-orange-100 px-3 py-1.5 rounded-xl transition-colors"
              >
                {p.nameEn}
              </Link>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
