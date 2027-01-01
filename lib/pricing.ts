export type PaidPlanId = 'silver' | 'gold'
export type BillingMonths = 1 | 3 | 6

export const REGULAR_PLAN_PRICING: Record<PaidPlanId, Record<BillingMonths, number>> = {
  silver: { 1: 199, 3: 499, 6: 899 },
  gold: { 1: 399, 3: 999, 6: 1799 },
}

export const NEW_YEAR_PROMO_PRICING: Record<PaidPlanId, Record<BillingMonths, number>> = {
  silver: { 1: 59, 3: 119, 6: 179 }, // 70%, 76%, 80% OFF regular ₹199 / ₹499 / ₹899
  gold: { 1: 99, 3: 219, 6: 359 },   // 75%, 78%, 80% OFF regular ₹399 / ₹999 / ₹1799
}

export const ACTIVE_PROMO = {
  active: true,
  nameEn: 'New Year Special · Up to 80% OFF',
  nameHi: 'नववर्ष विशेष ऑफर · 80% तक छूट',
  shortTagEn: 'Up to 80% OFF',
  shortTagHi: '80% तक छूट',
  subEn: 'Limited-time launch pricing — zero auto-debit',
  subHi: 'सीमित समय के लिए विशेष शुल्क — कोई ऑटो-पे नहीं',
} as const

export const PLAN_PRICING: Record<PaidPlanId, Record<BillingMonths, number>> = ACTIVE_PROMO.active
  ? NEW_YEAR_PROMO_PRICING
  : REGULAR_PLAN_PRICING

export const BILLING_DISCOUNTS: Record<BillingMonths, { labelEn: string; labelHi: string; tagEn?: string; tagHi?: string }> =
  ACTIVE_PROMO.active
    ? {
        1: { labelEn: '1 Month', labelHi: '1 माह', tagEn: '75% OFF', tagHi: '75% छूट' },
        3: { labelEn: '3 Months', labelHi: '3 माह', tagEn: '78% OFF', tagHi: '78% छूट' },
        6: { labelEn: '6 Months', labelHi: '6 माह', tagEn: '80% OFF', tagHi: '80% छूट' },
      }
    : {
        1: { labelEn: '1 Month', labelHi: '1 माह' },
        3: { labelEn: '3 Months', labelHi: '3 माह', tagEn: 'Save 16%', tagHi: '16% बचत' },
        6: { labelEn: '6 Months', labelHi: '6 माह', tagEn: 'Save 25%', tagHi: '25% बचत' },
      }

export const WEDLY_WHATSAPP_NUMBER = '918770607574'

export function isPaidPlan(val: string): val is PaidPlanId {
  return val === 'silver' || val === 'gold'
}

export function isBillingMonths(val: number): val is BillingMonths {
  return val === 1 || val === 3 || val === 6
}

export function getPlanAmountInr(plan: PaidPlanId, months: BillingMonths): number {
  return PLAN_PRICING[plan][months]
}

export function getRegularPlanAmountInr(plan: PaidPlanId, months: BillingMonths): number {
  return REGULAR_PLAN_PRICING[plan][months]
}

export function getPlanDiscountPct(plan: PaidPlanId, months: BillingMonths): number {
  const reg = REGULAR_PLAN_PRICING[plan][months]
  const cur = PLAN_PRICING[plan][months]
  if (!reg || cur >= reg) return 0
  return Math.round(((reg - cur) / reg) * 100)
}
