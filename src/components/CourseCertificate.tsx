import React, { useEffect, useRef, useState } from 'react';
import { Platform, Share, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { courseCertificate } from '../lib/courseCertificate';
import { fonts } from '../lib/theme';
import { AppButton, Label, Sheet } from './design';

type Certificate = NonNullable<ReturnType<typeof courseCertificate>>;
type Props = { completed: readonly string[]; am: boolean };

export function CertificateArtwork({ copy, am, size, svgRef }: {
  copy: Certificate; am: boolean; size: number; svgRef?: React.RefObject<Svg | null>;
}) {
  const lime = '#A9C9FF';
  const font = am ? fonts.ethiopic : 'sans-serif';
  return <Svg ref={svgRef} width={size} height={size} viewBox="0 0 1080 1080" fontFamily="sans-serif" aria-hidden>
    <Rect width={1080} height={1080} fill="#102039" />
    <Rect x={38} y={38} width={1004} height={1004} rx={36} stroke="#415C81" strokeWidth={3} fill="none" />
    <Rect x={92} y={92} width={58} height={58} rx={17} fill={lime} />
    <SvgText x={108} y={135} fontSize={42} fontWeight="bold" fill="#102039">P</SvgText>
    <SvgText x={172} y={135} fontSize={43} fontWeight="bold" fill="#FFFFFF">PipWise</SvgText>
    <SvgText x={982} y={134} fontFamily={font} fontSize={34} fill="#D4DDEC" textAnchor="end">{copy.practice}</SvgText>
    <Line x1={92} y1={208} x2={988} y2={208} stroke="#415C81" strokeWidth={3} />
    <Path d="M492 423 L467 509 L540 472 L613 509 L588 423 Z" stroke={lime} strokeWidth={8} fill="#233F69" />
    <Circle cx={540} cy={365} r={104} fill="#102039" stroke={lime} strokeWidth={5} />
    <Circle cx={540} cy={365} r={86} fill={lime} />
    <Path d="M497 365 L527 396 L586 331" stroke="#102039" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <SvgText x={540} y={628} textAnchor="middle" fontFamily={font} fontSize={82} fontWeight="bold" fill="#FFFFFF">{copy.title}</SvgText>
    <SvgText x={540} y={729} textAnchor="middle" fontFamily={font} fontSize={82} fontWeight="bold" fill="#FFFFFF">{copy.subtitle}</SvgText>
    <SvgText x={540} y={830} textAnchor="middle" fontFamily={font} fontSize={46} fill={lime}>{copy.summary}</SvgText>
    <Line x1={92} y1={890} x2={988} y2={890} stroke="#415C81" strokeWidth={3} />
    <SvgText x={540} y={965} textAnchor="middle" fontFamily={font} fontSize={32} fill="#D4DDEC">{copy.disclaimer}</SvgText>
  </Svg>;
}

export function CourseCertificate({ completed, am }: Props) {
  const [preview, setPreview] = useState(false);
  const copy = courseCertificate(completed, am);
  if (!copy) return null;
  return <>
    <AppButton variant="secondary" icon="ribbon-outline" label={am ? 'የማጠናቀቂያ ማረጋገጫዬን ልይ' : 'Preview course certificate'} onPress={() => setPreview(true)} />
    {preview && <CertificatePreview completed={completed} am={am} copy={copy} close={() => setPreview(false)} />}
  </>;
}

function CertificatePreview({ completed, am, copy, close }: Props & { copy: Certificate; close: () => void }) {
  const svg = useRef<Svg>(null);
  const pending = useRef(false);
  const open = useRef(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const { width } = useWindowDimensions();
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  const exportPreview = async (action: 'save' | 'share' | 'text') => {
    if (!open.current || pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice('');
    try {
      if (action === 'text') {
        if (Platform.OS === 'web') await navigator.share({ text: copy.caption });
        else await Share.share({ message: copy.caption });
        return;
      }
      const { cardPNG, exportCertificate } = await import('../lib/cardExport');
      if (!open.current || !svg.current) return;
      const png = await cardPNG(svg.current, 'square');
      if (!open.current) return;
      await exportCertificate(png, completed, am, action);
      if (action === 'save' && open.current) setNotice(Platform.OS === 'web'
        ? am ? 'የምስሉ ማውረድ ተጠይቋል።' : 'PNG download requested.'
        : am ? 'ምስሉ ተቀምጧል።' : 'PNG saved.');
    } catch (error) {
      if (open.current && !(error instanceof Error && (error.name === 'AbortError' || /cancel|dismiss/i.test(error.message)))) {
        setNotice(am ? 'ይህ አማራጭ አይገኝም። ጽሑፉን ከላይ መቅዳት ይችላሉ።' : 'That option is unavailable. You can copy the text above.');
      }
    } finally {
      pending.current = false;
      if (open.current) setBusy(false);
    }
  };
  return <Sheet visible title={am ? 'የኮርስ ማጠናቀቂያ ማረጋገጫ' : 'Course certificate'} closeLabel={am ? 'ዝጋ' : 'Close'}
    onClose={() => { open.current = false; close(); }}>
    <Label>{am ? 'ማጋራት አማራጭ ነው። ስምዎ፣ ውጤትዎና ግብይቶችዎ አይካተቱም።' : 'Sharing is optional. Your name, scores and trades stay private.'}</Label>
    <View style={{ alignItems: 'center' }}>
      <CertificateArtwork copy={copy} am={am} size={Math.max(144, Math.min(width - 96, 340))} svgRef={svg} />
    </View>
    <Text selectable style={{ color: '#102039', fontFamily: am ? fonts.ethiopic : fonts.medium, lineHeight: 24 }}>{copy.caption}</Text>
    {!!notice && <View accessibilityLiveRegion="polite"><Label>{notice}</Label></View>}
    <AppButton label={am ? 'ምስሉን ያጋሩ' : 'Share certificate image'} icon="share-outline" disabled={busy} onPress={() => exportPreview('share')} />
    <AppButton label={am ? 'ምስሉን ያስቀምጡ' : 'Save PNG'} variant="secondary" disabled={busy} onPress={() => exportPreview('save')} />
    <AppButton label={am ? 'ጽሑፉን ብቻ ያጋሩ' : 'Share text only'} variant="secondary" disabled={busy} onPress={() => exportPreview('text')} />
    {busy && <View accessibilityLiveRegion="polite"><Label>{am ? 'በማዘጋጀት ላይ…' : 'Preparing certificate…'}</Label></View>}
  </Sheet>;
}
