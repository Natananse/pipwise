import { router } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeSurface } from '../lib/theme';
import { AppButton, IconButton, Label, Row, tokens } from './design';
import { ReferenceScreen } from './reference';

/** Separate ledgers should never inherit the standard portfolio balance header. */
export function PracticeScreen({ title, back, children }: { title: string; back: 'analyse' | 'top' | 'practice'; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
    <ReferenceScreen contentStyle={{ maxWidth: 740, gap: 14 }} header={
      <View style={{ paddingTop: insets.top }}>
        <ThemeSurface tone="dark"><Row style={{ minHeight: 56, backgroundColor: tokens.navy, paddingHorizontal: 16, paddingVertical: 6 }}>
          <IconButton name="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace(back === 'analyse' ? '/(tabs)/analyse' : back === 'practice' ? '/(tabs)/practice' : '/(tabs)/top')} />
          <Label size={18} bold style={{ flex: 1 }}>{title}</Label>
        </Row></ThemeSurface>
      </View>
    }>{children}</ReferenceScreen>
  </KeyboardAvoidingView>;
}

export function PracticeAction(props: React.ComponentProps<typeof AppButton>) {
  return <ThemeSurface tone="dark"><AppButton {...props} /></ThemeSurface>;
}
