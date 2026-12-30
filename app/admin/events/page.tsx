'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { COMMUNITIES } from '@/lib/communities'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import {
  RefreshCw, Users, Search, Check, X,
  FileSpreadsheet, ArrowLeft, Plus, Edit3, Loader2,
  BookOpen, Copy, MessageCircle, ExternalLink
} from 'lucide-react'
import toast from 'react-hot-toast'

const ADMIN_ID = process.env.NEXT_PUBLIC_ADMIN_USER_ID

type Registration = {
  id: string
  candidate_type: string
  name: string
  father_name: string
  mother_name: string
  date_of_birth: string
  birth_place: string
  birth_time: string
  height: string
  education: string
  occupation: string
  siblings_detail: string
  address: string
  mobile: string
  status: string
  created_at: string
  claim_token?: string
  claimed_profile_id?: string | null
}

type EventData = {
  id: string
  slug: string
  title: string
  title_hindi: string
  description?: string
  organizer: string
  community?: string
  event_date: string
  venue?: string
  google_meet?: string
  youtube_live?: string
  status: string
}

type EventFormState = {
  id?: string
  title: string
  title_hindi: string
  description: string
  organizer: string
  community: string
  event_date: string
  venue: string
  google_meet: string
  youtube_live: string
  status: 'active' | 'completed' | 'cancelled'
}

const EMPTY_EVENT_FORM: EventFormState = {
  title: '',
  title_hindi: '',
  description: '',
  organizer: '',
  community: 'lodhi_kshatriya',
  event_date: '',
  venue: 'ऑनलाइन — Google Meet',
  google_meet: '',
  youtube_live: '',
  status: 'active',
}

