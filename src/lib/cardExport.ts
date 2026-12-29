import type Svg from 'react-native-svg';
import { Directory, File as LocalFile, Paths } from 'expo-file-system';
import { PixelRatio, Platform, Share } from 'react-native';
import { dimensions, fileName, pngSize, type CardShape } from './cardLayout';
import { shortCaption } from './puzzles';
import { courseCertificate } from './courseCertificate';

async function render(svg: Svg, width: number, height: number) {
  return new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Card export timed out')), 12000);
    svg.toDataURL(data => { clearTimeout(timeout); resolve(data.replace(/\s/g,'')); }, { width, height });
  });
}
export async function cardPNG(svg: Svg, shape: CardShape) {
  const { width, height } = dimensions(shape);
  const scale = Platform.OS === 'ios' ? PixelRatio.get() : 1;
  let data = await render(svg, Math.round(width / scale), Math.round(height / scale));
  let size = pngSize(data);
  if (size.width !== width || size.height !== height) {
    data = await render(svg, width, height);
    size = pngSize(data);
    if (size.width !== width || size.height !== height) throw new Error('Could not render at full size');
  }
  return data;
}
export async function exportCard(data: string, code: string, shape: CardShape, action: 'save'|'share') {
  return exportImage(data, fileName(code, shape), shortCaption(code), action);
}

export async function exportCertificate(data: string, completed: readonly string[], am: boolean, action: 'save'|'share') {
  const certificate = courseCertificate(completed, am);
  if (!certificate) throw new Error('Course incomplete');
  return exportImage(data, certificate.name, certificate.caption, action);
}

async function exportImage(data: string, name: string, caption: string, action: 'save'|'share') {
  if (Platform.OS === 'web') {
    const url = 'data:image/png;base64,' + data;
    if (action === 'save') {
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      return;
    }
    const image = new File([await (await fetch(url)).blob()], name, { type: 'image/png' });
    if (!navigator.canShare?.({ files: [image] })) throw new Error('Use text sharing');
    await navigator.share({ text: caption, files: [image] });
    return;
  }
  if (action === 'save') {
    const folder = await Directory.pickDirectoryAsync();
    const file = folder.createFile(name, 'image/png');
    await file.write(data, { encoding: 'base64' });
    return;
  }
  const file = new LocalFile(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(data, { encoding: 'base64' });
  if (Platform.OS === 'ios') {
    await Share.share({ url: file.uri, message: caption });
  } else {
    // Optional native module, loaded only on demand so older builds retain text sharing.
    const sharing = await import('expo-sharing');
    if (!await sharing.isAvailableAsync()) throw new Error('Use text sharing');
    await sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: caption });
  }
}
