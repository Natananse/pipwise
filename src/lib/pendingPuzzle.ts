import AsyncStorage from '@react-native-async-storage/async-storage';
import { puzzleByCode } from './puzzles';

const key = 'pipwise.pending-public-puzzle.v1';
let memory = '';
let pending: Promise<void> = Promise.resolve();
export function rememberCode(input: unknown) {
  const p = typeof input === 'string' && puzzleByCode(input);
  if (!p) return;
  const id = p.id;
  memory = id;
  pending = pending.then(() => AsyncStorage.setItem(key, id)).catch(() => {});
}
export async function pendingCode() {
  await pending;
  const id = memory || await AsyncStorage.getItem(key).catch(() => null);
  return id && puzzleByCode(id)?.id || undefined;
}
export async function clearCode(id: string) {
  if (await pendingCode() !== id) return;
  memory = '';
  pending = pending.then(() => AsyncStorage.removeItem(key)).catch(() => {});
  await pending;
}
