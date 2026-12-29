import AsyncStorage from '@react-native-async-storage/async-storage';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { createPersistenceQueue, settleLearnerWrites } from './persistence';
import { learnerScope, scopedKey, readLearnerData } from './learnerStorage';
import { parseWorkspaceData } from './workspace';
import { maxSnapshotBytes, mergeProgress, reconcileProgress, snapshotOf, validSnapshot, validStamp, walletText, type Backup, type ProgressSnapshot, type SyncCursor } from './progressSync';
import { removeBackup, writeBackup } from './backupTransport';
import { subscribeAuth } from './neonAuth';

const serialized = createPersistenceQueue();
const pendingKey = 'sync-pending.v1';
const cursorKey = 'sync-cursor.v1';
const hash = (data: ProgressSnapshot) => digestStringAsync(CryptoDigestAlgorithm.SHA256, walletText(data.wallet));
function validCursor(value: unknown): value is SyncCursor {
  return validStamp(value) && 'walletHash' in value && typeof value.walletHash === 'string' && /^[a-f0-9]{64}$/i.test(value.walletHash);
}
async function putChecked(key: string, value: unknown) {
  const text = JSON.stringify(value);
  await AsyncStorage.setItem(key, text);
  if (await AsyncStorage.getItem(key) !== text) throw new Error('LOCAL_SAVE');
}
async function workspace(scope: string) {
  const raw = await AsyncStorage.getItem(scopedKey(scope, 'workspace.v2'));
  if (!raw || JSON.parse(raw).ownerScope !== scope || await AsyncStorage.getItem(scopedKey(scope, 'state')) !== 'active') throw new Error('INVALID_PROGRESS');
  const work = parseWorkspaceData(raw, true);
  if (work.profile.accountId && learnerScope(work.profile.accountId) !== scope) throw new Error('INVALID_PROGRESS');
  return work;
}

async function checkMerge(scope: string, data: ProgressSnapshot, prices: string | null) {
  if (new TextEncoder().encode(JSON.stringify(data)).length > maxSnapshotBytes) throw new Error('TOO_LARGE');
  if (data.prices && data.prices !== prices) {
    const book = await readLearnerData(scope, 'challenge.v1');
    if (book && JSON.parse(book).current?.status === 'active') throw new Error('ACTIVE_CHALLENGE');
  }
}

// No mounted writers while applying a sync. A complete, verified pending
// record is the recovery point if Android kills the process between writes.
async function finishPending(scope: string) {
  const key = scopedKey(scope, pendingKey);
  const pending = await AsyncStorage.getItem(key);
  if (pending === null) return;
  const { ownerScope, data, cursor } = JSON.parse(pending);
  if (scope !== ownerScope || !validSnapshot(data) || (scope === 'demo' ? cursor !== null : !validCursor(cursor) || cursor.walletHash !== await hash(data)))
    throw new Error('INVALID_PROGRESS');
  const work = await workspace(scope);
  const { wallet, prices, completed, completedReplay, favorites, bookmarks, lessons, practice } = data;
  if (prices !== null) await putChecked(scopedKey(scope, 'prices.v1'), JSON.parse(prices));
  await putChecked(scopedKey(scope, 'lessons.v1'), lessons);
  await putChecked(scopedKey(scope, 'practice.v1'), practice);
  await putChecked(scopedKey(scope, 'workspace.v2'), { ...work, ownerScope, completed, completedReplay, favorites, bookmarks, wallet });
  if (cursor) await putChecked(scopedKey(scope, cursorKey), cursor);
  await AsyncStorage.removeItem(key);
}
export async function resumeProgressSync(scope: string) {
  await serialized(() => finishPending(scope));
}
export async function syncProgress(owner: string, remote: Backup | null, deleting: boolean, active: () => boolean) {
  if (!owner?.trim()) throw new Error('REAUTH');
  const scope = learnerScope(owner);
  let changed = false;
  const unsubscribe = subscribeAuth(session => { if (session?.user.id !== owner) changed = true; });
  function verify() {
    if (!active() || changed) throw new Error('REAUTH');
  }
  try {
    const result = await serialized(async () => {
      verify();
      await settleLearnerWrites();
      await finishPending(scope);
      if (deleting) {
        if (!remote) throw new Error('CHANGED');
        verify();
        await removeBackup(owner, remote.revision);
        await AsyncStorage.removeItem(scopedKey(scope, cursorKey));
        return 'DELETED';
      }
      const work = await workspace(scope);
      const [lessons, practice, prices, previous] = await Promise.all(['lessons.v1','practice.v1','prices.v1',cursorKey].map(key => readLearnerData(scope, key)));
      const local = snapshotOf(work, lessons === null ? undefined : JSON.parse(lessons), practice === null ? undefined : JSON.parse(practice), prices);
      const cursor = previous === null ? null : JSON.parse(previous);
      if (cursor && !validCursor(cursor)) throw new Error('INVALID_PROGRESS');
      const data = reconcileProgress(local, remote, cursor, await hash(local), remote ? await hash(remote.data) : undefined);
      await checkMerge(scope, data, prices);
      const walletHash = await hash(data);
      verify();
      const stamp = await writeBackup(owner, remote?.revision ?? null, data);
      verify();
      await putChecked(scopedKey(scope, pendingKey), { ownerScope: scope, data, cursor: { ...stamp, walletHash } });
      await finishPending(scope);
      return 'SYNCED';
    });
    if (!result) throw new Error('REAUTH');
    return result;
  } finally { unsubscribe(); }
}

export async function restoreDemo(data: ProgressSnapshot, active: () => boolean) {
  const result = await serialized(async () => {
    await settleLearnerWrites();
    await finishPending('demo');
    const work = await workspace('demo');
    const [lessons, practice, prices] = await Promise.all(['lessons.v1','practice.v1','prices.v1'].map(key => readLearnerData('demo', key)));
    const local = snapshotOf(work, lessons === null ? undefined : JSON.parse(lessons), practice === null ? undefined : JSON.parse(practice), prices);
    const next = mergeProgress(local, data);
    await checkMerge('demo', next, prices);
    if (!active()) throw new Error('REAUTH');
    await putChecked(scopedKey('demo', pendingKey), { ownerScope: 'demo', data: next, cursor: null });
    await finishPending('demo');
    return 'RESTORED';
  });
  if (!result) throw new Error('REAUTH');
  return result;
}
