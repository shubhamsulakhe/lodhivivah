export type PaidPlanId = 'silver' | 'gold'
export type BillingMonths = 1 | 3 | 6

export const BILLING_DISCOUNTS: Record<BillingMonths, { labelEn: string; labelHi: string; tagEn?: string; tagHi?: string }> = {
  1: { labelEn: '1 Month', labelHi: '1 माह' },
  3: { labelEn: '3 Months', labelHi: '3 माह', tagEn: 'Save 16%', tagHi: '16% बचत' },
  6: { labelEn: '6 Months', labelHi: '6 माह', tagEn: 'Save 25%', tagHi: '25% बचत' },
}

export const PLAN_PRICING: Record<PaidPlanId, Record<BillingMonths, number>> = {
  silver: { 1: 199, 3: 499, 6: 899 },
  gold: { 1: 399, 3: 999, 6: 1799 },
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
