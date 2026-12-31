import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import React, { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton, AppInput, Badge, Chip, ErrorState, GlassCard, Icon, Label, Row } from '../components/design';
import { TradingChart } from '../components/TradingChart';
import { CoachReport } from '../components/CoachReport';
import { ScreenSystemBars } from '../components/ScreenSystemBars';
import { getCoachStatus, reviewChartPhoto, type CoachStatus } from '../lib/chartCoachClient';
import { buildChartCoachHandoff } from '../lib/chartCoachHandoff';
import { parseReviewCandles, reviewCandles, reviewStrategies, studyCandles, validateReviewInput, type FileReview, type ReviewStrategy } from '../lib/chartReview';
import { pickChartUpload, type ChartUpload } from '../lib/chartUploads';
import { demoMarket } from '../lib/demoMarket';
import { assets, type Candle } from '../lib/market';
import { marketTimeframes, timeframeMilliseconds, type MarketTimeframe } from '../lib/marketTypes';
import { useSession } from '../lib/session';
import { useWorkspace } from '../lib/workspace';
import { useTheme } from '../lib/theme';
import { fitChartHeight, responsiveLayout } from '../lib/responsiveLayout';

const format = (value: number) => value.toLocaleString(undefined, { maximumSignificantDigits: 8 });

type Study = {
  symbol: string; timeframe: MarketTimeframe; strategy: ReviewStrategy; context: string;
  upload: ChartUpload | null; text: string; paste: boolean; example: boolean;
};

export default function ChartCoach() {
  const { session } = useSession();
  return <CoachScreen key={session ? 'user:' + session.user.id : 'demo'} />;
}

