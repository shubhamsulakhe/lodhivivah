'use client'
import { useMemo, useState } from 'react'
import {
  Activity,
  Check,
  CheckSquare,
  Clock,
  Crown,
  Download,
  Gift,
  IndianRupee,
  Loader2,
  MessageCircle,
  Search,
  ShieldCheck,
  Square,
  Users,
  X,
  Zap,
} from 'lucide-react'

interface AdminSubscriptionsTabProps {
  subData: any
  subLoading: boolean
  subActingId: string | null
  runningCron: boolean
  onDecision: (requestId: string, decision: 'approve' | 'reject' | 'revoke', reason?: string) => void
  onRunLifecycle: () => void
  onManageProfile: (profile: any) => void
  onBulkAction: (payload: {
    action: 'bulk_grant_trial' | 'bulk_grant_plan' | 'bulk_revoke'
    profileIds: string[]
    plan?: 'silver' | 'gold'
    months?: number
    reason?: string
    notify?: boolean
  }) => Promise<void>
  onRevokeSingle: (profileId: string, reason?: string) => Promise<void>
  getWALink: (phone: string, msg: string) => string
  renewalWaMsg: (name: string) => string
}

type FilterKey = 'all' | 'paid' | 'trial' | 'provisional' | 'expiring' | 'expired' | 'free'

const FILTER_TABS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'paid', label: 'Paid' },
  { key: 'trial', label: 'Trial' },
  { key: 'provisional', label: '24h Provisional' },
  { key: 'expiring', label: 'Expiring ≤3d' },
  { key: 'expired', label: 'Expired' },
  { key: 'free', label: 'Free' },
]

function formatLastActive(iso: string | null) {
  if (!iso) return 'Never'
  const diffHours = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60))
  if (diffHours < 1) return 'Just now'
  if (diffHours < 24) return `${diffHours}h ago`
  const days = Math.floor(diffHours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-IN')
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ')
  return `"${s.replace(/"/g, '""')}"`
}

