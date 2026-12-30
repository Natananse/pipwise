import { Platform } from 'react-native';
import { getBackendCredentials, subscribeAuth } from './neonAuth';
import { withStartupTimeout } from './startupTasks';
import { validSnapshot, validStamp, type Backup, type BackupStamp, type ProgressSnapshot } from './progressSync';

export const cloudEnabled = process.env.EXPO_PUBLIC_PROGRESS_SYNC === '1';
function endpoint() {
  if (Platform.OS === 'web') return '/api/progress-backup';
  const url = new URL(process.env.EXPO_PUBLIC_APP_API_URL || process.env.EXPO_PUBLIC_NATIVE_AUTH_RETURN_URL || '');
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) throw new Error('UNAVAILABLE');
  return url.origin + '/api/progress-backup';
}

async function request(owner: string, method: 'GET' | 'PUT' | 'DELETE', expected?: string | null, data?: ProgressSnapshot) {
  if (!cloudEnabled || !owner) throw new Error('UNAVAILABLE');
  const url = endpoint();
  const controller = new AbortController();
  const unsubscribe = subscribeAuth(next => {
    if (owner !== next?.user.id) controller.abort();
  });
  const timer = setTimeout(() => controller.abort(), 24000);
  try {
    const credentials = await withStartupTimeout(getBackendCredentials(owner), 'REAUTH', 10000);
    if (controller.signal.aborted) throw new Error('REAUTH');
    const response = await fetch(url, {
      method, signal: controller.signal, redirect: 'error',
      headers: {
        Accept: 'application/json', Authorization: 'Bearer ' + credentials.token, 'X-Pipwise-Session': credentials.sessionToken,
        ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(method === 'GET' ? {} : { body: JSON.stringify({ expected, data }) }),
    });
    if (!response.ok) {
      if (response.status === 400) throw new Error('INVALID_PROGRESS');
      if (response.status === 401) throw new Error('REAUTH');
      if (response.status === 409) throw new Error('CHANGED');
      if (response.status === 413) throw new Error('TOO_LARGE');
      throw new Error('UNAVAILABLE');
    }
    const result = await response.json();
    if (controller.signal.aborted || !result || typeof result !== 'object') throw new Error('UNAVAILABLE');
    return result;
  } finally {
    unsubscribe();
    clearTimeout(timer);
  }
}

export async function inspectBackup(owner: string): Promise<Backup | null> {
  const { backup } = await request(owner, 'GET');
  if (backup === null) return null;
  if (!validStamp(backup) || !('data' in backup) || !validSnapshot(backup.data)) throw new Error('INVALID_PROGRESS');
  return { revision: backup.revision, updatedAt: backup.updatedAt, data: backup.data };
}

export async function writeBackup(owner: string, expected: string | null, data: ProgressSnapshot): Promise<BackupStamp> {
  const { backup } = await request(owner, 'PUT', expected, data);
  if (!validStamp(backup)) throw new Error('UNAVAILABLE');
  return { revision: backup.revision, updatedAt: backup.updatedAt };
}

export async function removeBackup(owner: string, expected: string) {
  const result = await request(owner, 'DELETE', expected);
  if (result.deleted !== true) throw new Error('UNAVAILABLE');
}
