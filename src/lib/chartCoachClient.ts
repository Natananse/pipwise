import { Platform } from 'react-native';
import { parseTradeCopy, validTradeFacts, type TradeFacts } from './tradeCoach';
import type { ReviewInput } from './chartReview';
import type { ChartUpload } from './chartUploads';
import { getAuthSession, getBackendCredentials, subscribeAuth } from './neonAuth';
import { withStartupTimeout } from './startupTasks';

function endpoint() {
  if (Platform.OS === 'web') return '/api/chart-coach';
  try {
    const url = new URL(process.env.EXPO_PUBLIC_APP_API_URL || process.env.EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL || '');
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error();
    return `${url.origin}/api/chart-coach`;
  } catch { throw new Error('The chart coach service is not connected yet.'); }
}
export function hasCoachEndpoint() {
  try { endpoint(); return true; } catch { return false; }
}
export type CoachStatus = { available: boolean; supportsTradeReview?: boolean; provider: 'openai' | null; requiresSubscription: boolean; monthlyLimit: number; message: string };
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export async function getCoachStatus(signal: AbortSignal): Promise<CoachStatus> {
  const response = await fetch(endpoint(), { signal, redirect: 'error' });
  const body: unknown = await response.json();
  if (!response.ok || !record(body) || typeof body.available !== 'boolean' || !['openai', 'gemini', null].includes(body.provider as 'openai' | 'gemini' | null)
    || typeof body.requiresSubscription !== 'boolean' || body.available && (body.provider === null || body.requiresSubscription !== (body.provider === 'gemini')) || !Number.isInteger(body.monthlyLimit)
    || (body.monthlyLimit as number) < 1 || (body.monthlyLimit as number) > 50 || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 500)
    throw new Error('The chart coach connection could not be checked.');
  // Older deployments may advertise a paid provider. Never surface its
  // offer text or pass its identifier to either review form.
  if (body.requiresSubscription || body.provider !== 'openai') {
    return { available: false, provider: null, requiresSubscription: body.requiresSubscription, monthlyLimit: body.monthlyLimit as number, message: 'Connected review is unavailable.' };
  }
  return { available: body.available, ...(body.supportsTradeReview === true ? { supportsTradeReview: true } : {}), provider: body.provider, requiresSubscription: false, monthlyLimit: body.monthlyLimit as number, message: body.message };
}
export async function reviewChartPhoto(input: ReviewInput, upload: ChartUpload, signal: AbortSignal, accountId: string, provider: 'openai'): Promise<{ review: string; source: string; generatedAt: number }> {
  if (provider !== 'openai') throw new Error('Photo review is unavailable.');
  return requestReview({ input, image: { mimeType: upload.mimeType, base64: upload.base64 }, consent: true, provider }, signal, accountId);
}

/** The preview and the POST request use the same allowlisted structure. */
export function tradeReviewPayload(input: TradeFacts, status: CoachStatus) {
  if (!status.available || !status.supportsTradeReview || status.provider !== 'openai' || status.requiresSubscription !== false || !validTradeFacts(input))
    throw new Error('Trade review is unavailable.');
  return { kind: 'trade', provider: status.provider, consent: true, input: { result: input.result, side: input.side } } as const;
}

export async function reviewTrade(input: TradeFacts, status: CoachStatus, consent: boolean, signal: AbortSignal, accountId: string) {
  if (consent !== true) throw new Error('Trade review needs your consent.');
  const payload = tradeReviewPayload(input, status);
  const result = await requestReview(payload, signal, accountId);
  const copy = parseTradeCopy(payload.input, result.review);
  if (!copy)
    throw new Error('The trade explanation could not be verified.');
  return copy;
}

async function requestReview(payload: object, signal: AbortSignal, accountId: string) {
  if (signal.aborted) throw new Error('Review canceled.');
  const url = endpoint();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  let changed = false;
  const unsubscribe = subscribeAuth(next => { if (next?.user.id !== accountId) { changed = true; controller.abort(); } });
  const checkAccount = () => {
    if (changed) throw new Error('Your account changed. Start a new review from your current account.');
    if (controller.signal.aborted) throw new Error('Review canceled.');
  };
  try {
    const session = await getAuthSession({ timeout: 10000 });
    if (!session || session.user.id !== accountId) changed = true;
    checkAccount();
    const credentials = await withStartupTimeout(getBackendCredentials(accountId), 'Connecting your account took too long. Try again.', 10000);
    checkAccount();
    const response = await fetch(url, {
      method: 'POST', signal: controller.signal, redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${credentials.token}`, 'X-Pipwise-Session': credentials.sessionToken },
      body: JSON.stringify(payload),
    });
    checkAccount();
    const body: unknown = await response.json();
    checkAccount();
    if (!response.ok) throw new Error(record(body) && typeof body.error === 'string' && body.error.length <= 500 ? body.error : 'The photo review could not be completed.');
    if (!record(body) || typeof body.review !== 'string' || !body.review.trim() || body.review.length > 16000
      || typeof body.generatedAt !== 'number' || !Number.isFinite(body.generatedAt) || body.generatedAt <= 0)
      throw new Error('The service returned an incomplete review.');
    if (body.source !== 'OpenAI') throw new Error('The review provider could not be verified.');
    return { review: body.review, source: body.source, generatedAt: body.generatedAt };
  } catch (error) { checkAccount(); throw error; }
  finally { signal.removeEventListener('abort', cancel); unsubscribe(); }
}
