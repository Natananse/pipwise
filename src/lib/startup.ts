export type StartupRoute = '/onboarding' | '/disclaimer' | '/auth' | '/practice' | '/reset-password';

/** Preserve valid deep links once the saved setup and session have been restored. */
export function startupRedirect({ onboarded, answersComplete, disclaimerAccepted, authenticated, top, passwordRecovery = false, start }: {
  onboarded: boolean; answersComplete: boolean; disclaimerAccepted: boolean; authenticated: boolean; top: string | undefined;
  passwordRecovery?: boolean;
  start?: string | string[];
}): StartupRoute | null {
  // Legal documents and the web deletion form work without onboarding or login.
  if (top === 'privacy-policy' || top === 'delete-account') return null;
  // Email links must finish restoring their session before ordinary navigation.
  if (top === 'auth-callback' || top === 'reset-password') return null;
  if (passwordRecovery && authenticated) return '/reset-password';
  if (!onboarded || !answersComplete) return top === 'onboarding' ? null : '/onboarding';
  if (top === 'disclaimer') return null;
  if (!disclaimerAccepted) return '/disclaimer';
  if (!authenticated) return top === 'auth' ? null : '/auth';
  if (top === 'onboarding' && (start === 'language' || start === 'questions')) return null;
  return top === undefined || top === 'onboarding' || top === 'auth' ? '/practice' : null;
}
