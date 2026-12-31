import { NextRequest, NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { readRuntimeEnv, verifyUser } from '@/lib/supabase/admin'
import { getPlanAmountInr, isBillingMonths, isPaidPlan, WEDLY_WHATSAPP_NUMBER } from '@/lib/pricing'
import { buildUpiDeepLink, generateUpiOrderRef } from '@/lib/subscriptions'

export const dynamic = 'force-dynamic'

/**
 * Initiates a Razorpay order when RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET are configured;
 * otherwise returns direct UPI / WhatsApp checkout details so upgrades work seamlessly.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const plan = String(body?.plan || '')
    const months = Number(body?.months || 1)

    if (!isPaidPlan(plan) || !isBillingMonths(months)) {
      return NextResponse.json({ error: 'Invalid plan or duration' }, { status: 400 })
    }

    const amountInr = getPlanAmountInr(plan, months)
    const keyId = readRuntimeEnv('RAZORPAY_KEY_ID', 'NEXT_PUBLIC_RAZORPAY_KEY_ID')
    const keySecret = readRuntimeEnv('RAZORPAY_KEY_SECRET')
    const upiId = readRuntimeEnv('NEXT_PUBLIC_WEDLY_UPI_ID', 'WEDLY_UPI_ID')

    if (keyId && keySecret) {
      const amountPaise = amountInr * 100
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64')
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: `wedly_${plan}_${months}m_${Date.now()}`,
          notes: { user_id: user.id, plan, months: String(months) },
        }),
      })

      const orderData = await rzpRes.json().catch(() => ({}))
      if (!rzpRes.ok || !orderData?.id) {
        return NextResponse.json(
          { error: orderData?.error?.description || 'Failed to create payment order' },
          { status: 502 }
        )
      }

      return NextResponse.json({
        mode: 'razorpay',
        keyId,
        orderId: orderData.id,
        amountPaise,
        amountInr,
        currency: 'INR',
        plan,
        months,
        email: user.email || '',
      })
    }

    let qrDataUrl: string | null = null
    const orderRef = generateUpiOrderRef()
    const upiDeepLink = upiId
      ? buildUpiDeepLink({ upiId, amountInr, plan, months, orderRef })
      : null

    if (upiDeepLink) {
      try {
        qrDataUrl = await QRCode.toDataURL(upiDeepLink, {
          width: 260,
          margin: 2,
          color: { dark: '#431407', light: '#ffffff' },
        })
      } catch {
        qrDataUrl = null
      }
    }

    return NextResponse.json({
      mode: 'manual_upi',
      amountInr,
      plan,
      months,
      orderRef,
      upiId,
      upiDeepLink,
      qrDataUrl,
      whatsappNumber: WEDLY_WHATSAPP_NUMBER,
      email: user.email || '',
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