function CoachScreen() {
  const layout = responsiveLayout({ ...useWindowDimensions(), insets: useSafeAreaInsets() });
  const { session } = useSession();
  const { language, wallet } = useWorkspace();
  const am = language === 'am';
  const hasTrades = wallet.history.length > 0;
  const [studyInput, setStudyInput] = useState<Study & { revision: number }>({
    symbol: 'EUR/USD', timeframe: '1h', strategy: 'SMC', context: '',
    upload: null, text: '', paste: false, example: false, revision: 0,
  });
  const { symbol, timeframe, strategy, context, upload, text, paste, example, revision: studyKey } = studyInput;
  const [candles, setCandles] = useState<Candle[]>([]);
  const [report, setReport] = useState<FileReview | null>(null);
  type PhotoReport = { review: string; source: string; generatedAt: number };
  const [photoReport, setPhotoReport] = useState<PhotoReport | null>(null);
  const [status, setStatus] = useState<CoachStatus | null>(null);
  const [storedError, storeError] = useState({ key: 0, value: '' });
  const error = storedError.key === studyKey ? storedError.value : '';
  const setError = (value: string) => storeError({ key: studyKey, value });
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const { colors } = useTheme();
  const pickerLock = useRef(false);
  const request = useRef<AbortController | null>(null);
  const [consent, setConsent] = useState<object | null>(null);
  const approved = useRef<object | null>(null);
  const revision = useRef(0);
  const clearConsent = () => { approved.current = null; setConsent(null); };
  const toggleConsent = () => {
    if (studyKey !== revision.current || request.current || consent !== approved.current) return;
    const choice = consent ? null : {};
    approved.current = choice;
    setConsent(choice);
  };
  const [handoff, setHandoff] = useState<{ prompt: string; notice: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const mounted = useRef(true);
  const image = !!upload?.base64;
  const accountId = session?.user.id;
  const connectedPhotoAccess = !!accountId && !!status?.available && status.provider === 'openai' && status.requiresSubscription === false;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort(); }; }, []);
  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 8000);
    void getCoachStatus(controller.signal).then(value => {
      if (mounted.current && !controller.signal.aborted) setStatus(value);
    }).catch(() => { /* Local file studies and manual prompt export need no provider. */ })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [accountId]);
  const cancelReview = () => {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  };
  // Invalidate the previous study before an edit, even if the user later
  // restores the original values. Consent covers one request only.
  const editStudy = (patch: Partial<Study>) => {
    cancelReview();
    clearConsent();
    revision.current++;
    setPhotoReport(null);
    setReport(null);
    setCandles([]);
    setSourcesOpen(false);
    setHandoff(null);
    setStudyInput(previous => ({ ...previous, ...patch, revision: previous.revision + 1 }));
  };

  const choose = async (source: 'photos' | 'files' | 'data') => {
    if (pickerLock.current || request.current || studyKey !== revision.current) return;
    pickerLock.current = true;
    setPicking(true); setError('');
    try {
      const selected = await pickChartUpload({ source, allowImages: source !== 'data' });
      if (!selected || !mounted.current || revision.current !== studyKey) return;
      editStudy({ upload: selected, text: selected.text || '', example: false, paste: false });
    } catch (error) {
      if (mounted.current && revision.current === studyKey) setError(am ? 'ፋይሉን መክፈት አልተቻለም። PNG፣ JPEG ወይም WebP እስከ 3 MB፣ CSV ወይም JSON እስከ 1 MB ይምረጡ። ፈቃዱን ያረጋግጡ ወይም በፋይሎች ይሞክሩ።' : error instanceof Error ? error.message : 'The file could not be opened.');
    } finally {
      pickerLock.current = false;
      if (mounted.current) setPicking(false);
    }
  };
  const sample = (market: string, frame: MarketTimeframe) => {
    const series = demoMarket.getSeries(market, frame);
    // Freeze only completed candles. A paused partial bar cannot become a
    // final close while the user edits the notes or prepares a prompt.
    const data = series.candles.filter(bar => bar.time + timeframeMilliseconds[frame] <= series.receivedAt);
    editStudy({ symbol: market, timeframe: frame, text: JSON.stringify(data), upload: null, example: true, paste: false });
  };
  const prepareHandoff = () => {
    setError('');
    try {
      const input = validateReviewInput({ symbol, timeframe, strategy, context });
      let study = report;
      let values = candles;
      if (!image && text.trim()) {
        values = parseReviewCandles(text);
        study = reviewCandles(values, input, example ? 'PipWise simulated example' : upload?.name || 'Pasted OHLC data');
        setCandles(values); setReport(study);
      }
      setHandoff({ prompt: buildChartCoachHandoff({ input, report: study, candles: values, simulated: example, photo: image }), notice: '' });
    } catch (error) { setError(error instanceof Error ? error.message : 'Your study prompt could not be prepared.'); }
  };
  const shareHandoff = async () => {
    if (!handoff || sharing) return;
    setSharing(true);
    const notice = (value: string) => setHandoff(current => current === handoff ? { ...current, notice: value } : current);
    try {
      const result = await Share.share({ title: 'PipWise chart study', message: handoff.prompt });
      if (result?.action !== Share.dismissedAction) notice('Text prepared for sharing. Paste it into your ChatGPT conversation; attach any image or original file yourself.');
    } catch { notice('Sharing is unavailable here. Select and copy the prompt below, then paste it into ChatGPT.'); }
    finally { if (mounted.current) setSharing(false); }
  };
  const openChatGPT = async () => {
    try { await Linking.openURL('https://chatgpt.com/'); }
    catch { setError('ChatGPT could not be opened. Open https://chatgpt.com/ in your browser and paste the prepared prompt.'); }
  };
  const analyze = async () => {
    if (request.current || !mounted.current || studyKey !== revision.current || consent !== approved.current) return;
    setError(''); setReport(null); setPhotoReport(null);
    let input;
    try { input = validateReviewInput({ symbol, timeframe, strategy, context }); }
    catch (error) { setError((error as Error).message); return; }
    if (!image) {
      try {
        const values = parseReviewCandles(text);
        const source = example ? 'PipWise simulated example' : upload?.name || 'Pasted OHLC data';
        const result = reviewCandles(values, input, source);
        setCandles(values); setReport(result);
      } catch (error) { setError(error instanceof Error ? error.message : 'The candle data could not be reviewed.'); }
      return;
    }
    if (!session || !connectedPhotoAccess || !status?.provider) { setError('Use the manual ChatGPT steps below to study this image.'); return; }
    if (!consent) { setError('Confirm that your chart may be sent for AI review.'); return; }
    const controller = new AbortController(); request.current = controller;
    clearConsent();
    setBusy(true);
    const timeout = setTimeout(() => {
      if (mounted.current && request.current === controller) {
        cancelReview();
        setError('Review timed out. No complete review was returned.');
      }
    }, 60000);
    controller.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    try {
      const result = await reviewChartPhoto(input, upload!, controller.signal, session.user.id, status.provider);
      if (mounted.current && request.current === controller) setPhotoReport(result);
    } catch (error) {
      if (mounted.current && request.current === controller) setError(error instanceof Error ? error.message : 'Photo review failed.');
    } finally {
      clearTimeout(timeout);
      if (mounted.current && request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right', 'bottom']}>
    <ScreenSystemBars style={colors.bg === colors.darkBg ? 'light' : 'dark'} backgroundColor={colors.bg} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={false} contentContainerStyle={{ padding: layout.compactHeight ? 12 : 20, paddingBottom: 50, gap: layout.compactHeight ? 12 : 18, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
      <Row style={{ flexWrap: 'wrap' }}><AppButton compact variant="ghost" label={am ? 'ተመለስ' : 'Back'} icon="arrow-back" onPress={() => router.back()} /><Badge>{am ? 'የገበታ አሰልጣኝ · ነጻ ልምምድ' : 'CHART COACH · FREE LOCAL STUDIES'}</Badge></Row>
      <View style={{ gap: 8 }}>
        <Label bold size={28}>{am ? 'ገበታውን ያንብቡ። ዕቅድ ያውጡ።' : 'Read the chart. Build a plan.'}</Label>
        <Label muted>{am ? 'በዚህ መሣሪያ ላይ የሻማ ፋይሎችን ይመርምሩ ወይም በግል የChatGPT ውይይትዎ የሚጠቀሙበትን ጥያቄ ያዘጋጁ።' : 'Study candle files on this device, or prepare a prompt to use in your own ChatGPT conversation.'}</Label>
        <AppButton compact variant="secondary" icon="school-outline" disabled={busy || picking} label={hasTrades
          ? (am ? 'የግብይት አሰልጣኝና ሳምንታዊ ግምገማ' : 'Trade coach and weekly review')
          : (am ? 'የመጀመሪያ ግብይት መመሪያ' : 'Guided first trade')}
          onPress={() => {
            clearConsent();
            router.push(hasTrades ? { pathname: '/portfolio', params: { section: 'journal' } } : '/walkthrough');
          }} />
      </View>
      <GlassCard>
        <Row><Icon name="scan-outline" size={25} /><Label bold style={{ flex: 1 }}>{am ? 'የገበታ ጥናትዎ' : 'Your chart study'}</Label></Row>
        <Label muted size={13}>{am ? 'ምስሉ በስልክዎ ላይ ብቻ ይታያል። CSV እና JSON በነጻ ይተነተናሉ።' : 'Preview images privately on this device. CSV and JSON studies run locally for free.'}</Label>
        <AppButton label={image ? (am ? 'ምስሉን ቀይር' : 'Replace image') : (am ? 'የገበታ ምስል ይምረጡ' : 'Choose chart image')} icon="image-outline" disabled={busy || picking} onPress={() => setSourcesOpen(open => !open)} />
        {sourcesOpen && <>
          <Row style={{ flexWrap: 'wrap' }}>
            <AppButton compact variant="secondary" icon="images-outline" disabled={picking} label={am ? 'ፎቶዎች' : 'Photos'} onPress={() => { void choose('photos'); }} />
            <AppButton compact variant="secondary" icon="folder-outline" disabled={picking} label={am ? 'ፋይሎች' : 'Files'} onPress={() => { void choose('files'); }} />
          </Row>
          <Label muted size={12}>{am ? 'PNG፣ JPEG ወይም WebP እስከ 3 MB። ትልቅ ምስል በስልክዎ ላይ ሊቀነስ ይችላል።' : 'PNG, JPEG or WebP · 3 MiB maximum. Larger images may be resized on this device.'}</Label>
        </>}
        <AppButton variant="secondary" label={am ? 'CSV ወይም JSON ያስገቡ' : 'Import CSV or JSON'} icon="document-outline" disabled={busy || picking} onPress={() => { void choose('data'); }} />
        {picking && <Label muted>{am ? 'ፋይል በመክፈት ላይ…' : 'Opening file…'}</Label>}
        <Row style={{ flexWrap: 'wrap' }}><AppButton compact variant="ghost" label={am ? 'CSV / JSON ይለጥፉ' : 'Paste CSV / JSON'} onPress={() => editStudy({ upload: null, text: '', example: false, paste: true })} /><AppButton compact variant="ghost" label={am ? 'የልምምድ ምሳሌ ይሞክሩ' : 'Try a simulated example'} onPress={() => sample(symbol, timeframe)} /></Row>
        {!!upload && <Row><Label size={12} style={{ flex: 1 }}>{upload.name} · {(upload.size / 1024).toFixed(0)} KB</Label><AppButton compact variant="ghost" label={am ? 'አስወግድ' : 'Remove'} onPress={() => editStudy({ upload: null, text: '' })} /></Row>}
        {image && <Image source={{ uri: upload!.uri }} onError={() => {
          if (revision.current !== studyKey) return;
          editStudy({ upload: null });
          storeError({ key: revision.current, value: am ? 'ምስሉን ማንበብ አልተቻለም። ሌላ ይምረጡ።' : 'Unreadable image. Choose another PNG, JPEG or WebP.' });
        }} accessibilityLabel="Selected chart preview" resizeMode="contain" style={{ width: '100%', height: layout.compactHeight ? fitChartHeight(Math.max(100, layout.usableHeight - 160), 180, 100) : 220, backgroundColor: '#E8EDF3', borderRadius: 12 }} />}
        {image && <Label size={13} muted>{am ? (connectedPhotoAccess ? 'የግል ቅድመ እይታ። ለግምገማ ከታች ፈቃድዎን ይስጡ።' : 'ቅድመ እይታ ብቻ። የመስመር ላይ ግምገማ አይገኝም። ለChatGPT ምስሉን በተለየ ያያይዙ።') : (connectedPhotoAccess ? 'Local preview. Connected review requires your permission below.' : 'Local preview only. Connected review is unavailable. Prepare the prompt below and attach the image separately in ChatGPT.')}</Label>}
        {paste && <><AppInput label="OHLC candles" multiline style={{ minHeight: layout.compactHeight ? 96 : 150, textAlignVertical: 'top' }} maxLength={1048576} value={text} onChangeText={value => editStudy({ text: value })} placeholder={'time,open,high,low,close\n2026-11-01T00:00:00Z,1.08,1.09,1.07,1.085'} /><Label muted size={11}>60–5,000 candles · CSV or JSON · under 1 MB. UTC ISO time or Unix seconds. Choose the timeframe used by your data.</Label></>}
        {example && <Label bold size={12} color="#836200">{am ? 'ለልምምድ የተዘጋጁ ሻማዎችን መርጠዋል።' : 'Simulated example selected. These candles are generated practice data.'}</Label>}
        <Label bold size={12}>{am ? 'በፋይልዎ ላይ የሚታየው ገበያ' : 'Market shown in your file'}</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>{assets.map(asset => <Chip key={asset.symbol} label={asset.symbol} selected={symbol === asset.symbol} onPress={() => { if (example) sample(asset.symbol, timeframe); else if (symbol !== asset.symbol) editStudy({ symbol: asset.symbol }); }} />)}</ScrollView>
        <Label bold size={12}>{am ? 'የሻማ ቆይታ' : 'Candle timeframe'}</Label><Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>{marketTimeframes.map(value => <Chip key={value} label={value} selected={value === timeframe} onPress={() => { if (example) sample(symbol, value); else if (timeframe !== value) editStudy({ timeframe: value }); }} />)}</Row>
        <Label bold size={12}>{am ? 'የጥናት ዘዴ' : 'Study method'}</Label><Row style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>{reviewStrategies.map(value => <Chip key={value} label={value} selected={strategy === value} onPress={() => { if (strategy !== value) editStudy({ strategy: value }); }} />)}</Row>
        <Label muted size={11}>{strategy === 'MSNR' ? 'MSNR-inspired: support/resistance and confirmed swing points.' : `${strategy}-inspired: structure, range liquidity sweeps and three-bar price gaps.`} These are basic educational rules, not an official or validated strategy system.</Label>
        <AppInput label={am ? 'የኢኮኖሚ ማስታወሻዎች (አማራጭ)' : 'Fundamental notes (optional)'} value={context} onChangeText={value => editStudy({ context: value })} multiline maxLength={2000} placeholder={am ? 'ክስተቱን፣ ቀንና ምንጭ ያስገቡ።' : 'Add an event, date and source you want to consider.'} />
        <Label muted size={11}>{am ? 'የተረጋገጠ ወቅታዊ ዜና አልተካተተም። ማስታወሻዎችዎ እንደ ተረጋገጠ መረጃ አይወሰዱም።' : 'No verified current news is attached. Your notes are treated as unverified context.'}</Label>
        {image && connectedPhotoAccess && status && <>
          <Label size={13} muted>{am ? 'ይህ የOpenAI ግምገማ ከግል የChatGPT ውይይትዎ የተለየ ነው።' : 'OpenAI can review this chart separately from your personal ChatGPT conversations. The manual prompt below does not use this service.'}</Label>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!consent, disabled: busy }} disabled={busy} onPress={toggleConsent} style={{ minHeight: 48, flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name={consent ? 'checkbox' : 'square-outline'} color="#216BEB" /><Label size={13} style={{ flex: 1 }}>{am ? 'ይህን ገበታ፣ የመረጥኩትን ገበያ፣ የጊዜ ክፍለ ጊዜ፣ የጥናት ዘዴና ማስታወሻዎቼን ለአንድ ግምገማ ወደ OpenAI ለመላክ ተስማምቻለሁ። የግል መረጃዬን አስወግጃለሁ።' : 'I agree to send this chart, selected market, timeframe, study method and notes to OpenAI for one review. I have removed personal information.'}</Label></Pressable>
          <Label muted size={12}>{am ? `PipWise ፎቶውን ወይም መልሱን በመረጃ ቋቱ ውስጥ አያስቀምጥም። የOpenAI ደንቦች ይሠራሉ። ለምስልና ለግብይት ግምገማ በወር (UTC) እስከ ${status.monthlyLimit} ሙከራዎች ይፈቀዳሉ። ያልተሳኩ ሙከራዎችም ይቆጠራሉ።` : `PipWise does not store the photo or AI reply in its database. OpenAI’s processing terms apply. Photo and trade reviews share a limit of ${status.monthlyLimit} attempts per account per UTC month, subject to shared capacity. Failed AI attempts also count.`}</Label>
        </>}
        {!!error && <ErrorState message={error} />}
        {(!image || connectedPhotoAccess) && <AppButton label={image ? (am ? 'ምስሉን ለግምገማ ይላኩ' : 'Request connected photo review') : (am ? 'የሻማ ፋይል ይመርምሩ · ነጻ' : 'Analyze candle file · free')} icon="sparkles-outline" disabled={picking || (image ? !consent : !text.trim())} busy={busy} onPress={() => { void analyze(); }} />}
        {busy && <AppButton label={am ? 'ግምገማውን ያቁሙ' : 'Cancel review'} variant="ghost" onPress={cancelReview} />}
      </GlassCard>
      <GlassCard>
        <Badge>{am ? 'የግል የChatGPT ውይይትዎ' : 'YOUR OWN CHATGPT CONVERSATION'}</Badge>
        <Label bold size={20}>{am ? 'ይህን ጥናት ወደ ChatGPT ያስተላልፉ' : 'Take this study to ChatGPT'}</Label>
        <Label muted size={12}>{am ? 'PipWise የChatGPT ውይይቶችዎን ማየት ወይም ChatGPTን በስተጀርባ ማስኬድ አይችልም። መግቢያው፣ ፋይል መላክና የአጠቃቀም ገደቦች በእርስዎ መለያ ይወሰናሉ።' : 'PipWise cannot access your ChatGPT conversations or run ChatGPT in the background. ChatGPT sign-in, uploads and usage limits depend on your own account.'}</Label>
        <Label size={12}>{am ? '1. ጥያቄውን ያዘጋጁ። ከዚያ ጽሑፉን ያጋሩ ወይም መርጠው ይቅዱ።' : '1. Prepare the prompt, then share its text or select and copy it below.'}</Label>
        <Label size={12}>{am ? '2. ChatGPTን ከፍተው ጥያቄውን ይለጥፉ። ካስፈለገ ምስሉን ወይም የሻማ ፋይሉን በራስዎ ያያይዙ።' : '2. Open ChatGPT and paste the prompt. Attach your chart photo or original candle file yourself if needed.'}</Label>
        <Label muted size={11}>{am ? 'ጽሑፉ የመረጡትን ገበያ፣ የጊዜ ክፍል፣ ዘዴና ማስታወሻዎች ይዟል። ፋይል ከመረመሩ ውጤቱንና እስከ 60 የተጠናቀቁ ሻማዎችን ይጨምራል። ከማጋራትዎ በፊት ያንብቡት። ChatGPTን መክፈት ብቻ ጽሑፍ ወይም ምስል አይልክም።' : 'The text includes your selected market, timeframe, method and notes. After a file study, it also includes the local report and up to 60 completed candles. Review it before sharing. Opening ChatGPT sends no prompt or image.'}</Label>
        <AppButton label={handoff ? (am ? 'የChatGPT ጥያቄውን አድስ' : 'Refresh ChatGPT prompt') : (am ? 'የChatGPT ጥያቄ አዘጋጅ' : 'Prepare ChatGPT prompt')} icon="document-text-outline" variant="secondary" disabled={picking || busy || sharing} onPress={prepareHandoff} />
        {handoff && <>
          <AppButton label={am ? 'የጥያቄውን ጽሑፍ አጋራ' : 'Share text prompt'} icon="share-outline" busy={sharing} onPress={() => { void shareHandoff(); }} />
          <ScrollView nestedScrollEnabled style={{ maxHeight: layout.compactHeight ? fitChartHeight(Math.max(100, layout.usableHeight - 140), 180, 100) : 240 }} contentContainerStyle={{ padding: 12, backgroundColor: '#EEF2F7', borderRadius: 12 }}><Text selectable accessibilityLabel="ChatGPT study prompt" style={{ color: '#152238', fontSize: 12, lineHeight: 19 }}>{handoff.prompt}</Text></ScrollView>
          {!!handoff.notice && <Label muted size={12}>{handoff.notice}</Label>}
        </>}
        <AppButton label={am ? 'ChatGPTን ክፈት' : 'Open ChatGPT'} icon="open-outline" variant="ghost" onPress={() => { void openChatGPT(); }} />
      </GlassCard>
      {report && <>
        <GlassCard><Badge>{am ? 'የፋይል ጥናት · በደንቦች የተመሠረተ' : 'FILE STUDY · RULES BASED'}</Badge><Label size={22} bold>{report.title}</Label><Label muted size={11}>{report.source} · {report.candlesUsed} completed candles · through {new Date(report.lastClosedAt).toLocaleString()}</Label><TradingChart asset={assets.find(asset => asset.symbol === symbol)!} plotHeight={layout.compactHeight ? fitChartHeight(Math.max(100, layout.usableHeight - 140), 260, 140) : undefined} external={{ candles: studyCandles(candles, timeframe, report), timeframe, sample: example, loading: false, error: '', onRetry: () => {} }} />{report.observations.map(value => <Label key={value}>{value}</Label>)}</GlassCard>
        <GlassCard><Label size={20} bold>{am ? 'የሚመረመሩ የዋጋ ደረጃዎች' : 'Levels to study'}</Label>{report.levels.map((level, i) => <Row key={`${level.label}-${i}`}><Label size={12} muted style={{ flex: 1 }}>{level.label}</Label><Label bold>{format(level.price)}</Label></Row>)}</GlassCard>
        <GlassCard><Label size={20} bold>{am ? 'ሊከሰቱ የሚችሉ ሁኔታዎች' : 'Conditional scenarios'}</Label>{report.scenarios.map(value => <Label key={value}>{value}</Label>)}</GlassCard>
        <GlassCard><Label bold>{am ? 'የዚህ ግምገማ ገደቦች' : 'What this review cannot tell you'}</Label>{report.limitations.map(value => <Label key={value} muted size={12}>{value}</Label>)}</GlassCard>
      </>}
      {photoReport && accountId && <GlassCard>
        <Badge>{am ? 'የAI ትርጓሜ · ዝርዝሩን ያረጋግጡ' : 'AI INTERPRETATION · VERIFY THE DETAILS'}</Badge>
        <Label muted size={11}>{photoReport.source} · {new Date(photoReport.generatedAt).toLocaleString()}</Label>
        <Label>{photoReport.review}</Label>
        <CoachReport key={photoReport.generatedAt} accountId={accountId} surface="Chart photo" />
      </GlassCard>}
      <Label muted size={11}>{am ? 'ለትምህርት ብቻ። የገበታ ቅርጾችና የAI ትርጓሜዎች የወደፊት ዋጋን ወይም ትርፍን አያረጋግጡም። በልምምድ ገንዘብ ይሞክሩ።' : 'Educational practice only. Chart patterns and AI interpretations do not reliably predict future prices or guarantee returns. Review the assumptions and use virtual funds to test your ideas.'}</Label>
    </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
