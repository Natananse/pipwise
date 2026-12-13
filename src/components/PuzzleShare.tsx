import { PublicCard } from './PublicCard';
import React, { useRef, useState } from 'react';
import { Platform, Share, Text, View, useWindowDimensions } from 'react-native';
import type Svg from 'react-native-svg';
import { cardPNG, exportCard } from '../lib/cardExport';
import type { CardShape } from '../lib/cardLayout';
import { puzzleCaption, shortCaption } from '../lib/puzzles';
import { AppButton, Chip, Label, Row, Sheet } from './design';

export function PuzzleShare({ code, onClose, onOpen }: { code: string; onClose: () => void; onOpen: () => void }) {
  const [shape, setShape] = useState<CardShape>('portrait');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const svg = useRef<Svg>(null);
  const { width } = useWindowDimensions();
  const share = async (action: 'save'|'share'|'text') => {
    if (pending.current) return;
    pending.current = true;
    setNotice(''); setBusy(true);
    try {
      if (action === 'text') {
        const message = puzzleCaption(code);
        if (Platform.OS === 'web') {
          if (!navigator.share) throw new Error('Text only');
          await navigator.share({ text: message });
        } else await Share.share({ message });
      } else {
        if (!svg.current) throw new Error('Rendering');
        await exportCard(await cardPNG(svg.current,shape),code,shape,action);
      }
      if (action === 'save') setNotice(Platform.OS === 'web' ? 'PNG download requested.' : 'PNG saved.');
      else { onOpen(); onClose(); }
    } catch (e) {
      if (e instanceof Error && (e.name === 'AbortError' || /cancel|dismiss/i.test(e.message))) {
        if (action !== 'save') onOpen();
      } else setNotice('This option is unavailable. Try another format or copy the text below.');
    } finally { pending.current = false; setBusy(false); }
  };
  return <Sheet visible title="Challenge a friend" onClose={onClose}>
    <Label>Preview the public exercise. Your answer, account and activity stay private.</Label>
    <Row style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
      {(['portrait','square'] as const).map(s => <Chip key={s} label={s === 'portrait' ? 'Portrait' : 'Square'} selected={s === shape} onPress={() => { if (!pending.current) setShape(s); }} />)}
    </Row>
    <View accessible accessibilityRole="image" accessibilityLabel={puzzleCaption(code)} style={{ alignItems: 'center' }}>
      <PublicCard key={shape} svgRef={svg} code={code} shape={shape} size={Math.max(120,Math.min(width-100,310))} />
    </View>
    <Label muted size={12}>{shape === 'portrait' ? '1080 × 1920' : '1080 × 1080'} PNG · Simulated exercise</Label>
    <Text selectable style={{ color: '#202622', lineHeight: 21 }}>{shortCaption(code)}</Text>
    {Platform.OS === 'android' && <Label muted size={12}>Android shares the image on its own. Select and copy the caption above if you want to include it.</Label>}
    {!!notice && <Label>{notice}</Label>}
    <AppButton label="Share PNG" busy={busy} onPress={() => share('share')} />
    <AppButton variant="secondary" label="Save PNG" disabled={busy} onPress={() => share('save')} />
    <AppButton variant="secondary" label="Share text instead" disabled={busy} onPress={() => share('text')} />
    <Text selectable style={{ color: '#202622', lineHeight: 21 }}>{puzzleCaption(code)}</Text>
  </Sheet>;
}
