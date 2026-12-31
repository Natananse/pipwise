import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { AppButton, Label } from '../components/design';
import { LegalPage, LegalSection, LegalText } from '../components/LegalPage';
import { useWorkspace } from '../lib/workspace';
import { useSession } from '../lib/session';

export default function Disclaimer() {
  const { acceptDisclaimer, disclaimerAccepted, session, demo } = useSession();
  const { t } = useWorkspace();
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const continueToPractice = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      if (!disclaimerAccepted) await acceptDisclaimer();
      router.replace(session || demo ? '/practice' : '/auth');
    }
    catch { setError('Could not save your acknowledgement. Please try again.'); }
    finally { saving.current = false; setBusy(false); }
  };
  return <LegalPage t={t} title={t('Before you practice')} subtitle={t('PipWise is an educational simulator for adults aged 18 and over.')} showOpenApp={false}>
    <LegalSection title={t('Virtual funds and simulated prices')}>
      <LegalText>{t('All practice trades use virtual funds. Prices in the simulator are separate from the optional market charts. PipWise does not take deposits, execute real trades or pay out winnings.')}</LegalText>
      <LegalText>{t('Stops and targets are reminders unless you enable automatic exits for a new trade. You can close positions in Portfolio. A margin level of 50% or less can also close leveraged practice trades.')}</LegalText>
    </LegalSection>
    <LegalSection title={t('Understand the risks')}>
      <LegalText>{t('Real trading can lead to financial loss. Simulated results do not predict future returns. PipWise provides education and does not give financial advice, trading signals or profit guarantees.')}</LegalText>
    </LegalSection>
    {!!error && <Label color="#A33F32">{t(error)}</Label>}
    <AppButton label={t(disclaimerAccepted ? 'Continue' : 'I understand · Continue')} busy={busy} onPress={continueToPractice} />
  </LegalPage>;
}
