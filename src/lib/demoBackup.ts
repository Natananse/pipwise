import { maxSnapshotBytes, validSnapshot, type ProgressSnapshot } from './progressSync';

const format = 'pipwise-demo-v1';
export const cleanKey = (text: string) => text.replace(/\s+/g, '').toLowerCase();
export const validKey = (text: string) => /^[0-9a-f]{64}$/.test(cleanKey(text));

export async function createRecoveryKey() {
  const { AESEncryptionKey } = await import('expo-crypto');
  const key = await AESEncryptionKey.generate();
  return key.encoded('hex');
}

// Use Expo's authenticated encryption and fresh nonces. Neither the user's
// key nor the cleartext is placed in a file or sent to a network service.
export async function sealDemo(data: ProgressSnapshot, secret: string) {
  if (!validKey(secret) || !validSnapshot(data)) throw new Error('INVALID_PROGRESS');
  const bytes = new TextEncoder().encode(JSON.stringify({ format, data }));
  if (bytes.length > maxSnapshotBytes) throw new Error('TOO_LARGE');
  const { AESEncryptionKey, aesEncryptAsync } = await import('expo-crypto');
  const key = await AESEncryptionKey.import(cleanKey(secret), 'hex');
  const file = await aesEncryptAsync(bytes, key);
  return file.combined();
}

export async function openDemo(bytes: Uint8Array, secret: string): Promise<ProgressSnapshot> {
  if (!validKey(secret) || bytes.length < 29 || bytes.length > maxSnapshotBytes + 28) throw new Error('INVALID_FILE');
  const { AESEncryptionKey, AESSealedData, aesDecryptAsync } = await import('expo-crypto');
  const key = await AESEncryptionKey.import(cleanKey(secret), 'hex');
  const plaintext = await aesDecryptAsync(AESSealedData.fromCombined(bytes), key);
  const file = JSON.parse(new TextDecoder().decode(plaintext));
  if (file?.format !== format || !validSnapshot(file.data)) throw new Error('INVALID_FILE');
  return file.data;
}

export async function exportDemo(data: ProgressSnapshot, secret: string) {
  const bytes = await sealDemo(data, secret);
  const { Directory } = await import('expo-file-system');
  const directory = await Directory.pickDirectoryAsync().catch((error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_PICKER_CANCELLED') return null;
    throw error;
  });
  if (!directory) return null;
  const file = directory.createFile('PipWise-' + Date.now() + '.pipwise', 'application/octet-stream');
  await file.write(bytes);
  const copy = await file.bytes();
  if (copy.length !== bytes.length || !copy.every((b, i) => b === bytes[i])) throw new Error('LOCAL_SAVE');
  return file.name;
}

export async function importDemo(secret: string) {
  const { getDocumentAsync } = await import('expo-document-picker');
  const { File, Paths } = await import('expo-file-system');
  const selected = await getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: true });
  if (selected.canceled) return null;
  const file = new File(selected.assets[0].uri);
  try {
    if (!file.size || file.size > maxSnapshotBytes + 28) throw new Error('INVALID_FILE');
    return await openDemo(await file.bytes(), secret);
  } finally {
    if (file.uri.startsWith(Paths.cache.uri + (Paths.cache.uri.endsWith('/') ? '' : '/')) && file.exists) file.delete();
  }
}
