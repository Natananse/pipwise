import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { AppButton, AppInput, Icon, IconButton, Label, Sheet } from '../components/design';
import { ReferenceCard, ReferenceScreen, referenceColors as c } from '../components/reference';
import { useBackupActions } from '../lib/backupBoundary';
import { cloudEnabled, inspectBackup } from '../lib/backupTransport';
import { createRecoveryKey, exportDemo, importDemo, validKey } from '../lib/demoBackup';
import { demoMarket } from '../lib/demoMarket';
import { useDemoMarketStatus } from '../lib/demoMarketProvider';
import { useLearnerRecord } from '../lib/learnerRecords';
import { coursePath } from '../lib/lessonAttempts';
import { useLessonProgress } from '../lib/lessonProgress';
import { emptyPractice, validPractice } from '../lib/practiceLog';
import { snapshotOf, type Backup, type ProgressSnapshot } from '../lib/progressSync';
import { useSession } from '../lib/session';
import { useWorkspace } from '../lib/workspace';

const messages: Record<string, [string, string]> = {
  SYNCED: ['Your account and this phone are up to date.', 'የመለያዎና የስልክዎ መረጃ ተመሳስሏል።'],
  DELETED: ['Cloud copy deleted. Your phone still has your progress.', 'የደመና ቅጂው ተሰርዟል። በስልክዎ ላይ ያለው ሂደት አልተሰረዘም።'],
  RESTORED: ['Practice restored. Check your progress and wallet.', 'ልምምድዎ ተመልሷል። ሂደትዎንና የልምምድ ሂሳብዎን ያረጋግጡ።'],
  CHANGED: ['Another device changed the backup. Check the latest copy and try again.', 'ሌላ መሣሪያ ምትኬውን ቀይሯል። አዲሱን ቅጂ ያረጋግጡና ይድገሙ።'],
  REAUTH: ['Sign in again before trying to sync.', 'ለማመሳሰል እንደገና ይግቡ።'],
  REFLECTION_CONFLICT: ['The two copies have different answers to the same reflection. Both are unchanged. Save both answers separately before choosing which copy to keep.', 'በሁለቱ ቅጂዎች ውስጥ ለአንድ የማሰላሰያ ጥያቄ የተለያዩ መልሶች አሉ። ሁለቱም አልተቀየሩም። የሚያስቀሩትን ቅጂ ከመምረጥዎ በፊት ሁለቱንም መልሶች ለየብቻ ያስቀምጡ።'],
  INVALID_PROGRESS: ['PipWise could not verify the saved progress. Keep the original copy and check that both devices have the latest app version.', 'PipWise የተቀመጠውን ሂደት ማረጋገጥ አልቻለም። ዋናውን ቅጂ ይጠብቁና ሁለቱም መሣሪያዎች የቅርብ ጊዜውን የመተግበሪያው ስሪት እንደሚጠቀሙ ያረጋግጡ።'],
  ACTIVE_CHALLENGE: ['Finish or archive your active trading challenge before changing its price history.', 'የዋጋ ታሪክን ከመቀየርዎ በፊት የግብይት ፈተናዎን ያጠናቅቁ ወይም ያስቀምጡ።'],
  WALLET_CONFLICT: ['These wallets have different trades or notes. Neither was overwritten. Restore on a device with an unused practice wallet.', 'የልምምድ ሂሳቦቹ የተለያዩ ግብይቶች ወይም ማስታወሻዎች አሏቸው። ሁለቱም ተጠብቀዋል። ግብይት ባልተደረገበት መሣሪያ ይመልሱ።'],
  INVALID_FILE: ['Check the recovery key and choose the matching PipWise file.', 'የመመለሻ ቁልፉን ያረጋግጡና ተዛማጁን የPipWise ፋይል ይምረጡ።'],
  TOO_LARGE: ['This backup is larger than 1.4 MB. Keep your original device copy.', 'ምትኬው ከ1.4 ሜባ በላይ ነው። ዋናውን ቅጂ ይጠብቁ።'],
  LOCAL_SAVE: ['Could not verify the saved copy. Check free space and retry.', 'የተቀመጠውን ቅጂ ማረጋገጥ አልተቻለም። ባዶ ቦታ ያረጋግጡና ይድገሙ።'],
  UNAVAILABLE: ['Backup unavailable. Keep this copy and try again later.', 'ምትኬ አልተገኘም። ያለዎትን ቅጂ ይጠብቁና ቆይተው ይሞክሩ።'],
};

