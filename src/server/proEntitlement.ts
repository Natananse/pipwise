import type { ProAccess, ProPlan } from '../lib/proPlans';

// Internal output of a future store verification adapter. Never accept a
// record, an account ID or a clock from an app request as proof of purchase.
type VerifiedSubscription = {
  accountId: string;
  plan: ProPlan;
  state: 'pending' | 'active' | 'cancelled' | 'grace' | 'paused' | 'expired' | 'revoked' | 'refunded';
  startsAt: number;
  accessUntil: number;
};

/** Apply a provider-confirmed access window (epoch milliseconds).
 * A cancellation stops renewal. Revocation and refunds end access immediately.
 * No verified source is configured, so the default result is always free.
 */
export function resolveProAccess(accountId: string | undefined, record: VerifiedSubscription | null = null, now = Date.now()): ProAccess {
  if (!accountId?.trim() || !record || record.accountId !== accountId
    || (record.plan !== 'monthly' && record.plan !== 'yearly')
    || (record.state !== 'active' && record.state !== 'grace' && record.state !== 'cancelled')
    || !Number.isSafeInteger(now) || !Number.isSafeInteger(record.startsAt) || !Number.isSafeInteger(record.accessUntil)
    || record.startsAt < 0 || now < record.startsAt || now >= record.accessUntil) return { tier: 'free' };
  return { tier: 'pro', plan: record.plan, accessUntil: record.accessUntil };
}
