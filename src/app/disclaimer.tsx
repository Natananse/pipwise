import { router } from 'expo-router';
import React, { useState } from 'react';
import { AppButton, Label } from '../components/design';
import { LegalPage, LegalSection, LegalText } from '../components/LegalPage';
import { useSession } from '../lib/session';

export default function Disclaimer() {
  const { acceptDisclaimer, disclaimerAccepted, session, demo } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const continueToPractice = async () => {
    setBusy(true);
    try {
      if (!disclaimerAccepted) await acceptDisclaimer();
      router.replace(session || demo ? '/practice' : '/auth');
    }
    catch { setError('Could not save your acknowledgement. Please try again.'); }
    finally { setBusy(false); }
  };
  return <LegalPage title="Before you practice" subtitle="PipWise is an educational simulator for adults aged 18 and over." showOpenApp={false}>
    <LegalSection title="Virtual funds and simulated prices">
      <LegalText>All practice trades use virtual funds. Prices in the simulator are separate from the optional market charts. PipWise does not take deposits, execute real trades or pay out winnings.</LegalText>
      <LegalText>Stop loss and take profit levels are practice targets. Close simulated positions manually in Portfolio.</LegalText>
    </LegalSection>
    <LegalSection title="Understand the risks">
      <LegalText>Real trading can lead to financial loss. Simulated results do not predict future returns. PipWise provides education and does not give financial advice, trading signals or profit guarantees.</LegalText>
    </LegalSection>
    {!!error && <Label color="#A33F32">{error}</Label>}
    <AppButton label={disclaimerAccepted ? 'Continue' : 'I understand · Continue'} busy={busy} onPress={continueToPractice} />
  </LegalPage>;
}
