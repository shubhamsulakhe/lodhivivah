'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { getCommunityLabel, getCommunityLogo } from '@/lib/communities'
import { getAge } from '@/lib/utils'
import QrCodeImg from '@/components/QrCodeImg'
import { ArrowLeft, BookOpen, Eye, EyeOff, Loader2, Printer } from 'lucide-react'
import toast from 'react-hot-toast'

const ADMIN_ID = process.env.NEXT_PUBLIC_ADMIN_USER_ID

interface Registration {
  id: string
  candidate_type: 'युवक' | 'युवती'
  name: string
  father_name: string
  mother_name: string
  date_of_birth: string
  birth_place?: string
  birth_time?: string
  height?: string
  education: string
  occupation: string
  siblings_detail?: string
  address: string
  mobile: string
  status: string
  claim_token?: string
}

interface EventData {
  id: string
  slug: string
  title: string
  title_hindi: string
  organizer: string
  community?: string
  event_date: string
  banner_url?: string
  venue?: string
}

function PatrikaContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialEventId = searchParams.get('eventId') || ''

  const [loading, setLoading] = useState(true)
  const [events, setEvents] = useState<EventData[]>([])
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null)
  const [registrations, setRegistrations] = useState<Registration[]>([])
  const [typeFilter, setTypeFilter] = useState<'all' | 'युवक' | 'युवती'>('all')
  const [includePending, setIncludePending] = useState(false)
  const [showPhones, setShowPhones] = useState(true)
  const [columns, setColumns] = useState<1 | 2>(2)
  const [origin, setOrigin] = useState('https://www.wedly.co.in')

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setOrigin(window.location.origin)
    }
    init()
  }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.id !== ADMIN_ID) {
      router.push('/dashboard')
      return
    }
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token || ''
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

    try {
      const res = await fetch('/api/events?scope=admin', { headers, cache: 'no-store' })
      const data = await res.json()
      const list: EventData[] = data.events || []
      setEvents(list)
      if (list.length > 0) {
        const picked = (initialEventId && list.find(e => e.id === initialEventId)) || list[0]
        await loadRegistrations(picked, headers)
      }
    } catch {
      toast.error('Failed to load event Patrika data')
    } finally {
      setLoading(false)
    }
  }

  async function loadRegistrations(event: EventData, authHeaders?: Record<string, string>) {
    setSelectedEvent(event)
    let headers = authHeaders
    if (!headers) {
      const { data: { session } } = await supabase.auth.getSession()
      headers = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}
    }
    const res = await fetch(`/api/events/${event.id}/registrations`, { headers, cache: 'no-store' })
    const data = await res.json()
    if (res.ok) {
      setRegistrations(data.registrations || [])
    } else {
      toast.error(data?.error || 'Could not load registrations')
    }
  }

  const printableList = registrations.filter(r => {
    if (r.status === 'rejected') return false
    if (!includePending && r.status !== 'approved') return false
    if (typeFilter !== 'all' && r.candidate_type !== typeFilter) return false
    return true
  })

  const yuvakCount = printableList.filter(r => r.candidate_type === 'युवक').length
  const yuvatiCount = printableList.filter(r => r.candidate_type === 'युवती').length
  const eventLogo = selectedEvent?.banner_url || getCommunityLogo(selectedEvent?.community)
  const publicEventUrl = selectedEvent?.slug
    ? `${origin}/events?slug=${encodeURIComponent(selectedEvent.slug)}`
    : `${origin}/events`

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#c2410c]" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fffaf6] print:bg-white">
      {/* Control Toolbar (Hidden when printing/saving PDF) */}
      <div className="print:hidden sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-orange-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/events"
              className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-[#7c2d12] flex items-center justify-center hover:bg-orange-100"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-base font-black text-[#431407] flex items-center gap-1.5" style={{ fontFamily: 'Georgia,serif' }}>
                <BookOpen className="w-4 h-4 text-[#c2410c]" /> Vivah Parichay Patrika (Print / PDF)
              </h1>
              <p className="text-[11px] text-stone-500">
                Ready for WhatsApp group PDF circulation with Wedly QR codes
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {events.length > 1 && (
              <select
                value={selectedEvent?.id || ''}
                onChange={e => {
                  const found = events.find(ev => ev.id === e.target.value)
                  if (found) loadRegistrations(found)
                }}
                className="border border-orange-200 rounded-xl px-3 py-2 text-xs font-semibold bg-[#fffaf6] text-stone-700"
              >
                {events.map(ev => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title_hindi || ev.title}
                  </option>
                ))}
              </select>
            )}

            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as 'all' | 'युवक' | 'युवती')}
              className="border border-orange-200 rounded-xl px-3 py-2 text-xs font-semibold bg-[#fffaf6] text-stone-700"
            >
              <option value="all">सभी ({printableList.length})</option>
              <option value="युवक">केवल युवक</option>
              <option value="युवती">केवल युवती</option>
            </select>

            <button
              type="button"
              onClick={() => setIncludePending(p => !p)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors
                ${includePending ? 'bg-amber-100 border-amber-300 text-amber-900' : 'bg-white border-stone-200 text-stone-600'}`}
            >
              {includePending ? '✓ Including Pending' : 'Approved Only'}
            </button>

            <button
              type="button"
              onClick={() => setShowPhones(p => !p)}
              className="px-3 py-2 rounded-xl text-xs font-bold border border-stone-200 bg-white text-stone-700 flex items-center gap-1"
            >
              {showPhones ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5 text-stone-400" />}
              {showPhones ? 'Mobile Visible' : 'Mobile Hidden'}
            </button>

            <button
              type="button"
              onClick={() => setColumns(c => (c === 2 ? 1 : 2))}
              className="px-3 py-2 rounded-xl text-xs font-bold border border-stone-200 bg-white text-stone-700"
            >
              {columns === 2 ? '2 / Row' : '1 / Row'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF
            </button>
          </div>
        </div>
      </div>

      {/* Printable Document Sheet */}
      <div className="max-w-5xl mx-auto px-4 py-6 print:max-w-none print:px-0 print:py-0">
        {selectedEvent && (
          <div className="bg-white rounded-3xl border-2 border-[#c2410c]/30 p-6 mb-6 print:rounded-2xl print:mb-4 print:p-5 shadow-sm print:shadow-none">
            <div className="flex flex-col sm:flex-row print:flex-row items-center justify-between gap-4 border-b border-orange-100 pb-4 mb-4">
              <div className="flex items-center gap-4 text-center sm:text-left print:text-left">
                {eventLogo && (
                  <img
                    src={eventLogo}
                    alt={selectedEvent.organizer}
                    className="w-20 h-20 rounded-full object-cover border-2 border-amber-300 shadow-sm flex-shrink-0"
                  />
                )}
                <div>
                  <p className="text-xs font-bold text-[#c2410c] uppercase tracking-wider">
                    {selectedEvent.organizer} · {getCommunityLabel(selectedEvent.community || 'lodhi_kshatriya')}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-black text-[#431407] mt-0.5" style={{ fontFamily: 'Georgia,serif' }}>
                    विवाह परिचय पत्रिका — {new Date(selectedEvent.event_date.slice(0, 10) + 'T00:00:00').getFullYear()}
                  </h2>
                  <p className="text-sm text-stone-600 font-semibold mt-0.5">
                    {selectedEvent.title_hindi || selectedEvent.title} ·{' '}
                    {new Date(selectedEvent.event_date.slice(0, 10) + 'T00:00:00').toLocaleDateString('hi-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center flex-shrink-0 bg-[#fffaf6] border border-orange-200 rounded-2xl p-2.5">
                <QrCodeImg value={publicEventUrl} size={78} alt="Event QR" />
                <span className="text-[9px] font-bold text-[#7c2d12] mt-1">नया पंजीयन / लाइव लिंक</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#7c2d12]">
              <div className="flex items-center gap-3">
                <span className="bg-orange-50 px-3 py-1 rounded-full border border-orange-200">
                  कुल परिचय: {printableList.length}
                </span>
                <span className="bg-blue-50 text-blue-800 px-3 py-1 rounded-full border border-blue-200">
                  युवक: {yuvakCount}
                </span>
                <span className="bg-pink-50 text-pink-800 px-3 py-1 rounded-full border border-pink-200">
                  युवती: {yuvatiCount}
                </span>
              </div>
              <span className="text-stone-500 font-medium">
                डिजिटल मंच: <strong className="text-[#c2410c]">wedly.co.in</strong>
              </span>
            </div>
          </div>
        )}

        {printableList.length === 0 ? (
          <div className="bg-white rounded-3xl border border-orange-100 p-12 text-center">
            <p className="font-bold text-stone-700 mb-1">No matching registrations selected</p>
            <p className="text-xs text-stone-500">
              Approve registrations in Events Admin or toggle &ldquo;Including Pending&rdquo; above.
            </p>
          </div>
        ) : (
          <div className={`grid gap-4 print:gap-3 ${columns === 2 ? 'grid-cols-1 md:grid-cols-2 print:grid-cols-2' : 'grid-cols-1'}`}>
            {printableList.map((r, idx) => {
              const claimUrl = r.claim_token
                ? `${origin}/claim/${r.id}?k=${r.claim_token}`
                : publicEventUrl
              const age = r.date_of_birth ? getAge(r.date_of_birth) : null

              return (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border-2 border-orange-200/80 p-4 print:p-3.5 shadow-sm print:shadow-none break-inside-avoid flex flex-col justify-between"
                >
                  <div>
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2 border-b border-orange-100 pb-2.5 mb-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-black text-white bg-[#7c2d12] px-2 py-0.5 rounded-md">
                            #{String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border
                            ${r.candidate_type === 'युवक'
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : 'bg-pink-50 text-pink-800 border-pink-200'}`}>
                            {r.candidate_type}
                          </span>
                          {r.status === 'pending' && (
                            <span className="text-[9px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                              Pending
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-black text-[#431407] mt-1" style={{ fontFamily: 'Georgia,serif' }}>
                          {r.name}
                          {age ? <span className="text-xs font-bold text-stone-500 ml-1.5">({age} वर्ष)</span> : null}
                        </h3>
                      </div>

                      <div className="text-center flex-shrink-0">
                        <QrCodeImg value={claimUrl} size={62} alt={`QR ${r.name}`} />
                        <p className="text-[8px] font-bold text-[#9a3412] mt-0.5">Wedly प्रोफ़ाइल</p>
                      </div>
                    </div>

                    {/* Bio Grid */}
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] leading-snug">
                      <div>
                        <span className="text-stone-400">पिता:</span>{' '}
                        <strong className="text-stone-800">{r.father_name}</strong>
                      </div>
                      <div>
                        <span className="text-stone-400">माता:</span>{' '}
                        <strong className="text-stone-800">{r.mother_name}</strong>
                      </div>
                      <div>
                        <span className="text-stone-400">जन्मतिथि:</span>{' '}
                        <strong className="text-stone-800">{r.date_of_birth}</strong>
                      </div>
                      <div>
                        <span className="text-stone-400">ऊँचाई:</span>{' '}
                        <strong className="text-stone-800">{r.height || '—'}</strong>
                      </div>
                      {(r.birth_place || r.birth_time) && (
                        <div className="col-span-2">
                          <span className="text-stone-400">जन्म स्थान / समय:</span>{' '}
                          <strong className="text-stone-800">
                            {[r.birth_place, r.birth_time].filter(Boolean).join(' · ')}
                          </strong>
                        </div>
                      )}
                      <div>
                        <span className="text-stone-400">शिक्षा:</span>{' '}
                        <strong className="text-stone-800">{r.education}</strong>
                      </div>
                      <div>
                        <span className="text-stone-400">व्यवसाय:</span>{' '}
                        <strong className="text-stone-800">{r.occupation}</strong>
                      </div>
                      {r.siblings_detail && (
                        <div className="col-span-2">
                          <span className="text-stone-400">भाई-बहन:</span>{' '}
                          <span className="text-stone-700 font-medium">{r.siblings_detail}</span>
                        </div>
                      )}
                      <div className="col-span-2">
                        <span className="text-stone-400">पता:</span>{' '}
                        <span className="text-stone-700 font-medium">{r.address}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-2.5 pt-2 border-t border-orange-100 flex items-center justify-between text-[11px]">
                    {showPhones ? (
                      <span className="font-bold text-[#7c2d12]">📱 {r.mobile}</span>
                    ) : (
                      <span className="text-stone-500 font-semibold">📱 Wedly पर संपर्क हेतु QR स्कैन करें</span>
                    )}
                    <span className="text-[9px] text-stone-400 font-medium">wedly.co.in</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default function PatrikaPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#c2410c]" />
      </div>
    }>
      <PatrikaContent />
    </Suspense>
  )
}