export default function AdminEventsPage() {
  const router = useRouter()
  const [events, setEvents]               = useState<EventData[]>([])
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null)
  const [registrations, setRegistrations] = useState<Registration[]>([])
  const [filtered, setFiltered]           = useState<Registration[]>([])
  const [loading, setLoading]             = useState(true)
  const [loadingRegs, setLoadingRegs]     = useState(false)
  const [search, setSearch]               = useState('')
  const [typeFilter, setTypeFilter]       = useState('all')
  const [statusFilter, setStatusFilter]   = useState('all')
  const [selected, setSelected]           = useState<Registration | null>(null)
  const [accessToken, setAccessToken]     = useState<string>('')

  const [eventModalOpen, setEventModalOpen] = useState(false)
  const [eventForm, setEventForm]           = useState<EventFormState>(EMPTY_EVENT_FORM)
  const [savingEvent, setSavingEvent]       = useState(false)

  useEffect(() => { checkAdmin() }, [])

  useEffect(() => {
    let result = registrations
    if (typeFilter !== 'all') result = result.filter(r => r.candidate_type === typeFilter)
    if (statusFilter !== 'all') result = result.filter(r => r.status === statusFilter)
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(r =>
        r.name?.toLowerCase().includes(q) ||
        r.mobile?.includes(q) ||
        r.father_name?.toLowerCase().includes(q) ||
        r.address?.toLowerCase().includes(q)
      )
    }
    setFiltered(result)
  }, [registrations, typeFilter, statusFilter, search])

  async function getAuthHeaders(): Promise<Record<string, string>> {
    let token = accessToken
    if (!token) {
      const { data: { session } } = await supabase.auth.getSession()
      token = session?.access_token || ''
      if (token) setAccessToken(token)
    }
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  async function checkAdmin() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.id !== ADMIN_ID) {
      router.push('/dashboard')
      return
    }
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token || ''
    setAccessToken(token)
    await loadEvents(token)
  }

  async function loadEvents(token?: string, preserveEventId?: string) {
    setLoading(true)
    try {
      const headers: Record<string, string> = token
        ? { Authorization: `Bearer ${token}` }
        : await getAuthHeaders()

      const res = await fetch('/api/events?scope=admin', { headers, cache: 'no-store' })
      const data = await res.json()
      const list: EventData[] = data.events || []
      setEvents(list)

      if (list.length > 0) {
        const target = (preserveEventId && list.find(e => e.id === preserveEventId)) || list[0]
        await selectEvent(target, token)
      }
    } catch {
      toast.error('Failed to load events')
    } finally {
      setLoading(false)
    }
  }

  async function selectEvent(event: EventData, token?: string) {
    setSelectedEvent(event)
    setLoadingRegs(true)
    try {
      const headers: Record<string, string> = token
        ? { Authorization: `Bearer ${token}` }
        : await getAuthHeaders()

      const res = await fetch(`/api/events/${event.id}/registrations`, { headers, cache: 'no-store' })
      if (!res.ok) {
        toast.error('Failed to load registrations')
        return
      }
      const data = await res.json()
      setRegistrations(data.registrations || [])
    } catch {
      toast.error('Failed to load registrations')
    } finally {
      setLoadingRegs(false)
    }
  }

  async function updateRegStatus(reg: Registration, newStatus: 'approved' | 'rejected') {
    const headers = await getAuthHeaders()
    const res = await fetch('/api/events/update-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({ registration_id: reg.id, status: newStatus }),
    })

    if (res.ok) {
      toast.success(`${reg.name} ${newStatus === 'approved' ? 'approved ✅' : 'rejected'}`)
      setRegistrations(prev =>
        prev.map(r => r.id === reg.id ? { ...r, status: newStatus } : r)
      )
      setSelected(null)
    } else {
      toast.error('Failed to update status')
    }
  }

  function openCreateEvent() {
    setEventForm({ ...EMPTY_EVENT_FORM })
    setEventModalOpen(true)
  }

  function openEditEvent() {
    if (!selectedEvent) return
    setEventForm({
      id: selectedEvent.id,
      title: selectedEvent.title || '',
      title_hindi: selectedEvent.title_hindi || '',
      description: selectedEvent.description || '',
      organizer: selectedEvent.organizer || '',
      community: selectedEvent.community || 'lodhi_kshatriya',
      event_date: selectedEvent.event_date?.slice(0, 10) || '',
      venue: selectedEvent.venue || '',
      google_meet: selectedEvent.google_meet || '',
      youtube_live: selectedEvent.youtube_live || '',
      status: (selectedEvent.status as 'active' | 'completed' | 'cancelled') || 'active',
    })
    setEventModalOpen(true)
  }

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!eventForm.title_hindi.trim() && !eventForm.title.trim()) {
      toast.error('Please enter event title')
      return
    }
    if (!eventForm.organizer.trim()) {
      toast.error('Please enter organizer name')
      return
    }
    if (!eventForm.event_date) {
      toast.error('Please select event date')
      return
    }

    setSavingEvent(true)
    try {
      const headers = await getAuthHeaders()
      const isEdit = Boolean(eventForm.id)
      const res = await fetch('/api/events', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(eventForm),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Failed to save event')
        return
      }
      toast.success(isEdit ? 'Event updated ✅' : 'New event planned ✅')
      setEventModalOpen(false)
      await loadEvents(undefined, data.event?.id)
    } catch {
      toast.error('Failed to save event')
    } finally {
      setSavingEvent(false)
    }
  }

  function exportCSV() {
    if (filtered.length === 0) { toast.error('No data to export'); return }

    const headers = [
      'Sr.No', 'युवक/युवती', 'नाम', 'पिता का नाम', 'माता का नाम',
      'जन्मतिथि', 'जन्म स्थान', 'जन्म समय', 'ऊँचाई',
      'शिक्षा', 'जॉब/व्यवसाय', 'भाई-बहन विवरण',
      'पता', 'मोबाइल', 'स्थिति', 'पंजीयन तिथि'
    ]

    const rows = filtered.map((r, i) => [
      i + 1,
      r.candidate_type,
      r.name,
      r.father_name,
      r.mother_name,
      r.date_of_birth,
      r.birth_place || '',
      r.birth_time || '',
      r.height || '',
      r.education,
      r.occupation,
      (r.siblings_detail || '').replace(/\r?\n/g, ', '),
      r.address.replace(/\r?\n/g, ', '),
      r.mobile,
      r.status,
      new Date(r.created_at).toLocaleDateString('hi-IN'),
    ])

    // UTF-8 BOM ensures Excel opens Hindi text properly without garbled characters
    const BOM = '\uFEFF'
    const csv = BOM + [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${selectedEvent?.title || 'event'}-registrations-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('CSV downloaded! Open in Excel.')
  }

  function buildClaimUrl(r: Registration): string {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.wedly.co.in'
    return `${origin}/claim/${r.id}${r.claim_token ? `?k=${r.claim_token}` : ''}`
  }

  function copyClaimLink(r: Registration) {
    navigator.clipboard.writeText(buildClaimUrl(r))
    toast.success(`Claim link copied for ${r.name}!`)
  }

  function openWhatsAppClaim(r: Registration) {
    const digits = String(r.mobile || '').replace(/\D/g, '').slice(-10)
    const phone = digits.length === 10 ? `91${digits}` : digits
    const claimUrl = buildClaimUrl(r)
    const organizer = selectedEvent?.organizer || 'Wedly Samaj Sammelan'
    const text = `नमस्ते ${r.name} जी 🙏\n\n*${organizer}* में आपका पंजीयन स्वीकृत हो गया है ✅\n\nअपनी प्रोफाइल को Wedly ऐप पर लाइव करने (फोटो जोड़ने, सुरक्षित चैट व उपयुक्त रिश्ते देखने) के लिए नीचे दिए निजी लिंक पर क्लिक करें:\n${claimUrl}\n\n(आपकी जानकारी पहले से भरी हुई है — बस 1 फोटो जोड़ें!)\n— Team Wedly`
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const stats = {
    total: registrations.length,
    yuvak: registrations.filter(r => r.candidate_type === 'युवक').length,
    yuvati: registrations.filter(r => r.candidate_type === 'युवती').length,
    pending: registrations.filter(r => r.status === 'pending').length,
    approved: registrations.filter(r => r.status === 'approved').length,
  }

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <div className="pt-20 max-w-7xl mx-auto px-4 sm:px-6 pb-16">

        {/* Header */}
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <button onClick={() => router.push('/admin')}
                className="text-stone-400 hover:text-stone-600 transition-colors">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-2xl font-black text-[#431407]"
                style={{ fontFamily: 'Georgia,serif' }}>
                Event Registrations
              </h1>
            </div>
            <p className="text-stone-400 text-sm ml-8">Manage events, dates, registrations & export CSV</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap ml-8 sm:ml-0">
            <Link
              href={selectedEvent ? `/admin/events/patrika?eventId=${selectedEvent.id}` : '/admin/events/patrika'}
              className="flex items-center gap-1.5 text-sm text-[#431407] bg-amber-100 hover:bg-amber-200 border border-amber-300
                         font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm"
            >
              <BookOpen className="w-4 h-4 text-[#c2410c]" /> Patrika PDF / QR
            </Link>
            <button onClick={openCreateEvent}
              className="flex items-center gap-1.5 text-sm text-white bg-[#c2410c] hover:bg-[#9a3412]
                         font-semibold px-4 py-2.5 rounded-xl transition-all shadow-sm">
              <Plus className="w-4 h-4" /> Plan Event
            </button>
            <button onClick={exportCSV}
              className="flex items-center gap-2 text-sm text-white bg-emerald-600 hover:bg-emerald-700
                         font-semibold px-4 py-2.5 rounded-xl transition-all shadow-sm">
              <FileSpreadsheet className="w-4 h-4" /> Export CSV
            </button>
            <button onClick={() => selectedEvent && selectEvent(selectedEvent)}
              className="flex items-center gap-2 text-sm text-stone-500 hover:text-stone-700
                         border border-stone-200 px-4 py-2.5 rounded-xl hover:bg-white transition-all">
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>
        </div>

        {/* Event selector + Edit Date/Details button */}
        {events.length > 0 && (
          <div className="bg-white rounded-2xl border border-orange-100 p-4 mb-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={selectedEvent?.id || ''}
                onChange={e => {
                  const ev = events.find(ev => ev.id === e.target.value)
                  if (ev) selectEvent(ev)
                }}
                className="border border-stone-200 rounded-xl px-4 py-2.5 text-sm bg-stone-50
                           outline-none focus:border-orange-400 text-stone-700 flex-1">
                {events.map(ev => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title_hindi || ev.title} — {new Date(ev.event_date.slice(0, 10) + 'T00:00:00').toLocaleDateString('hi-IN')}
                    {ev.status !== 'active' ? ` (${ev.status})` : ''}
                  </option>
                ))}
              </select>
              <button onClick={openEditEvent}
                className="flex items-center justify-center gap-2 text-sm font-semibold text-[#9a3412]
                           bg-orange-50 hover:bg-orange-100 border border-orange-200 px-4 py-2.5 rounded-xl transition-colors">
                <Edit3 className="w-4 h-4" /> Edit Event / Date
              </button>
            </div>
            {selectedEvent?.slug && (
              <div className="mt-3 pt-3 border-t border-orange-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-500">
                  Public Form URL: <strong className="text-[#7c2d12]">wedly.co.in/events?slug={selectedEvent.slug}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.wedly.co.in'
                      navigator.clipboard.writeText(`${origin}/events?slug=${selectedEvent.slug}`)
                      toast.success('Event registration link copied!')
                    }}
                    className="inline-flex items-center gap-1 bg-orange-50 hover:bg-orange-100 text-[#9a3412] border border-orange-200 px-3 py-1.5 rounded-lg font-semibold"
                  >
                    <Copy className="w-3 h-3" /> Copy Form Link
                  </button>
                  <Link
                    href={`/events?slug=${encodeURIComponent(selectedEvent.slug)}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 bg-white hover:bg-stone-50 text-stone-600 border border-stone-200 px-3 py-1.5 rounded-lg font-semibold"
                  >
                    <ExternalLink className="w-3 h-3" /> Open
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
          {[
            { label: 'कुल पंजीयन', value: stats.total, color: 'text-stone-700', bg: 'bg-white' },
            { label: 'युवक', value: stats.yuvak, color: 'text-blue-700', bg: 'bg-blue-50' },
            { label: 'युवती', value: stats.yuvati, color: 'text-pink-700', bg: 'bg-pink-50' },
            { label: 'Pending', value: stats.pending, color: 'text-yellow-700', bg: 'bg-yellow-50' },
            { label: 'Approved', value: stats.approved, color: 'text-emerald-700', bg: 'bg-emerald-50' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-2xl p-3 border border-white text-center`}>
              <div className={`text-xl font-black ${s.color}`}
                style={{ fontFamily: 'Georgia,serif' }}>{s.value}</div>
              <div className="text-[10px] text-stone-400 font-medium mt-0.5 uppercase tracking-wide">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-orange-100 p-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search name, mobile, address…"
                className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl
                           text-sm outline-none focus:border-orange-400 transition-all" />
            </div>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
              className="border border-stone-200 rounded-xl px-3 py-2.5 text-sm bg-stone-50
                         outline-none focus:border-orange-400 text-stone-700">
              <option value="all">All Types</option>
              <option value="युवक">युवक</option>
              <option value="युवती">युवती</option>
            </select>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="border border-stone-200 rounded-xl px-3 py-2.5 text-sm bg-stone-50
                         outline-none focus:border-orange-400 text-stone-700">
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* List */}
        {loading || loadingRegs ? (
          <div className="text-center py-16">
            <div className="w-8 h-8 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin mx-auto mb-3" />
            <p className="text-stone-400 text-sm">Loading registrations…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-orange-100">
            <Users className="w-10 h-10 text-stone-200 mx-auto mb-3" />
            <p className="text-stone-400">No registrations found</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-orange-100 overflow-hidden">
            <div className="divide-y divide-stone-50">
              {filtered.map((r, idx) => (
                <div key={r.id}
                  className={`px-4 py-3.5 hover:bg-stone-50/50 transition-colors cursor-pointer
                              ${selected?.id === r.id ? 'bg-orange-50/50' : ''}`}
                  onClick={() => setSelected(selected?.id === r.id ? null : r)}>
                  <div className="flex items-center gap-3">
                    {/* Serial & Type badge */}
                    <div className="flex flex-col items-center gap-1 flex-shrink-0 w-10">
                      <span className="text-[10px] text-stone-400 font-medium">{idx + 1}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold
                        ${r.candidate_type === 'युवक'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-pink-100 text-pink-700'}`}>
                        {r.candidate_type === 'युवक' ? '🤵' : '👰'}
                      </span>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-stone-900 text-sm">{r.name}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border
                          ${r.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : r.status === 'rejected' ? 'bg-red-50 text-red-600 border-red-200'
                              : 'bg-yellow-50 text-yellow-700 border-yellow-200'}`}>
                          {r.status}
                        </span>
                        {r.claimed_profile_id && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            🎊 Claimed on Wedly
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>👤 {r.father_name}</span>
                        <span>📱 {r.mobile}</span>
                        <span>🎓 {r.education}</span>
                      </div>
                    </div>

                    {/* Quick actions */}
                    {r.status === 'pending' && (
                      <div className="flex gap-1.5" onClick={e => e.stopPropagation()}>
                        <button onClick={() => updateRegStatus(r, 'approved')}
                          title="Approve"
                          className="w-8 h-8 bg-emerald-500 hover:bg-emerald-600 text-white
                                     rounded-xl flex items-center justify-center transition-colors">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => updateRegStatus(r, 'rejected')}
                          title="Reject"
                          className="w-8 h-8 bg-red-100 hover:bg-red-200 text-red-600
                                     rounded-xl flex items-center justify-center transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {r.status === 'approved' && !r.claimed_profile_id && r.claim_token && (
                      <div className="flex gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => copyClaimLink(r)}
                          title="Copy Wedly Claim Link"
                          className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-[#9a3412] border border-orange-200 rounded-xl text-[11px] font-bold flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> <span className="hidden sm:inline">Claim Link</span>
                        </button>
                        <button
                          onClick={() => openWhatsAppClaim(r)}
                          title="Send Claim Invite on WhatsApp"
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" /> <span className="hidden sm:inline">Invite</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Expanded details */}
                  {selected?.id === r.id && (
                    <div className="mt-3 pt-3 border-t border-stone-100 space-y-3"
                      onClick={e => e.stopPropagation()}>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {[
                          { label: 'पिता', value: r.father_name },
                          { label: 'माता', value: r.mother_name },
                          { label: 'जन्मतिथि', value: r.date_of_birth },
                          { label: 'जन्म स्थान', value: r.birth_place || '—' },
                          { label: 'जन्म समय', value: r.birth_time || '—' },
                          { label: 'ऊँचाई', value: r.height || '—' },
                          { label: 'शिक्षा', value: r.education },
                          { label: 'व्यवसाय', value: r.occupation },
                          { label: 'भाई-बहन', value: r.siblings_detail || '—' },
                          { label: 'पता', value: r.address },
                          { label: 'मोबाइल', value: r.mobile },
                          { label: 'पंजीयन तिथि', value: new Date(r.created_at).toLocaleDateString('hi-IN') },
                        ].map(d => (
                          <div key={d.label}>
                            <div className="text-[10px] text-stone-400 font-medium">{d.label}</div>
                            <div className="text-xs text-stone-700 font-medium">{d.value}</div>
                          </div>
                        ))}
                      </div>
                      {r.status !== 'rejected' && r.claim_token && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-orange-50">
                          <button
                            type="button"
                            onClick={() => copyClaimLink(r)}
                            className="inline-flex items-center gap-1.5 bg-orange-50 hover:bg-orange-100 text-[#9a3412] border border-orange-200 text-xs font-bold px-3 py-1.5 rounded-xl"
                          >
                            <Copy className="w-3.5 h-3.5" /> Copy Claim Link
                          </button>
                          <button
                            type="button"
                            onClick={() => openWhatsAppClaim(r)}
                            className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> Send WhatsApp Claim Invite
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Create / Edit Event Modal */}
        {eventModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
            onClick={() => setEventModalOpen(false)}>
            <div className="bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl my-8"
              onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-black text-[#431407]" style={{ fontFamily: 'Georgia,serif' }}>
                  {eventForm.id ? 'Edit Event / Change Date' : 'Plan New Community Event'}
                </h2>
                <button onClick={() => setEventModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-500">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={saveEvent} className="space-y-3.5">
                <div>
                  <label className="label text-xs">Event Title (Hindi) *</label>
                  <input type="text" value={eventForm.title_hindi}
                    onChange={e => setEventForm(p => ({ ...p, title_hindi: e.target.value }))}
                    placeholder="ऑनलाइन युवक-युवती परिचय सम्मेलन"
                    className="input text-sm" />
                </div>

                <div>
                  <label className="label text-xs">Event Title (English)</label>
                  <input type="text" value={eventForm.title}
                    onChange={e => setEventForm(p => ({ ...p, title: e.target.value }))}
                    placeholder="Online Yuvak-Yuvati Parichay Sammelan"
                    className="input text-sm" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label text-xs">Event Date *</label>
                    <input type="date" value={eventForm.event_date}
                      onChange={e => setEventForm(p => ({ ...p, event_date: e.target.value }))}
                      className="input text-sm" />
                  </div>
                  <div>
                    <label className="label text-xs">Community</label>
                    <select value={eventForm.community}
                      onChange={e => setEventForm(p => ({ ...p, community: e.target.value }))}
                      className="input text-sm">
                      {COMMUNITIES.map(c => (
                        <option key={c.value} value={c.value}>{c.label} ({c.hindi})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label text-xs">Organizer *</label>
                    <input type="text" value={eventForm.organizer}
                      onChange={e => setEventForm(p => ({ ...p, organizer: e.target.value }))}
                      placeholder="जय लोधेश्वर सामाजिक संस्थान"
                      className="input text-sm" />
                  </div>
                  <div>
                    <label className="label text-xs">Status</label>
                    <select value={eventForm.status}
                      onChange={e => setEventForm(p => ({ ...p, status: e.target.value as 'active' | 'completed' | 'cancelled' }))}
                      className="input text-sm">
                      <option value="active">Active (Visible on /events)</option>
                      <option value="completed">Completed (Hidden on /events)</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="label text-xs">Venue / Mode</label>
                  <input type="text" value={eventForm.venue}
                    onChange={e => setEventForm(p => ({ ...p, venue: e.target.value }))}
                    placeholder="ऑनलाइन — Google Meet"
                    className="input text-sm" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label text-xs">Google Meet Link</label>
                    <input type="url" value={eventForm.google_meet}
                      onChange={e => setEventForm(p => ({ ...p, google_meet: e.target.value }))}
                      placeholder="https://meet.google.com/..."
                      className="input text-sm" />
                  </div>
                  <div>
                    <label className="label text-xs">YouTube Live Link</label>
                    <input type="url" value={eventForm.youtube_live}
                      onChange={e => setEventForm(p => ({ ...p, youtube_live: e.target.value }))}
                      placeholder="https://www.youtube.com/..."
                      className="input text-sm" />
                  </div>
                </div>

                <div>
                  <label className="label text-xs">Description</label>
                  <textarea rows={2} value={eventForm.description}
                    onChange={e => setEventForm(p => ({ ...p, description: e.target.value }))}
                    placeholder="Event invitation details..."
                    className="input text-sm resize-none" />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEventModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100">
                    Cancel
                  </button>
                  <button type="submit" disabled={savingEvent}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold
                               bg-[#c2410c] hover:bg-[#9a3412] text-white disabled:opacity-60">
                    {savingEvent && <Loader2 className="w-4 h-4 animate-spin" />}
                    {eventForm.id ? 'Save Changes' : 'Create Event'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
