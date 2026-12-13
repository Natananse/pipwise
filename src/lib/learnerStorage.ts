import AsyncStorage from '@react-native-async-storage/async-storage';
import { createPersistenceQueue, settleLearnerWrites } from './persistence';

const prefix = 'pipwise.learner.v2.';
const ownerKey = 'pipwise.legacy-owner.v2';
const oldWorkspace = 'pipswise.workspace.v1';
const oldPrices = 'pipwise-moving-demo-v1';
const queue = createPersistenceQueue();
const isScope = (value: string) => value === 'demo' || /^user-(?:[0-9a-f]{4}){1,256}$/.test(value);

/** Encode an opaque verified account ID losslessly. No email, token or name in storage keys. */
export function learnerScope(accountId?: string) {
  if (accountId === undefined) return 'demo';
  if (typeof accountId !== 'string' || !accountId.trim() || accountId.length > 256) throw new Error('Invalid learner account.');
  return 'user-' + accountId.split('').map(unit => unit.charCodeAt(0).toString(16).padStart(4, '0')).join('');
}

export function scopedKey(scope: string, key: string) {
  if (!isScope(scope) || !key || !/^[a-zA-Z0-9_.-]+$/.test(key)) throw new Error('Invalid local learner key.');
  return prefix + scope + '.' + key;
}

export async function readLearnerData(scope: string, key: string): Promise<string | null> {
  const value = await queue(() => AsyncStorage.getItem(scopedKey(scope, key)));
  if (value === undefined) throw new Error('Account cleanup in progress.');
  return value;
}

export async function saveLearnerData(scope: string, key: string, serialized: string): Promise<void> {
  const saved = await queue(async () => {
    await AsyncStorage.setItem(scopedKey(scope, key), serialized);
    return true;
  });
  if (!saved) throw new Error('Account cleanup in progress.');
}

export type RestoredLearner = { workspace: string; prices: string | null };
type StorageRules = {
  validate: (data: RestoredLearner, scope: string) => void;
  migrate: (legacy: string | null, setup: string | null) => string;
};

async function putChecked(key: string, value: string) {
  await AsyncStorage.setItem(key, value);
  if (await AsyncStorage.getItem(key) !== value) throw new Error('Local save could not be verified.');
}

/** Claim the old device-wide workspace once. It remains intact for rollback.
 * A newly entered login must never claim another person's old practice data.
 */
async function legacySource(restoredAccountId?: string | null) {
  const raw = await AsyncStorage.getItem(oldWorkspace);
  const recorded = await AsyncStorage.getItem(ownerKey);
  if (recorded !== null && !isScope(recorded)) throw new Error('Invalid legacy owner.');
  if (recorded !== null && raw === null) throw new Error('Missing original workspace.');
  const profileId = raw === null ? undefined : JSON.parse(raw)?.profile?.accountId;
  // A failed network restore cannot establish ownership of untagged data.
  // Keep that copy untouched for the first successful online restore.
  if (raw !== null && recorded === null && !profileId && restoredAccountId === null)
    return { raw, owner: null };
  // A rollback to v1 can replace the original workspace without rewriting
  // the v2 tag. An explicit profile in that copy is its current owner.
  const owner = profileId !== undefined ? learnerScope(profileId)
    : recorded ?? learnerScope(raw === null ? undefined : restoredAccountId ?? undefined);
  return { raw, owner, claim: raw !== null && recorded !== owner ? owner : undefined };
}

/** Publish the new scope only after its workspace and executable marks both
 * survive validation and a physical read-back. A failed or interrupted copy
 * stays pending and can be retried from v1 without resetting an active wallet.
 */
export async function restoreLearnerStorage(scope: string, restoredAccountId: string | null | undefined, rules: StorageRules): Promise<RestoredLearner> {
  // Finish old saves before replacing the in-memory market or rereading the
  // same account. Take this snapshot outside the queue to avoid awaiting self.
  await settleLearnerWrites();
  const result = await queue(async () => {
    const workspaceKey = scopedKey(scope, 'workspace.v2');
    const pricesKey = scopedKey(scope, 'prices.v1');
    const stateKey = scopedKey(scope, 'state');
    const state = await AsyncStorage.getItem(stateKey);
    const workspace = await AsyncStorage.getItem(workspaceKey);
    const prices = await AsyncStorage.getItem(pricesKey);
    if (state === 'active') {
      if (workspace === null) throw new Error('Missing saved workspace.');
      const data = { workspace, prices };
      rules.validate(data, scope);
      return data;
    }
    if (state !== 'pending' && (state !== null || workspace !== null || prices !== null))
      throw new Error('Invalid local migration status.');
    const legacy = await legacySource(restoredAccountId);
    const belongs = legacy.owner === scope;
    // Only setup answers and language may seed a new workspace. No profile,
    // notes, wallet, bookmarks or lesson attempts cross this boundary.
    const preLogin = scope !== 'demo' && await AsyncStorage.getItem(scopedKey('demo', 'state')) === 'active'
      ? await AsyncStorage.getItem(scopedKey('demo', 'workspace.v2')) : null;
    const data = {
      workspace: rules.migrate(belongs ? legacy.raw : null, preLogin ?? legacy.raw),
      prices: belongs ? await AsyncStorage.getItem(oldPrices) : null,
    };
    rules.validate(data, scope);
    // A rejected copy should not bind a damaged original to this account.
    if (legacy.claim) await putChecked(ownerKey, legacy.claim);
    await putChecked(stateKey, 'pending');
    await putChecked(workspaceKey, data.workspace);
    if (data.prices !== null) await putChecked(pricesKey, data.prices);
    else if (prices !== null) throw new Error('Missing original prices.');
    await putChecked(stateKey, 'active');
    return data;
  });
  if (!result) throw new Error('Account cleanup in progress.');
  return result;
}

/** Keep demo and other users' records. Remove the original copy only when
 * its owner is known, including deletion from the public web route.
 */
export async function accountStorageKeys(keys: readonly string[], accountId: string) {
  const scope = learnerScope(accountId);
  const owned = keys.filter(key => key.startsWith(prefix + scope + '.'));
  const recorded = await AsyncStorage.getItem(ownerKey);
  let matches = recorded === scope;
  if (keys.includes(oldWorkspace)) {
    const raw = await AsyncStorage.getItem(oldWorkspace);
    if (raw) {
      try {
        // A rolled-back v1 app can replace the original after migration.
        // Never erase a different learner's newer copy using our stale tag.
        const namedOwner = JSON.parse(raw)?.profile?.accountId;
        if (namedOwner !== undefined) matches = namedOwner === accountId;
      } catch { matches = false; }
    }
  }
  if (recorded === scope || (matches && recorded !== null)) owned.push(ownerKey);
  if (matches) owned.push(oldWorkspace, oldPrices);
  return owned;
}
