import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, Text, View } from 'react-native';
import { fonts } from '../lib/theme';
import { Icon, Label } from './design';
import { referenceColors as c } from './reference';

// A single public link keeps account and device identifiers out of shared text.
const inviteLink = 'pipwise://onboarding';

export function ReferralCard({ compact = false }: { compact?: boolean }) {
  const [message, setMessage] = useState('');
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    if (sharing) return;
    setSharing(true);
    setMessage('');
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteLink);
        setMessage('Invite link copied. It opens PipWise on devices where the app is installed.');
      } else {
        await Share.share({ title: 'Practice with me on PipWise', message: `Build confidence with virtual trading on PipWise. Open ${inviteLink}` });
      }
    } catch {
      setMessage('Sharing is unavailable here. Press and hold the link to copy it.');
    } finally { setSharing(false); }
  };
  return <View style={{ backgroundColor: '#F8F5ED', borderRadius: 26, padding: compact ? 20 : 25, gap: 20, marginTop: 12 }}>
    <View style={{ backgroundColor: '#FF9392', borderRadius: 99, alignSelf: 'center', paddingHorizontal: 17, paddingVertical: 7, marginTop: -38 }}><Label bold size={11} color="#FFFFFF">INVITE A FRIEND</Label></View>
    <Label bold size={compact ? 21 : 24} color={c.ink} style={{ textAlign: 'center', lineHeight: 33 }}>INVITE FRIENDS. PRACTICE TOGETHER.</Label>
    <Label size={12} color={c.muted} style={{ textAlign: 'center' }}>This link opens the installed app. It includes no account or practice information.</Label>
    <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E6E9', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 }}>
      <Text selectable accessibilityLabel="PipWise invitation link" style={{ fontFamily: fonts.medium, fontSize: 12, color: c.muted, minHeight: 40, paddingVertical: 11 }}>{inviteLink}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: sharing, busy: sharing }} disabled={sharing} onPress={() => { void share(); }} style={({ pressed }) => ({ minHeight: 55, borderRadius: 20, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9, opacity: pressed ? 0.75 : 1 })}>
      {sharing ? <ActivityIndicator color="#0F4731" /> : <><Icon name={Platform.OS === 'web' ? 'copy-outline' : 'share-social-outline'} size={19} color="#0F4731" /><Label bold size={15} color="#0F4731">{Platform.OS === 'web' ? 'Copy invite link' : 'Share invite link'}</Label></>}
    </Pressable>
    {!!message && <View accessibilityRole="alert"><Label size={11} color={c.ink} style={{ textAlign: 'center' }}>{message}</Label></View>}
  </View>;
}
