import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useNativeGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MarketBadge } from '../../components/MarketBadge';
import { LiveMarkets } from '../../components/LiveMarkets';
import { OrderBottomSheet } from '../../components/OrderBottomSheet';
import { TradingChart } from '../../components/TradingChart';
import {
  AppButton, AppInput, ErrorState, Icon, Label, Row, Sheet,
  TradeSurface, TradeTopBar, TradeAssetTile, TradeSparkline, TradeHeroQuote,
  TradeChartCard, TradeActionButton, TradeSkeleton,
} from '../../components/design';
import { lightHaptic } from '../../lib/haptics';
import { useDemoMarket } from '../../lib/demoMarketProvider';
import { Asset, assets, money } from '../../lib/market';
import { marketVisual } from '../../lib/marketVisuals';
import { marketTimeframes, MarketTimeframe, timeframeMilliseconds } from '../../lib/marketTypes';
import { navigationLayout, tabBarClearance } from '../../lib/navigation';
import { Direction, summary } from '../../lib/simulator';
import { ThemeSurface } from '../../lib/theme';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { useWorkspace } from '../../lib/workspace';
import { useUiPreferences } from '../../lib/uiPreferences';
import { useTradingWindow } from '../../lib/useTradingWindow';
import { tradingLayout } from '../../lib/tradingLayout';
import { startingTask, suggestedMarket } from '../../lib/walkthrough';
import { tradeChrome } from '../../lib/tradeChrome';

const displayOrder = ['EUR/USD', 'BTC/USD', 'USD/JPY', 'WTI/USD', 'GBP/USD', 'XAU/USD', 'SPX/USD'];
const markets = displayOrder.map(symbol => assets.find(asset => asset.symbol === symbol)!);
const namesAm: Record<string, string> = {
  'EUR/USD': 'ዩሮ', 'GBP/USD': 'የብሪታንያ ፓውንድ', 'USD/JPY': 'ዶላር / የጃፓን የን',
  'BTC/USD': 'ቢትኮይን', 'WTI/USD': 'ድፍድፍ ዘይት', 'XAU/USD': 'ወርቅ', 'SPX/USD': 'S&P 500',
};

export default function Trade() {
  const { mode, symbol } = useLocalSearchParams<{ mode?: string; symbol?: string }>();
  return <ThemeSurface tone={mode === 'markets' ? 'dark' : 'light'}>{mode === 'markets'
    ? <LiveMarkets embedded initialSymbol={symbol} onPractice={selected => router.setParams({ mode: 'sample', symbol: selected })} />
    : <TradeWorkspace key={symbol ?? 'default'} initialSymbol={symbol} />}</ThemeSurface>;
}