export default function AdminSubscriptionsTab({
  subData,
  subLoading,
  subActingId,
  runningCron,
  onDecision,
  onRunLifecycle,
  onManageProfile,
  onBulkAction,
  onRevokeSingle,
  getWALink,
  renewalWaMsg,
}: AdminSubscriptionsTabProps) {
  const [filter, setFilter] = useState<FilterKey>('all')
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkMonths, setBulkMonths] = useState(1)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [revokeReason, setRevokeReason] = useState('')
  const [showRevokeConfirm, setShowRevokeConfirm] = useState(false)

  const subscribers: any[] = subData?.subscribers || []
  const analytics = subData?.analytics || {}

  const filterCounts = useMemo(() => {
    return {
      all: subscribers.length,
      paid: subscribers.filter(s => s.statusTag === 'paid').length,
      trial: subscribers.filter(s => s.statusTag === 'trial').length,
      provisional: subscribers.filter(s => s.statusTag === 'provisional').length,
      expiring: subscribers.filter(s => s.is_premium && s.daysLeft !== null && s.daysLeft <= 3).length,
      expired: subscribers.filter(s => s.statusTag === 'expired').length,
      free: subscribers.filter(s => s.statusTag === 'free').length,
    }
  }, [subscribers])

  const filteredSubscribers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return subscribers.filter(s => {
      if (filter === 'expiring') {
        if (!s.is_premium || s.daysLeft === null || s.daysLeft > 3) return false
      } else if (filter !== 'all' && s.statusTag !== filter) {
        return false
      }
      if (!q) return true
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.phone || '').includes(q) ||
        String(s.city || '').toLowerCase().includes(q) ||
        String(s.community || '').toLowerCase().includes(q)
      )
    })
  }, [subscribers, filter, search])

  const allVisibleSelected =
    filteredSubscribers.length > 0 && filteredSubscribers.every(s => selectedIds.includes(s.id))

  function toggleSelect(id: string) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      const vis = new Set(filteredSubscribers.map(s => s.id))
      setSelectedIds(prev => prev.filter(id => !vis.has(id)))
    } else {
      const merged = new Set([...selectedIds, ...filteredSubscribers.map(s => s.id)])
      setSelectedIds(Array.from(merged).slice(0, 100))
    }
  }

  async function executeBulk(
    action: 'bulk_grant_trial' | 'bulk_grant_plan' | 'bulk_revoke',
    plan?: 'silver' | 'gold'
  ) {
    if (selectedIds.length === 0) return
    setBulkBusy(true)
    try {
      await onBulkAction({
        action,
        profileIds: selectedIds,
        plan,
        months: bulkMonths,
        reason: action === 'bulk_revoke' ? revokeReason.trim() : undefined,
        notify: true,
      })
      setSelectedIds([])
      setRevokeReason('')
      setShowRevokeConfirm(false)
    } finally {
      setBulkBusy(false)
    }
  }

  function exportCsv() {
    const rowsToExport = filteredSubscribers.length > 0 ? filteredSubscribers : subscribers
    const headers = [
      'Name',
      'Phone',
      'City',
      'Community',
      'Profile Status',
      'Effective Plan',
      'Subscription State',
      'Expiry Date',
      'Days Left',
      'Profile %',
      'Trial Used',
      'Provisional Used',
      'Last Active',
      'Joined Date',
    ]
    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...rowsToExport.map(r =>
        [
          r.name,
          r.phone ? `+91 ${r.phone}` : '',
          r.city,
          r.community,
          r.status,
          r.effectivePlan?.toUpperCase() || 'FREE',
          r.statusTag,
          r.premium_until ? new Date(r.premium_until).toLocaleDateString('en-IN') : '',
          r.daysLeft ?? '',
          `${r.completeness || 0}%`,
          r.trial_used_at ? 'Yes' : 'No',
          r.provisional_used_at ? 'Yes' : 'No',
          r.last_active_at ? new Date(r.last_active_at).toLocaleString('en-IN') : 'Never',
          r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ]
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wedly-subscribers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function statusBadge(s: any) {
    if (s.statusTag === 'provisional') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
          ⏳ 24h {s.effectivePlan.toUpperCase()} ({s.hoursLeft ?? 24}h)
        </span>
      )
    }
    if (s.statusTag === 'trial') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-orange-50 text-[#9a3412] border border-orange-200 px-2 py-0.5 rounded-full">
          🎁 SILVER TRIAL ({s.daysLeft ?? 0}d)
        </span>
      )
    }
    if (s.statusTag === 'paid') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
          {s.effectivePlan === 'gold' ? '👑 GOLD' : '💎 SILVER'} · {s.daysLeft !== null ? `${s.daysLeft}d left` : 'Active'}
        </span>
      )
    }
    if (s.statusTag === 'expired') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
          📉 Expired
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full">
        Free
      </span>
    )
  }

  return (
    <div className="space-y-5">
      {analytics && analytics.hasRequestsTable === false && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-xs text-amber-900 font-semibold">
          ⚠️ Run <code className="font-mono bg-white px-1.5 py-0.5 rounded">supabase/migrations/20261231_subscriptions_automation.sql</code> in Supabase SQL Editor to enable payment verification &amp; provisional tracking.
        </div>
      )}

      {/* 6 Crisp Business KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Active Today', value: analytics.activeToday ?? '—', sub: 'Last 24h logins', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200', icon: Activity },
          { label: 'Active 7d', value: analytics.active7d ?? '—', sub: 'Weekly retention', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200', icon: Users },
          { label: 'Paid Plans', value: analytics.activePaid ?? '—', sub: 'Verified Silver/Gold', color: 'text-[#c2410c]', bg: 'bg-orange-50 border-orange-200', icon: Crown },
          {
            label: 'Trials / 24h Pass',
            value: `${analytics.activeTrials ?? 0} / ${analytics.activeProvisional ?? 0}`,
            sub: `${analytics.milestoneReadyCount ?? 0} near 80%`,
            color: 'text-amber-700',
            bg: 'bg-amber-50 border-amber-200',
            icon: Gift,
          },
          { label: 'Expired Plans', value: analytics.expiredCount ?? '—', sub: `${analytics.conversionRatePct ?? 0}% converted`, color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200', icon: Clock },
          { label: 'Verified UPI', value: analytics.totalRevenueInr !== undefined ? `₹${analytics.totalRevenueInr}` : '—', sub: `${analytics.pendingCount ?? 0} to verify`, color: 'text-emerald-800', bg: 'bg-white border-emerald-300', icon: IndianRupee },
        ].map(card => (
          <div key={card.label} className={`${card.bg} border rounded-2xl p-3.5`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">{card.label}</span>
              <card.icon className={`w-4 h-4 ${card.color}`} />
            </div>
            <div className={`text-xl font-black ${card.color}`} style={{ fontFamily: 'Georgia,serif' }}>
              {card.value}
            </div>
            <p className="text-[11px] text-stone-500 mt-0.5">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Automation + CSV Action Bar */}
      <div className="bg-gradient-to-r from-[#fff3e6] via-[#fffaf6] to-[#fef3c7] border border-orange-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-stone-600">
          <span className="font-black text-[#431407] text-sm inline-flex items-center gap-1.5 mr-2" style={{ fontFamily: 'Georgia,serif' }}>
            <Zap className="w-4 h-4 text-[#c2410c]" /> Smart Automation
          </span>
          Daily 9:30 AM IST: expires overdue plans, unlocks 7d trial at ≥80% + photo, sends waiting-interest alerts (max 1/7d).
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-orange-50 text-[#431407] border border-orange-200 text-xs font-bold px-3.5 py-2.5 rounded-xl"
          >
            <Download className="w-3.5 h-3.5 text-[#c2410c]" /> Export Excel CSV ({filteredSubscribers.length})
          </button>
          <button
            type="button"
            onClick={onRunLifecycle}
            disabled={runningCron}
            className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] disabled:opacity-60 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm"
          >
            {runningCron ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            {runningCron ? 'Syncing…' : 'Run Expiry & Nudges'}
          </button>
        </div>
      </div>

      {/* UPI / Provisional Verification Queue (only expands when items exist) */}
      <div className="bg-white rounded-2xl border border-orange-100 overflow-hidden">
        <div className="px-4 py-3 border-b border-orange-100 flex items-center justify-between">
          <span className="font-bold text-[#431407] text-sm flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            UPI &amp; 24h Provisional Verification Queue ({subData?.pendingRequests?.length || 0})
          </span>
          {subLoading && <Loader2 className="w-4 h-4 animate-spin text-orange-500" />}
        </div>

        {!subData?.pendingRequests?.length ? (
          <div className="px-4 py-3 text-xs text-stone-400">
            All clear — no pending or provisional UPI confirmations right now.
          </div>
        ) : (
          <div className="divide-y divide-orange-50">
            {subData.pendingRequests.map((reqRow: any) => {
              const isProv = reqRow.status === 'provisional'
              return (
                <div key={reqRow.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#fffaf6]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center font-bold text-[#c2410c] overflow-hidden flex-shrink-0">
                      {reqRow.profile_photo ? (
                        <img src={reqRow.profile_photo} alt="" className="w-full h-full object-cover" />
                      ) : (
                        reqRow.profile_name?.charAt(0) || '?'
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-[#431407]">{reqRow.profile_name}</span>
                        <span className="text-[10px] font-bold bg-orange-100 text-[#9a3412] px-2 py-0.5 rounded-full uppercase">
                          {reqRow.plan} · {reqRow.months}mo · ₹{reqRow.amount_inr}
                        </span>
                        {isProv && (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                            ⏳ 24h Pass Active
                          </span>
                        )}
                        {reqRow.order_ref && (
                          <span className="text-[10px] font-mono font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-lg">
                            Ref: {reqRow.order_ref}
                          </span>
                        )}
                        {reqRow.utr && (
                          <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-lg">
                            UTR: {reqRow.utr}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {reqRow.profile_phone ? `+91 ${reqRow.profile_phone}` : ''} · {reqRow.profile_city} · {new Date(reqRow.created_at).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {reqRow.profile_phone && (
                      <a
                        href={getWALink(reqRow.profile_phone, `Namaste ${reqRow.profile_name} ji! Please share UPI payment screenshot for Wedly ${reqRow.plan?.toUpperCase()} (${reqRow.order_ref || `₹${reqRow.amount_inr}`}). - Team Wedly`)}
                        target="_blank"
                        className="inline-flex items-center gap-1 bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 text-xs font-bold px-2.5 py-2 rounded-xl"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WA
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={subActingId === reqRow.id}
                      onClick={() => onDecision(reqRow.id, 'approve')}
                      className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl disabled:opacity-60"
                    >
                      {subActingId === reqRow.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      Confirm Paid
                    </button>
                    <button
                      type="button"
                      disabled={subActingId === reqRow.id}
                      onClick={() => onDecision(reqRow.id, isProv ? 'revoke' : 'reject', isProv ? 'UPI payment not received' : 'UPI verification failed')}
                      className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold px-3 py-2 rounded-xl disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" /> {isProv ? 'Revoke' : 'Reject'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Unified Subscriber Directory + Bulk License Controls */}
      <div className="bg-white rounded-2xl border border-orange-100 overflow-hidden">
        <div className="p-4 border-b border-orange-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {FILTER_TABS.map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setFilter(tab.key)
                  setSelectedIds([])
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  filter === tab.key
                    ? 'bg-[#c2410c] text-white'
                    : 'bg-[#fffaf6] text-stone-600 border border-orange-100 hover:bg-orange-50'
                }`}
              >
                {tab.label} ({filterCounts[tab.key]})
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, mobile, city..."
              className="w-full pl-9 pr-3 py-2 bg-[#fffaf6] border border-orange-200 rounded-xl text-xs outline-none focus:border-[#c2410c]"
            />
          </div>
        </div>

        {/* Bulk Action Toolbar when subscribers are selected */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-3 bg-[#fff3e6] border-b border-orange-200 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#431407]">
                <span className="bg-[#c2410c] text-white px-2.5 py-0.5 rounded-full">
                  {selectedIds.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => { setSelectedIds([]); setShowRevokeConfirm(false) }}
                  className="text-stone-500 hover:text-stone-800 underline"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  aria-label="Bulk license duration"
                  value={bulkMonths}
                  onChange={e => setBulkMonths(Number(e.target.value))}
                  className="bg-white border border-orange-200 rounded-lg px-2 py-1.5 text-xs font-bold text-stone-700 outline-none"
                >
                  {[1, 3, 6, 12].map(m => (
                    <option key={m} value={m}>{m} mo</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => executeBulk('bulk_grant_trial')}
                  className="bg-white hover:bg-orange-50 text-[#9a3412] border border-orange-200 text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  🎁 Give 7d Trial
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => executeBulk('bulk_grant_plan', 'silver')}
                  className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  💎 Grant Silver
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => executeBulk('bulk_grant_plan', 'gold')}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  👑 Grant Gold
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setShowRevokeConfirm(v => !v)}
                  className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  🚫 Revoke to Free
                </button>
              </div>
            </div>

            {showRevokeConfirm && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  value={revokeReason}
                  onChange={e => setRevokeReason(e.target.value)}
                  placeholder="Optional reason (e.g. Payment mismatch) — sent to user notification"
                  className="flex-1 bg-white border border-red-200 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-red-400"
                />
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => executeBulk('bulk_revoke')}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-1.5 rounded-lg flex items-center justify-center gap-1"
                >
                  {bulkBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Revoke ({selectedIds.length})
                </button>
              </div>
            )}
          </div>
        )}

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#fffaf6] border-b border-orange-100 text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                <th className="py-3 pl-4 pr-2 w-9">
                  <button
                    type="button"
                    aria-label="Select all visible"
                    onClick={toggleSelectAllVisible}
                    className="text-stone-500 hover:text-[#c2410c]"
                  >
                    {allVisibleSelected ? <CheckSquare className="w-4 h-4 text-[#c2410c]" /> : <Square className="w-4 h-4" />}
                  </button>
                </th>
                <th className="py-3 px-3">Member</th>
                <th className="py-3 px-3">Subscription</th>
                <th className="py-3 px-3">Expiry</th>
                <th className="py-3 px-3">Profile / Active</th>
                <th className="py-3 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-50 text-xs">
              {filteredSubscribers.slice(0, 120).map(s => {
                const checked = selectedIds.includes(s.id)
                return (
                  <tr key={s.id} className={`hover:bg-[#fffaf6] ${checked ? 'bg-orange-50/50' : ''}`}>
                    <td className="py-3 pl-4 pr-2">
                      <button type="button" onClick={() => toggleSelect(s.id)} className="text-stone-400 hover:text-[#c2410c]">
                        {checked ? <CheckSquare className="w-4 h-4 text-[#c2410c]" /> : <Square className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center font-bold text-[#c2410c] overflow-hidden flex-shrink-0">
                          {s.photo_url ? (
                            <img src={s.photo_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            s.name?.charAt(0) || '?'
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#431407] truncate max-w-[180px]">{s.name}</p>
                          <p className="text-[11px] text-stone-500 truncate max-w-[200px]">
                            {s.phone ? `+91 ${s.phone}` : 'No phone'} · {s.city || '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">{statusBadge(s)}</td>
                    <td className="py-3 px-3 text-stone-600">
                      {s.premium_until ? new Date(s.premium_until).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-stone-700">{s.completeness || 0}%</span>
                      <span className="text-stone-400 ml-1.5">· {formatLastActive(s.last_active_at)}</span>
                    </td>
                    <td className="py-3 pl-3 pr-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onManageProfile(s)}
                          className="bg-orange-50 hover:bg-orange-100 text-[#c2410c] border border-orange-200 font-bold px-2.5 py-1 rounded-lg"
                        >
                          Manage
                        </button>
                        {s.is_premium && (
                          <button
                            type="button"
                            onClick={() => onRevokeSingle(s.id, 'Revoked by Admin')}
                            className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold px-2.5 py-1 rounded-lg"
                          >
                            Revoke
                          </button>
                        )}
                        {s.phone && (
                          <a
                            href={getWALink(s.phone, renewalWaMsg(s.name || 'Friend'))}
                            target="_blank"
                            className="bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 font-bold px-2 py-1 rounded-lg"
                          >
                            WA
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (Zero horizontal overflow on 390px) */}
        <div className="md:hidden divide-y divide-orange-50">
          <div className="px-4 py-2 bg-[#fffaf6] flex items-center justify-between text-xs text-stone-500">
            <button type="button" onClick={toggleSelectAllVisible} className="inline-flex items-center gap-1.5 font-bold text-[#c2410c]">
              {allVisibleSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              {allVisibleSelected ? 'Unselect visible' : 'Select visible'}
            </button>
            <span>Showing {Math.min(filteredSubscribers.length, 120)} of {filteredSubscribers.length}</span>
          </div>
          {filteredSubscribers.slice(0, 120).map(s => {
            const checked = selectedIds.includes(s.id)
            return (
              <div key={s.id} className={`p-3.5 space-y-2 ${checked ? 'bg-orange-50/40' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button type="button" onClick={() => toggleSelect(s.id)} className="text-stone-400">
                      {checked ? <CheckSquare className="w-4 h-4 text-[#c2410c]" /> : <Square className="w-4 h-4" />}
                    </button>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#431407] truncate">{s.name}</p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {s.phone ? `+91 ${s.phone}` : 'No phone'} · {s.city || '—'} · {s.completeness || 0}%
                      </p>
                    </div>
                  </div>
                  {statusBadge(s)}
                </div>
                <div className="flex items-center justify-between gap-2 pl-6">
                  <span className="text-[11px] text-stone-500">
                    {s.premium_until ? `Ends ${new Date(s.premium_until).toLocaleDateString('en-IN')}` : `Active ${formatLastActive(s.last_active_at)}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onManageProfile(s)}
                      className="text-xs bg-orange-50 text-[#c2410c] border border-orange-200 font-bold px-2.5 py-1 rounded-lg"
                    >
                      Manage
                    </button>
                    {s.is_premium && (
                      <button
                        type="button"
                        onClick={() => onRevokeSingle(s.id, 'Revoked by Admin')}
                        className="text-xs bg-red-50 text-red-700 border border-red-200 font-bold px-2.5 py-1 rounded-lg"
                      >
                        Revoke
                      </button>
                    )}
                    {s.phone && (
                      <a
                        href={getWALink(s.phone, renewalWaMsg(s.name || 'Friend'))}
                        target="_blank"
                        className="text-xs bg-green-50 text-green-700 border border-green-200 font-bold px-2 py-1 rounded-lg"
                      >
                        WA
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {filteredSubscribers.length === 0 && (
          <div className="p-8 text-center text-xs text-stone-400">
            No matching subscribers found.
          </div>
        )}
      </div>
    </div>
  )
}
