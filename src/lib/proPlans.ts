// Reference prices for the comparison screen only. Never use these amounts
// for checkout. A future store integration must supply its localized offers.
export const proPlans = {
  monthly: { birr: 299, usdCents: 399 },
  yearly: { birr: 2499, usdCents: 2999 },
} as const;
export type ProPlan = keyof typeof proPlans;
export type ProAccess =
  | { readonly tier: 'free' }
  | { readonly tier: 'pro'; readonly plan: ProPlan; readonly accessUntil: number };

// No billing provider is attached to this build. Selection lives in the view
// and cannot grant access, change rewards, issue a receipt or start a trial.
export const proPreview = Object.freeze({
  billing: 'unavailable',
  access: Object.freeze({ tier: 'free' } satisfies ProAccess),
} as const);

export function formatPlanPrice(price: { birr: number; usdCents: number }) {
  return `ETB ${price.birr.toLocaleString('en-US')}  ·  US$${(price.usdCents / 100).toFixed(2)}`;
}

export function annualComparison(plan: ProPlan) {
  const { monthly, yearly } = proPlans;
  const twelveMonths = { birr: monthly.birr * 12, usdCents: monthly.usdCents * 12 };
  if (plan === 'monthly') return formatPlanPrice(twelveMonths);
  return formatPlanPrice({
    birr: twelveMonths.birr - yearly.birr,
    usdCents: twelveMonths.usdCents - yearly.usdCents,
  });
}
