import { Link } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, ThemeSurface } from '../lib/theme';
import { ScreenSystemBars } from './ScreenSystemBars';
import { responsiveLayout } from '../lib/responsiveLayout';
import { privacySections } from '../lib/legal';

function ethiopic(text: React.ReactNode) {
  if (typeof text === 'string' && /[\u1200-\u139f]/u.test(text)) return { fontFamily: fonts.ethiopic };
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={styles.section}><Text accessibilityRole="header" style={[styles.sectionTitle, ethiopic(title)]}>{title}</Text>{children}</View>;
}

export function LegalText({ children }: { children: React.ReactNode }) {
  return <Text selectable style={[styles.body, ethiopic(children)]}>{children}</Text>;
}

export function PrivacySections() {
  return <>{privacySections.map(section => <LegalSection key={section.title} title={section.title}>
    {section.paragraphs.map(paragraph => <LegalText key={paragraph}>{paragraph}</LegalText>)}
  </LegalSection>)}</>;
}

/** Public legal pages do not depend on workspace, session or onboarding readiness. */
export function LegalPage({ title, subtitle, children, showOpenApp = true, t = text => text }: { t?: (text: string) => string; title: string; subtitle: string; children: React.ReactNode; showOpenApp?: boolean }) {
  const compact = responsiveLayout({ ...useWindowDimensions(), insets: useSafeAreaInsets() }).compactHeight;
  return <ThemeSurface tone="light"><SafeAreaView style={styles.screen}>
    <ScreenSystemBars style="dark" backgroundColor="#F6F8FC" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={false} contentContainerStyle={[styles.content, compact && { padding: 16, paddingBottom: 32, gap: 14 }]}>
      <Text style={styles.brand}>PIPWISE</Text>
      <Text accessibilityRole="header" style={[styles.title, ethiopic(title)]}>{title}</Text>
      <Text style={[styles.subtitle, ethiopic(subtitle)]}>{subtitle}</Text>
      {children}
      <View style={styles.footer}>
        <Link href="/privacy-policy" style={styles.link}>{t('Privacy policy')}</Link>
        <Link href="/delete-account" style={styles.link}>{t('Delete account')}</Link>
        {showOpenApp && <Link href="/" style={styles.link}>Open PipWise</Link>}
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView></ThemeSurface>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', padding: 24, paddingBottom: 64, gap: 20 },
  brand: { color: '#415C81', fontFamily: fonts.extraBold, fontSize: 14, letterSpacing: 2, paddingTop: 12 },
  title: { color: '#102039', fontFamily: fonts.extraBold, fontSize: 32, lineHeight: 40 },
  subtitle: { color: '#415C81', fontFamily: fonts.medium, fontSize: 14, lineHeight: 22 },
  section: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 22, gap: 14, borderWidth: 1, borderColor: '#D4DDEC' },
  sectionTitle: { color: '#102039', fontFamily: fonts.bold, fontSize: 19, lineHeight: 27 },
  body: { color: '#233F69', fontFamily: fonts.medium, fontSize: 14, lineHeight: 23 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, borderTopWidth: 1, borderColor: '#D4DDEC', paddingTop: 24 },
  link: { color: '#1B427B', fontFamily: fonts.semibold, fontSize: 14, lineHeight: 48, textDecorationLine: 'underline' },
});
