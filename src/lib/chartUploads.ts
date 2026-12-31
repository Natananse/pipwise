import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type ChartUpload = { name: string; uri: string; mimeType: string; size: number; text?: string; base64?: string };
type Options = { allowImages?: boolean; source?: 'photos' | 'files' | 'data'; profile?: boolean };
type Selection = { name: string; uri: string; file?: File; mimeType?: string | null; size?: number | null };
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const dataTypes = ['text/csv', 'text/plain', 'application/json', 'application/vnd.ms-excel', 'text/comma-separated-values'];
const maxImage = 3 * 1024 * 1024;
const invalid = 'Choose a readable PNG, JPEG or WebP image. Try exporting a screenshot as PNG.';
const oversized = 'Choose an image under 3 MB. Crop it or export a smaller JPEG and try again.';
const denied = 'Photo access was denied. Try Files, or allow selected photos in device settings and retry.';

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = reader.onabort = () => reject(new Error(invalid));
    reader.readAsDataURL(file);
  });
}

// Browsers require a synchronous user gesture. Some omit cancel, so also
// release the control after focus returns, with a final fallback for webviews.
function webPicker(types: string[], data: boolean): Promise<Selection | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = [...types, ...(data ? ['.csv', '.json', '.txt'] : ['.jpg', '.jpeg', '.webp', '.png'])].join(',');
    input.style.display = 'none';
    document.body.appendChild(input);
    let delay: ReturnType<typeof setTimeout> | undefined;
    const onFocus = () => { delay = setTimeout(finish, 800); };
    const fallback = setTimeout(finish, 120000);
    function finish() {
      clearTimeout(delay); clearTimeout(fallback);
      window.removeEventListener('focus', onFocus);
      const file = input.files?.[0];
      input.onchange = input.oncancel = null;
      input.remove();
      resolve(file ? { file, name: file.name, uri: '', mimeType: file.type, size: file.size } : null);
    }
    input.onchange = input.oncancel = finish;
    window.addEventListener('focus', onFocus, { once: true });
    try { input.click(); } catch { reject(new Error(denied)); finish(); }
  });
}

async function select(source: Options['source'], types: string[]): Promise<Selection | null> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') return webPicker(types, source === 'data');
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('FileSystem')) throw new Error('Install the updated Android build to choose files.');
  if (source === 'photos') {
    if (!requireOptionalNativeModule('ExponentImagePicker')) throw new Error('Photos is unavailable in this build. Choose Files instead.');
    const picker = await import('expo-image-picker');
    const result = await picker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, exif: false, quality: 1 });
    if (result.canceled) return null;
    const asset = result.assets[0];
    return { uri: asset.uri, name: asset.fileName || 'Chart image', size: asset.fileSize, mimeType: asset.mimeType };
  }
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoDocumentPicker')) throw new Error('Install the updated Android build to choose files. You can still paste candles.');
  const picker = await import('expo-document-picker');
  const result = await picker.getDocumentAsync({ type: types, multiple: false, copyToCacheDirectory: true, base64: false });
  return result.canceled ? null : result.assets[0];
}

function imageMime(base64: string) {
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (/^UklGR.{6}XRUJQ/.test(base64)) return 'image/webp';
  throw new Error(invalid);
}

async function resize(selected: Selection, profile: boolean) {
  const maxDimension = profile ? 384 : 1800;
  if (selected.file) {
    const original = URL.createObjectURL(selected.file);
    try {
      const image = new Image();
      image.src = original;
      await image.decode();
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error(invalid);
      ctx.fillStyle = '#FFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
    } finally { URL.revokeObjectURL(original); }
  }
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const { File, Paths } = await import('expo-file-system');
  const context = ImageManipulator.manipulate(selected.uri);
  try {
    const decoded = await context.renderAsync();
    try {
      const longest = Math.max(decoded.width, decoded.height);
      if (longest > maxDimension) context.resize(decoded.width > decoded.height ? { width: maxDimension } : { height: maxDimension });
      const scaled = longest > maxDimension ? await context.renderAsync() : decoded;
      try {
        const saved = await scaled.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
        deleteCacheCopy(new File(saved.uri), Paths.cache.uri);
        if (!saved.base64) throw new Error(invalid);
        return saved.base64;
      } finally { if (scaled !== decoded) scaled.release(); }
    } finally { decoded.release(); }
  } finally { context.release(); }
}