export default function BackupScreen() {
  const work = useWorkspace();
  const { demo, session } = useSession();
  const course = useLessonProgress();
  const practice = useLearnerRecord('practice.v1', emptyPractice, validPractice);
  const market = useDemoMarketStatus();
  const actions = useBackupActions();
  const am = work.language === 'am';
  const t = (en: string, alt: string) => am ? alt : en;
  const guest = demo && !session && work.storageScope === 'demo';
  const [sheet, setSheet] = useState<'key'|'open'|'confirm'|'delete'|null>(null);
  const [secret, setSecret] = useState('');
  const [imported, setImported] = useState<ProgressSnapshot>();
  const [remote, setRemote] = useState<Backup | null>();
  const [file, setFile] = useState('');
  const [warning, setWarning] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const close = () => {
    if (pending.current) return;
    setSecret(''); setSheet(null); setImported(undefined); setRemote(undefined); setWarning('');
  };
  const run = async (job: () => Promise<void>, fallback = 'UNAVAILABLE') => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setWarning(''); setFile(''); actions.clear();
    try { await job(); }
    catch (error) { setWarning(error instanceof Error && Object.hasOwn(messages, error.message) ? error.message : fallback); }
    finally { pending.current = false; setBusy(false); }
  };
  const localError = course.error || practice.error || work.storageError || market.storageError;
  const ready = work.loaded && (guest || !!session) && course.ready && practice.ready && market.ready && !course.saving && !practice.saving && !localError;
  const retryLocal = () => run(async () => {
    await Promise.all([
      course.error && course.retry(),
      practice.error && practice.retry(),
      work.storageError && work.retrySave(),
      market.storageError && market.retrySave(),
    ]);
  }, 'LOCAL_SAVE');
  const localStatus = localError ? <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
    <Label color={c.ink}>{t('Could not load or save your local progress. Keep PipWise open and retry before syncing or restoring.', 'በመሣሪያዎ ላይ ያለውን ሂደት መጫን ወይም ማስቀመጥ አልተቻለም። PipWiseን ሳይዘጉ ከማመሳሰልዎ ወይም ከመመለስዎ በፊት እንደገና ይሞክሩ።')}</Label>
    <AppButton label={t('Retry local progress', 'የሂደት መረጃውን እንደገና ይሞክሩ')} disabled={busy || course.saving || practice.saving} variant="secondary" onPress={retryLocal} />
  </View> : !ready ? <Label muted>{t('Waiting for your local progress to finish saving or loading.', 'መረጃዎ እስኪቀመጥ ወይም እስኪጫን ይጠብቁ።')}</Label> : null;
  const showStatus = (code: string) => <View accessibilityLiveRegion="polite" style={{ backgroundColor: ['SYNCED','DELETED','RESTORED'].includes(code) ? '#E2F3E3' : '#FFF0E1', padding: 14, borderRadius: 18 }}>
    <Label color={c.ink}>{(messages[code] ?? messages.UNAVAILABLE)[am ? 1 : 0]}</Label></View>;
  const incoming = guest ? imported : remote?.data;
  const showCounts = (data: Pick<ProgressSnapshot, 'completed'|'wallet'>) => {
    const count = coursePath(data.completed).count;
    const trades = data.wallet.positions.length + data.wallet.history.length;
    return t(`${count} lessons complete · ${trades} practice trades`, `${count} የተጠናቀቁ ትምህርቶች · ${trades} የልምምድ ግብይቶች`);
  };
  const preview = () => run(async () => {
    if (!session) return;
    setRemote(await inspectBackup(session.user.id));
    setSheet('confirm');
  });
  return <ReferenceScreen header={null} contentStyle={{ maxWidth: 620, gap: 18 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconButton name="arrow-back" label={t('Back', 'ተመለስ')} onPress={() => router.canGoBack() ? router.back() : router.replace('/settings')} />
      <View accessibilityRole="header" style={{ flex: 1 }}><Label size={24} bold>{t('Backup & restore', 'ምትኬና መልሶ ማግኛ')}</Label></View>
    </View>
    <View style={{ backgroundColor: '#19211C', padding: 22, gap: 10, borderRadius: 24 }}>
      <Icon name={guest ? 'phone-portrait-outline' : 'cloud-outline'} size={30} color="#C8F169" />
      <Label bold size={21} color="white">{guest ? t('Demo on this phone', 'በዚህ ስልክ ላይ ያለ ልምምድ') : t('Your signed-in practice', 'የመለያዎ ልምምድ')}</Label>
      <Label color="#C8F169">{showCounts(work)}</Label>
      <Label color="#E1E6DF">{t('Includes lesson answers, legacy season credits, puzzles, saved markets, trades and private journal notes. Excludes sign-in details and imported files.', 'የትምህርት መልሶች፣ የቀድሞ የዙር ክሬዲቶች፣ ልምምዶች፣ የተቀመጡ ገበያዎች፣ ግብይቶችና የግል ማስታወሻዎች ይካተታሉ። የመግቢያ መረጃና ያስገቧቸው ፋይሎች አይካተቱም።')}</Label>
    </View>
    {!sheet && (warning || actions.notice) ? showStatus(warning || actions.notice) : null}
    {!!file && <View accessibilityLiveRegion="polite"><Label bold color="#175337">{t('Saved and verified', 'ተቀምጧል እና ተረጋግጧል')} · {file}</Label></View>}
    {!sheet && localStatus}
    {guest && Platform.OS === 'android' ? <>
      <ReferenceCard>
        <Label bold size={19}>{t('Save an encrypted file', 'የተመሰጠረ ፋይል ያስቀምጡ')}</Label>
        <Label>{t('Choose a folder you control. Keep a copy off this phone and store its recovery key separately.', 'የራስዎን አቃፊ ይምረጡ። ቅጂውን ከስልኩ ውጭ እና የመመለሻ ቁልፉን ለብቻ ያስቀምጡ።')}</Label>
        <AppButton label={t('Create backup', 'ምትኬ ይፍጠሩ')} icon="lock-closed-outline" disabled={!ready || busy} onPress={() => run(async () => {
          setSecret(await createRecoveryKey()); setSheet('key');
        })} />
      </ReferenceCard>
      <ReferenceCard>
        <Label bold size={19}>{t('Move to this phone', 'ወደዚህ ስልክ ያስተላልፉ')}</Label>
        <Label>{t('Use your own .pipwise file and key. You can check the contents before restoring.', 'የራስዎን .pipwise ፋይልና ቁልፍ ይጠቀሙ። ከመመለስዎ በፊት ይዘቱን ማየት ይችላሉ።')}</Label>
        <AppButton variant="secondary" label={t('Restore from file', 'ከፋይል ይመልሱ')} disabled={!ready || busy} onPress={() => { setSecret(''); setWarning(''); setSheet('open'); }} />
      </ReferenceCard>
    </> : <ReferenceCard>
      <Label bold size={19}>{t('Optional account sync', 'አማራጭ የመለያ ማመሳሰል')}</Label>
      {session && cloudEnabled ? <>
        <Label>{t('Check your cloud copy first. Nothing uploads until you confirm. Sync again after practice and before switching phones.', 'መጀመሪያ የደመና ቅጂዎን ያረጋግጡ። እስኪፈቅዱ ድረስ ምንም አይላክም። ከልምምድ በኋላና ስልክ ከመቀየርዎ በፊት ያመሳስሉ።')}</Label>
        <AppButton label={t('Check cloud copy', 'የደመና ቅጂ ያረጋግጡ')} busy={busy && !sheet} onPress={preview} />
      </> : <Label>{t('Cloud sync is unavailable in this build. Keep your practice on this device.', 'በዚህ ስሪት የደመና ማመሳሰል አይገኝም። ልምምድዎን በዚህ መሣሪያ ላይ ይጠብቁ።')}</Label>}
    </ReferenceCard>}
    {!!sheet && <Sheet visible title={sheet === 'key' || sheet === 'open' ? t('Recovery key', 'የመመለሻ ቁልፍ') : sheet === 'delete' ? t('Delete cloud backup?', 'የደመና ምትኬ ይሰረዝ?') : t('Review backup', 'ምትኬውን ያረጋግጡ')} onClose={close}>
      {sheet !== 'delete' && localStatus}
      {sheet === 'key' ? <>
        <Label>{t('Press and hold to copy this key. Save it privately before continuing. PipWise cannot recover it.', 'ቁልፉን ለመቅዳት ተጭነው ይቆዩ። ሳይቀጥሉ በሚስጥር ያስቀምጡት። PipWise ሊመልሰው አይችልም።')}</Label>
        <Text selectable style={{ fontFamily: 'monospace', color: '#19211C', backgroundColor: '#EDF2E8', padding: 16, fontSize: 16, borderRadius: 12 }}>{secret}</Text>
        <AppButton label={t('Key saved · Choose folder', 'ቁልፉ ተቀምጧል · አቃፊ ይምረጡ')} disabled={!ready} busy={busy} onPress={() => run(async () => {
          const data = snapshotOf(work, course.value, practice.value, demoMarket.stringify());
          const name = await exportDemo(data, secret);
          if (name) { setFile(name); setSecret(''); setSheet(null); }
        }, 'LOCAL_SAVE')} />
      </> : sheet === 'open' ? <>
        <AppInput label={t('Paste your recovery key', 'የመመለሻ ቁልፉን ይለጥፉ')} value={secret} onChangeText={setSecret} autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry maxLength={100} />
        <AppButton label={t('Choose backup file', 'የምትኬ ፋይል ይምረጡ')} disabled={!validKey(secret)} busy={busy} onPress={() => run(async () => {
          const data = await importDemo(secret);
          if (data) { setImported(data); setSecret(''); setSheet('confirm'); }
        }, 'INVALID_FILE')} />
      </> : sheet === 'delete' ? <>
        <Label>{t('Only the cloud copy will be erased. This cannot be undone. Your phone keeps its data.', 'የደመና ቅጂው ብቻ በቋሚነት ይሰረዛል። የስልክዎ መረጃ አይነካም።')}</Label>
        {remote && <AppButton variant="danger" label={t('Delete cloud copy', 'የደመና ቅጂውን ሰርዝ')} busy={busy} onPress={() => run(async () => {
          await actions.deleteCopy(remote);
          setRemote(undefined);
          setSheet(null);
        })} />}
      </> : <>
        {remote && <Label muted>{new Date(remote.updatedAt).toLocaleString()}</Label>}
        <Label bold>{incoming ? showCounts(incoming) : t('No cloud copy yet.', 'የደመና ቅጂ ገና የለም።')}</Label>
        <Label>{guest ? t('Combine lessons and restore demo trades. Different wallets stay separate.', 'ትምህርቶችን ያዋህዱና የልምምድ ግብይቶችን ይመልሱ። የተለያዩ ሂሳቦች አይቀላቀሉም።')
          : t('Combine learning progress and save the updated copy, including private notes, on this phone and your account. Conflicting trades stop the sync.', 'የትምህርት ሂደትና የግል ማስታወሻዎች በዚህ ስልክና በመለያዎ ይቀመጣሉ። ግብይቶች ከተለያዩ ማመሳሰሉ ይቆማል።')}</Label>
        {guest && imported ? <AppButton label={t('Restore demo', 'ልምምድ መልስ')} disabled={!ready || busy} onPress={() => actions.start({ type: 'demo', data: imported, am })} />
          : session && remote !== undefined && <AppButton label={t('Sync now', 'አሁን አመሳስል')} disabled={!ready || busy} onPress={() => actions.start({ type: 'sync', remote, am })} />}
        {!!remote && <AppButton label={t('Remove cloud backup', 'የደመና ምትኬ አስወግድ')} variant="danger" disabled={busy} onPress={() => setSheet('delete')} />}
      </>}
      {!!warning && showStatus(warning)}
      <AppButton label={t('Cancel', 'ይቅር')} variant="ghost" disabled={busy} onPress={close} />
    </Sheet>}
  </ReferenceScreen>;
}