function TradeWorkspace({ initialSymbol }: { initialSymbol?: string }) {
  const { loaded, wallet, storageError, favorites, toggle, preferences, lastSymbol, dismissedGuide, update, language } = useWorkspace();
  const { market, quotes, paused, setPaused, ready, storageError: demoStorageError } = useDemoMarket({ active: true });
  const requested = markets.find(item => item.symbol === initialSymbol)?.symbol;
  // Once mounted, the chart and its order draft own their selection. A preference
  // edit or tutorial on another screen must not silently replace that market.
  const [picked, setSelectedSymbol] = useState(() => requested ?? (loaded ? suggestedMarket(preferences, lastSymbol) : undefined));
  const selectedSymbol = picked ?? suggestedMarket(preferences, lastSymbol);
  const suggested = startingTask(preferences);
  const showGuide = loaded && !!preferences?.experience && !dismissedGuide && !wallet.positions.length && !wallet.history.length;
  // When hydration finishes, capture the saved market before committing the chart.
  if (loaded && !picked) setSelectedSymbol(selectedSymbol);
  const appliedRequest = useRef(false);
  useEffect(() => {
    if (loaded && requested && !appliedRequest.current) {
      appliedRequest.current = true;
      if (requested !== lastSymbol) update({ lastSymbol: requested });
    }
  }, [loaded, requested, lastSymbol, update]);
  const [timeframe, setTimeframe] = useState<MarketTimeframe>('1m');
  const [marketList, setMarketList] = useState<'all' | 'watchlist'>('all');
  const [direction, setDirection] = useState<Direction | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [marketInfo, setMarketInfo] = useState(false);
  const [search, setSearch] = useState('');
  const { width, height, fontScale, landscape, keyboardVisible, onInputFocus, onInputBlur } = useTradingWindow();
  const focused = useIsFocused();
  const { immersive } = useUiPreferences();
  const [fullScreen, setFullScreen] = useState(false);
  const [bodySize, setBodySize] = useState({ width, height: Math.max(120, height - 100) });
  const [panelHeight, setPanelHeight] = useState(500);
  // Keep the chart and the page in one gesture tree so a second finger can
  // start a pinch even if the first finger has already started scrolling.
  const pageScrollEnabled = useSharedValue(true);
  const pageScrollGesture = useNativeGesture({ enabled: pageScrollEnabled });
  const mainScroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const orderScroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const orderPaneTop = useRef(0);
  const orderFormTop = useRef(0);
  const orderContentTop = useRef(0);
  const focusedField = useRef<number | null>(null);
  const scrollOffset = useRef(0);
  const panelScrollOffset = useRef(0);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const marketRail = useRef<React.ElementRef<typeof ScrollView>>(null);
  const asset = market.getAsset(selectedSymbol);
  const series = market.getSeries(selectedSymbol, timeframe);
  const lastBar = series.candles.at(-1);
  const remaining = lastBar ? (lastBar.time + timeframeMilliseconds[timeframe] - series.asOf) / 1000 : 0;
  const toggleClock = () => { lightHaptic(); setPaused(!paused); };
  const clockAction = language === 'am' ? (paused ? 'የልምምድ ገበያውን አስቀጥል' : 'የልምምድ ገበያውን አቁም') : (paused ? 'Resume simulated market' : 'Pause simulated market');
  const levels = market.getLevels(selectedSymbol, timeframe);
  const equity = summary(wallet, quotes).equity;
  const equityText = equity === null ? (language === 'am' ? 'ዋጋ አልተገኘም' : 'Price unavailable') : money(equity);
  const wide = width > navigationLayout.wideBreakpoint;
  const bottomSpace = fullScreen ? insets.bottom + 8 : keyboardVisible ? 8 : wide ? insets.bottom + 12 : tabBarClearance(insets.bottom, landscape) + 8;
  const paneHeight = Math.max(80, bodySize.height - bottomSpace);
  const layout = tradingLayout({ width: fullScreen ? bodySize.width : Math.min(1600, bodySize.width), height: paneHeight, insets: { top: 0, bottom: 0, left: 0, right: 0 }, landscape, fontScale, fullScreen });
  const scrollToOrder = (offset: number | null) => {
    // The market picker and other tabs also open the keyboard.
    if (!focused || marketInfo || fullScreen || offset === null) return;
    const fieldTop = orderContentTop.current + orderFormTop.current + offset;
    if (landscape) orderScroll.current?.scrollTo({ y: Math.max(0, fieldTop - 12), animated: false });
    else mainScroll.current?.scrollTo({ y: Math.max(0, orderPaneTop.current + fieldTop - 12), animated: false });
  };
  const scrollToField = (showStep = false) => {
    if (showStep && focused && !marketInfo && !fullScreen) {
      focusedField.current = null;
      Keyboard.dismiss();
      scrollToOrder(0);
    } else if (!showStep) {
      scrollToOrder(focusedField.current);
    }
  };
  const scrollToFieldRef = useRef(scrollToField);
  useEffect(() => { scrollToFieldRef.current = scrollToField; });
  useEffect(() => {
    tradeChrome.configure(focused, immersive, fullScreen, detailsOpen || marketInfo || keyboardVisible);
  }, [focused, immersive, fullScreen, detailsOpen, marketInfo, keyboardVisible]);
  useEffect(() => () => tradeChrome.release(), []);
  useEffect(() => { if (keyboardVisible) scrollToFieldRef.current(); }, [keyboardVisible, bodySize.height, landscape]);
  useEffect(() => {
    if (!focused || !fullScreen || Platform.OS === 'web') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setFullScreen(false); return true; });
    return () => back.remove();
  }, [focused, fullScreen]);
  const watchlist = markets.filter(item => favorites.includes(item.symbol));
  const visibleMarkets = marketList === 'watchlist' ? watchlist : markets;
  const formatQuote = (item: Asset) => `${item.symbol === 'USD/JPY' ? '¥' : '$'}${item.price.toLocaleString('en-US', { minimumFractionDigits: item.precision, maximumFractionDigits: item.precision })}`;
  const selectMarket = (next: Asset) => {
    if (savingOrder) return;
    if (next.symbol !== asset.symbol) {
      lightHaptic();
      setSelectedSymbol(next.symbol);
      setDirection(null);
    }
    if (next.symbol !== lastSymbol) update({ lastSymbol: next.symbol });
    const index = visibleMarkets.findIndex(item => item.symbol === next.symbol);
    marketRail.current?.scrollTo({ x: Math.max(0, index * 160 - 152), animated: reducedMotion === false });
  };
  const changeMarketList = (next: 'all' | 'watchlist') => {
    setMarketList(next);
    marketRail.current?.scrollTo({ x: 0, animated: reducedMotion === false });
  };
  const openSelector = () => {
    focusedField.current = null;
    Keyboard.dismiss();
    setSearch('');
    setDetailsOpen(false);
    setMarketInfo(true);
  };
  const query = search.trim().toLowerCase();
  const pairQuery = query.replace(/[\s/_.-]/g, '');
  const matches = marketInfo ? visibleMarkets.filter(item =>
    item.name.toLowerCase().includes(query) || marketVisual(item).label.toLowerCase().includes(query) ||
    namesAm[item.symbol]?.toLowerCase().includes(query) ||
    item.symbol.toLowerCase().includes(query) ||
    (pairQuery.length > 0 && item.symbol.toLowerCase().replace('/', '').includes(pairQuery))
  ) : [];

  const openPortfolio = () => router.push('/portfolio');
  const am = language === 'am';
  const marketName = (item: Asset) => am && namesAm[item.symbol] ? namesAm[item.symbol] : marketVisual(item).label;
  const nextStep = suggested === 'learn'
    ? { label: am ? 'ትምህርቶችን ይክፈቱ' : 'Open my lessons', route: '/(tabs)/learn' as const }
    : suggested === 'analyse'
      ? { label: am ? 'ገበታ ማንበብ ይለማመዱ' : 'Practice reading a chart', route: { pathname: '/(tabs)/analyse', params: { open: 'charts' } } as const }
      : suggested === 'guide'
        ? { label: am ? `በ${asset.symbol} ደረጃ በደረጃ ይለማመዱ` : `Try ${asset.symbol} step by step`, route: '/walkthrough' as const }
        : { label: am ? 'ግብይትን መልሰው ይለማመዱ' : 'Try a market replay', route: '/replay' as const };
  const guidance = showGuide && <Row style={{ paddingHorizontal: 16, gap: 4 }}>
    <View style={{ flex: 1 }}>
      <AppButton compact label={nextStep.label} onPress={() => router.push(nextStep.route)} />
    </View>
    <AppButton compact variant="ghost" label={am ? 'ይዝለሉ' : 'Skip'} onPress={() => update({ dismissedGuide: true })} />
  </Row>;
  const marketTiles = visibleMarkets.length ? <ScrollView ref={marketRail} horizontal snapToInterval={160} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {visibleMarkets.map(item => {
          const current = market.getAsset(item.symbol);
          const selected = current.symbol === asset.symbol;
          return <TradeAssetTile key={item.symbol} selected={selected}>
            <Pressable accessibilityRole="tab" disabled={savingOrder} accessibilityLabel={`${item.symbol}, ${marketName(item)}`} accessibilityState={{ selected }} aria-selected={selected} onPress={() => selectMarket(item)} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, minHeight: 66, justifyContent: 'center', gap: 4, opacity: pressed ? 0.65 : 1 })}>
              <Label bold={selected} size={14}>{selected ? '✓ ' : ''}{item.symbol}</Label>
              <Row style={{ gap: 4 }}><Label size={11} style={{ flex: 1 }}>{formatQuote(current)}</Label><TradeSparkline candles={market.getSeries(item.symbol, '1m').candles} positive={current.change >= 0} /></Row>
            </Pressable>
          </TradeAssetTile>;
        })}
      </ScrollView> : <View style={{ paddingHorizontal: 16, gap: 8 }}><Label bold>{am ? 'ምንም ገበያ አልተቀመጠም' : 'Your watchlist is empty'}</Label><Label muted size={12}>{am ? 'ገበያ ለማስቀመጥ ኮከቡን ይንኩ።' : 'Tap the star beside a market to save it.'}</Label><AppButton label={am ? 'ሁሉንም ገበያዎች ይመልከቱ' : 'Browse all markets'} variant="secondary" onPress={() => changeMarketList('all')} /></View>;
  const marketHeader = <>
    {landscape && <TradeTopBar am={am} onPortfolio={openPortfolio} topInset={0} equity={equityText} onInfo={() => setDetailsOpen(true)} />}
    {guidance}
    <Row style={{ paddingHorizontal: 16, paddingVertical: 4, flexWrap: 'wrap', rowGap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={am ? `ገበያ ይምረጡ፣ ${asset.symbol}` : `Choose market, ${asset.symbol}`}
        disabled={savingOrder} onPress={openSelector} style={({ pressed }) => ({ flexShrink: 1, minHeight: 48, justifyContent: 'center', gap: 2, opacity: pressed ? 0.65 : 1 })}>
        <Row style={{ justifyContent: 'flex-start', gap: 6 }}>
          <Label bold size={18}>{asset.symbol}</Label>
          <Icon name="chevron-down" size={16} />
        </Row>
        <Label muted size={11}>{am ? 'የልምምድ ገንዘብና ዋጋ' : width < 390 || fontScale > 1.1 || landscape ? 'Simulated prices' : 'Practice money · Simulated prices'}</Label>
      </Pressable>
      <TradeHeroQuote am={am} asset={asset} quote={formatQuote(asset)} paused={paused} compact />
    </Row>
    {landscape && marketTiles}
  </>;

  return <TradeSurface onTouchStart={() => tradeChrome.reveal()} style={{ paddingLeft: insets.left, paddingRight: insets.right, paddingTop: fullScreen || landscape ? insets.top : 0 }}>
    <View style={{ display: fullScreen || landscape ? 'none' : 'flex' }}>{!fullScreen && !landscape && <TradeTopBar am={am} onPortfolio={openPortfolio} topInset={insets.top} equity={loaded && ready ? equityText : '—'} onInfo={() => setDetailsOpen(true)} />}</View>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flex: 1, paddingBottom: bottomSpace }} onLayout={event => { const next = event.nativeEvent.layout; setBodySize(previous => previous.width === next.width && previous.height === next.height ? previous : { width: next.width, height: next.height }); }}>
        {!loaded || !ready ? <TradeSkeleton /> : <GestureHandlerRootView style={{ flex: 1 }}>
          <GestureDetector gesture={pageScrollGesture} touchAction="auto">
            <ScrollView ref={mainScroll} style={{ flex: 1, minHeight: 0 }} scrollEnabled={!landscape && !fullScreen} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} automaticallyAdjustKeyboardInsets={false} showsVerticalScrollIndicator={false} scrollEventThrottle={32} onScroll={event => {
              const next = event.nativeEvent.contentOffset.y;
              if (next > scrollOffset.current + 6) tradeChrome.hide(); else if (next < scrollOffset.current - 6) tradeChrome.reveal();
              scrollOffset.current = next;
            }} contentContainerStyle={{ width: '100%', maxWidth: fullScreen ? undefined : 1600, alignSelf: 'center', flexDirection: landscape || fullScreen ? 'row' : 'column', height: landscape || fullScreen ? paneHeight : undefined, paddingTop: fullScreen ? 0 : 8, paddingBottom: landscape || fullScreen ? 0 : 16 }}>
              <View style={{ width: fullScreen ? '100%' : landscape ? layout.chartWidth : '100%', height: landscape || fullScreen ? '100%' : undefined }}>
                <View style={{ display: landscape || fullScreen ? 'none' : 'flex', gap: 6 }}>{!landscape && !fullScreen && marketHeader}</View>
                <TradeChartCard style={landscape || fullScreen ? { flex: 1, marginHorizontal: fullScreen ? 0 : 8, padding: fullScreen ? 8 : 12, borderRadius: fullScreen ? 0 : 24 } : undefined}>
                  <TradingChart key={`${asset.symbol}-${timeframe}`} asset={asset} presentation="trade" referenceUI language={language}
                    parentScroll={{ gesture: pageScrollGesture, enabled: pageScrollEnabled }}
                    fullScreen={fullScreen} onFullScreenChange={next => { if (next) Keyboard.dismiss(); tradeChrome.reveal(); setFullScreen(next); }} fill={landscape || fullScreen} fillHeight={fullScreen ? paneHeight - 18 : landscape ? paneHeight - 26 : undefined} plotHeight={wide ? 380 : Math.max(192, Math.min(336, height - 576))} external={{ candles: series.candles, timeframe, loading: false, error: '', sample: true, moving: true, clock: { paused, remaining, toggle: toggleClock }, onRetry: () => {}, onTimeframeChange: next => { if (marketTimeframes.includes(next as MarketTimeframe)) setTimeframe(next as MarketTimeframe); } }} keyLevels={levels} />
                </TradeChartCard>
                {!landscape && !fullScreen && <View style={{ paddingVertical: 12 }}>{marketTiles}</View>}
              </View>
              <View onLayout={event => { orderPaneTop.current = event.nativeEvent.layout.y; }} style={{ display: fullScreen ? 'none' : 'flex', width: landscape ? layout.panelWidth : '100%', height: landscape ? '100%' : panelHeight }}>
                <ScrollView ref={orderScroll} nestedScrollEnabled scrollEnabled={landscape} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={false} keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'} showsVerticalScrollIndicator={landscape} scrollEventThrottle={32} onScroll={event => {
                  const next = event.nativeEvent.contentOffset.y;
                  if (next > panelScrollOffset.current + 6) tradeChrome.hide(); else if (next < panelScrollOffset.current - 6) tradeChrome.reveal();
                  panelScrollOffset.current = next;
                }} onContentSizeChange={(_width, next) => { if (next > 0) setPanelHeight(previous => Math.abs(previous - next) > 1 ? next : previous); }} contentContainerStyle={{ gap: 16, paddingBottom: 24 }}>
                  <View style={{ display: landscape ? 'flex' : 'none' }}>{landscape && marketHeader}</View>
                  <View onLayout={event => { orderContentTop.current = event.nativeEvent.layout.y; }} style={{ paddingHorizontal: landscape ? 12 : 16, gap: 16 }}>
                    {storageError ? <ErrorState message={storageError} /> : null}
                    {demoStorageError ? <ErrorState message={demoStorageError} /> : null}
                    <Row style={{ gap: 8 }}><TradeActionButton am={am} disabled={savingOrder} direction="sell" selected={direction === 'sell'} onPress={() => { lightHaptic(); setDirection('sell'); }} /><TradeActionButton am={am} disabled={savingOrder} direction="buy" selected={direction !== 'sell'} onPress={() => { lightHaptic(); setDirection('buy'); }} /></Row>
                    <View onLayout={event => { orderFormTop.current = event.nativeEvent.layout.y; }}>
                      <OrderBottomSheet key={asset.symbol} active={focused} onSaving={setSavingOrder} onStepChange={() => scrollToFieldRef.current(true)}
                        onPortfolio={openPortfolio} embedded asset={asset} direction={direction ?? 'buy'} onClose={() => setDirection(null)}
                        onInputFocus={offset => { focusedField.current = offset; onInputFocus(); scrollToFieldRef.current(); }}
                        onInputBlur={() => { focusedField.current = null; onInputBlur(); }} />
                    </View>
                  </View>
                </ScrollView>
              </View>
            </ScrollView>
          </GestureDetector>
        </GestureHandlerRootView>}
      </View>
    </KeyboardAvoidingView>
    <Sheet visible={detailsOpen} closeLabel={am ? 'ዝጋ' : undefined} title={am ? 'ስለ ልምምዱ' : 'Practice details'} onClose={() => setDetailsOpen(false)}>
      <Label bold size={18}>{am ? 'ተለዋዋጭ የልምምድ ዋጋዎች' : 'Moving simulated prices'}</Label>
      <Label muted size={13}>{am
        ? 'የሰባቱ ገበያዎች ዋጋ በየሰከንዱ ይቀየራል። ገበታውና ትዕዛዞች ተመሳሳይ የልምምድ ዋጋ ይጠቀማሉ። መተግበሪያውን ሲተዉ ሰዓቱና ዋጋዎቹ ይቆማሉ። ክፍት የውድድር ግብይት ከሌለ ከልምምድ ገጾች ሲወጡም ይቆማሉ።'
        : "SIMULATED · No live market feed. Seven simulated markets update once a second. Quotes, candles and virtual orders use the same price source. The demo pauses in the background and when you leave demo screens unless a virtual challenge has open positions in the foreground. Its clock freezes too. There are no invented candles while away."}</Label>
      <AppButton label={am ? 'ገበያዎችና የክትትል ዝርዝር' : 'Markets and watchlist'} disabled={savingOrder} icon="search-outline" variant="secondary" onPress={openSelector} />
      <Pressable accessibilityRole="button" accessibilityLabel={clockAction} onPress={toggleClock} style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.65 : 1 })}><Icon name={paused ? 'play' : 'pause'} /><Label bold style={{ flex: 1 }}>{clockAction}</Label></Pressable>
      <AppButton label={am ? 'የመጀመሪያ ግብይት መመሪያ' : 'Guided first trade'} variant="secondary" onPress={() => { setDetailsOpen(false); router.push('/walkthrough'); }} />
      {!!wallet.history.length && <AppButton label={am ? 'ሳምንታዊ ግምገማና ማስታወሻ' : 'Weekly review and journal'} variant="secondary" onPress={() => {
        setDetailsOpen(false);
        router.push({ pathname: '/portfolio', params: { section: 'journal' } });
      }} />}
      <AppButton label={am ? 'የልምምድ ውድድር · እውነተኛ ገንዘብ የለውም' : 'Virtual challenge · No real funding'} variant="secondary" onPress={() => { setDetailsOpen(false); router.push('/virtual-challenge'); }} />
      <AppButton label={am ? 'ግቦችን ይቀይሩ' : 'Change goals'} variant="secondary" onPress={() => { setDetailsOpen(false); router.push('/settings'); }} />
      <AppButton label={am ? 'ዋጋው ጨመረ። አተረፍኩ?' : 'Price went up. Did I profit?'} variant="secondary" onPress={() => {
        setDetailsOpen(false);
        router.push({ pathname: '/puzzle', params: { code: 'PW21' } });
      }} />
      <Label bold>{am ? 'ገበታውን እንዴት ማንበብ ይቻላል?' : 'Reading this chart'}</Label>
      <Label muted size={13}>{am
        ? 'በሁለት ጣቶች ወይም በ− እና + ያጉሉ ወይም ያሳንሱ። የቀድሞ ዋጋዎችን ለማየት ወደ ጎን ይጎትቱ። ዋጋ ለመመርመር ተጭነው ይያዙ። ገበታውን ወደ ላይና ታች ለማንቀሳቀስ «አንቀሳቅስ» ይጫኑ። ገጹን መልሰው ለማሸብለል «ጨርስ» ይጫኑ። መቶኛው ከመነሻው ዋጋ ያለውን ልዩነት ያሳያል።'
        : "Pinch or use − and + to zoom. Drag sideways to see older candles or hold to inspect a price. Tap Move to drag the chart vertically, then Done to scroll the page again. Use Reset to restore the chart or Latest to return to the newest price. Chart tools can show levels or a moving average. The percentage compares this market with its initial simulated price."}</Label>
      <Label muted size={13}>{am
        ? 'ሰዓቱ እስከሚቀጥለው ሻማ ያለውን ጊዜ ያሳያል። አማካዩ የመጨረሻዎቹን 7 የመዝጊያ ዋጋዎች ይጠቀማል። የድጋፍና የተቃውሞ ደረጃዎች ከባለፉት 20 ሻማዎች፣ መሀል ነጥቡ ከቀደመው ሻማ ይሰላሉ። እነዚህ ትንበያዎች አይደሉም። የሻማዎቹ መክፈቻ ሰዓት በUTC ይታያል።'
        : "The timer counts down to the next simulated candle. The 7-period moving average smooths closing prices. Support and resistance use the previous 20 completed bars. The pivot uses the previous bar. These references exclude the forming candle and are not forecasts. Candle timestamps are UTC opening times; daily bars use a UTC date anchor."}</Label>
      <Label bold>{am ? 'የልምምድ ትዕዛዞች' : 'Virtual orders'}</Label>
      <Label muted size={13}>{am
        ? 'ሙሉው የግብይቱ መጠን በ1:1 ይያዛል። ሲከፍቱና ሲዘጉ በየጊዜው 0.02% የልምምድ ክፍያ ይከፍላሉ። የኪሳራና ትርፍ ግቦች ለማስታወሻ ብቻ ናቸው። ግብይቱን በፖርትፎሊዮ ውስጥ እርስዎ ይዝጉት። ትዕዛዝዎን ሲመረምሩ ዋጋው ሊለወጥ ይችላል።'
        : "Orders reserve full collateral at 1:1, with no leverage or spread. Entry and closing each incur a 0.02% simulated fee. Stop-loss and take-profit levels are saved practice targets, not automatic exits. Close positions manually in Portfolio. Prices can move during order review."}</Label>
      <AppButton label={am ? 'ፖርትፎሊዮና የግብይት ታሪክ' : 'Portfolio and trade history'} icon="wallet-outline" variant="secondary" onPress={() => { setDetailsOpen(false); openPortfolio(); }} />
      <AppButton label={am ? 'ሙሉ የግብይት ማስጠንቀቂያ' : 'Full trading disclaimer'} icon="information-circle-outline" variant="secondary" onPress={() => { setDetailsOpen(false); router.push('/disclaimer'); }} />
    </Sheet>
    <Sheet visible={marketInfo} stableHeight closeLabel={am ? 'ዝጋ' : undefined} title={am ? 'ገበያዎችና የክትትል ዝርዝር' : 'Markets and watchlist'} onClose={() => setMarketInfo(false)}>
      <AppInput label={am ? 'ገበያ ይፈልጉ' : 'Find a market'} autoCorrect={false} autoCapitalize="none" returnKeyType="search" value={search} onChangeText={setSearch} placeholder={am ? 'ቢትኮይን፣ ወርቅ ወይም EUR/USD' : 'Try Bitcoin, gold or EUR/USD'} />
      <Row style={{ gap: 8, flexWrap: 'wrap' }}>{(['all', 'watchlist'] as const).map(value => <AppButton key={value} compact label={value === 'all' ? (am ? 'ሁሉም' : 'All markets') : `${am ? 'የምከታተላቸው' : 'Watchlist'} (${watchlist.length})`} variant={marketList === value ? 'primary' : 'secondary'} onPress={() => changeMarketList(value)} />)}</Row>
      {matches.map(item => <View key={item.symbol} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: item.symbol === asset.symbol }} accessibilityLabel={am ? `${item.symbol} ይምረጡ` : `Select ${item.symbol}`} onPress={() => { Keyboard.dismiss(); selectMarket(item); setMarketInfo(false); }} style={({ pressed }) => ({ flex: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 16, opacity: pressed ? 0.65 : 1 })}><MarketBadge asset={item} size={32} paired /><View style={{ flex: 1 }}><Label bold>{item.symbol}</Label><Label muted size={12}>{marketName(item)}</Label>{item.symbol === asset.symbol && <Label bold size={12} color="#18754D">{am ? '✓ የተመረጠ' : '✓ Selected'}</Label>}</View></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={am ? `${item.symbol} ${favorites.includes(item.symbol) ? 'ከዝርዝር ያስወግዱ' : 'ወደ ዝርዝር ያክሉ'}` : `${favorites.includes(item.symbol) ? 'Remove' : 'Add'} ${item.symbol} ${favorites.includes(item.symbol) ? 'from' : 'to'} watchlist`} accessibilityState={{ selected: favorites.includes(item.symbol) }} onPress={() => toggle('favorites', item.symbol)} style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}><Icon name={favorites.includes(item.symbol) ? 'star' : 'star-outline'} /></Pressable>
      </View>)}
      {!matches.length && <Label muted>{am ? 'ተዛማጅ ገበያ አልተገኘም። ሌላ ስም ይሞክሩ ወይም ሁሉም የሚለውን ይምረጡ።' : marketList === 'watchlist' && !watchlist.length ? 'Choose All markets and tap a star to start your watchlist.' : 'No matching markets. Try another name or choose All markets.'}</Label>}
    </Sheet>
  </TradeSurface>;
}