function deleteCacheCopy(file: import('expo-file-system').File, root?: string) {
  if (!root || !file.uri.startsWith(root.replace(/\/$/, '') + '/') || !file.uri.startsWith('file:')) return;
  const relative = file.uri.slice(root.replace(/\/$/, '').length + 1);
  if (!/^(DocumentPicker|ImagePicker|ImageManipulator)\/[^/\\%]+$/i.test(relative) || relative.includes('..')) return;
  try { if (file.exists) file.delete(); } catch { /* The OS may have purged its cache. */ }
}

/** Selection and decoding stay on device. The caller owns consent for any subsequent network operation. */
export async function pickChartUpload({ allowImages = true, source, profile = false }: Options = {}): Promise<ChartUpload | null> {
  const data = !allowImages || source === 'data';
  const imagesOnly = !data && (source === 'photos' || source === 'files');
  const types = data ? dataTypes : imagesOnly ? [...imageTypes, 'application/octet-stream'] : [...dataTypes, ...imageTypes];
  let selected: Selection | null;
  try { selected = await select(data ? 'data' : source, types); }
  catch (error) {
    if (/denied|permission|security|E_ACCESS/i.test(String(error))) throw new Error(denied);
    if (/build/.test(String(error))) throw error;
    throw new Error('The picker could not open. Try again or select a different file.');
  }
  if (!selected) return null;
  let nativeFile: InstanceType<typeof import('expo-file-system').File> | undefined;
  let cache: string | undefined;
  try {
    if (Platform.OS !== 'web') {
      const { File, Paths } = await import('expo-file-system');
      nativeFile = new File(selected.uri);
      cache = Paths.cache.uri;
    }
    const dataName = /\.(csv|json|txt)$/i.test(selected.name);
    if (data && !dataName) throw new Error('Choose a candle file in CSV or JSON format.');
    const image = imagesOnly || !dataName;
    if (image && !imagesOnly && !/\.(png|jpe?g|webp)$/i.test(selected.name)) throw new Error(invalid);
    const size = nativeFile?.size || selected.file?.size || (selected.uri.startsWith('content:') ? selected.size : nativeFile?.size ?? selected.size);
    if (!size || !Number.isFinite(size) || size <= 0 || size > (image ? 12 : 1) * 1024 * 1024)
      throw new Error(image ? oversized : 'Choose a data file under 1 MB.');
    if (!image) {
      const text = selected.file ? await selected.file.text() : await nativeFile!.text();
      if (!text.trim() || text.includes('\u0000') || text.length > 1048576) throw new Error('Choose a valid CSV or JSON text file under 1 MB.');
      return { name: selected.name, uri: '', mimeType: 'text/plain', size, text };
    }
    let base64: string;
    const convert = profile || size > maxImage || /\.(hei[fc]|avif)$/i.test(selected.name);
    if (convert) {
      if (/\.(pdf|svg|html?|gif|csv|json|txt)$/i.test(selected.name)) throw new Error(invalid);
      try { base64 = await resize(selected, profile); } catch { throw new Error(size > maxImage ? oversized : invalid); }
    } else base64 = selected.file ? await readBase64(selected.file) : await nativeFile!.base64();
    const mimeType = imageMime(base64);
    const bytes = Math.floor(base64.replace(/=+$/, '').length * 3 / 4);
    if (bytes > (profile ? 512 * 1024 : maxImage)) throw new Error(oversized);
    return { name: convert ? (profile ? 'Profile.jpg' : 'Resized chart.jpg') : selected.name,
      uri: 'data:' + mimeType + ';base64,' + base64, mimeType, size: bytes, base64 };
  } finally {
    if (nativeFile) deleteCacheCopy(nativeFile, cache);
    if (Platform.OS === 'web' && selected.uri.startsWith('blob:')) URL.revokeObjectURL(selected.uri);
  }
}
