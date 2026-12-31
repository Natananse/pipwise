// PipWise emails contain six digits. Accept common grouping characters when
// pasting, and keep unexpected characters visible so typos can be corrected.
export function normalizeEmailCode(value: string) {
  return value.replace(/[\s\u200b\u200e\u200f-]/g, '').replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
}

export const validEmailCode = (value: string) => /^\d{6}$/.test(value);

export function validAccountEmail(value: string) {
  const email = value.trim();
  return email.length <= 254 && !/[\u0000-\u001f\u007f]/u.test(email)
    && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email);
}

export function accountErrorMessage(cause: unknown, fallback: string) {
  if (!cause || typeof cause !== 'object') return fallback;
  const nested = 'error' in cause ? cause.error : null;
  const code = nested && typeof nested === 'object' && 'code' in nested ? nested.code : 'code' in cause ? cause.code : null;
  switch (code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'invalid_credentials':
      return 'Invalid email or password. Check both and try again.';
    case 'INVALID_OTP':
    case 'OTP_EXPIRED':
      return 'This code is incorrect or expired. Try the latest code in your email.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'This email is already registered. Try signing in or reset your password.';
    case 'INVALID_SIGNUP_RESPONSE':
      return 'Could not confirm account creation. Check your email before trying again.';
    case 'EMAIL_NOT_VERIFIED':
      return 'Please sign in again with your email and password.';
    case 'VERIFICATION_DELIVERY_FAILED':
      return 'The confirmation email could not be sent. Check your connection and try again.';
    case 'VERIFICATION_RATE_LIMITED':
    case 'RECOVERY_RATE_LIMITED':
      if (cause instanceof Error && /^Please wait \d+ seconds? before requesting another (recovery|confirmation) code\. Check your inbox and spam folder for the last code\.$/.test(cause.message))
        return cause.message;
      return fallback;
  }
  if (!(cause instanceof Error)) return fallback;
  if (/network request failed|failed to fetch/i.test(cause.message)) return 'Check your connection and try again.';
  if (nested || cause.name === 'AccountAccessError' || /https?:\/\/|pipwise:\/\/|neon_auth_session_verifier/i.test(cause.message)) return fallback;
  return cause.message || fallback;
}
