import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Language, languages } from '../lib/languages';
import { translate } from '../lib/translations';
import { fonts } from '../lib/theme';
import { Icon } from './design';

export function LanguageSelector({ value, onSelect, disabled = false, light = false }: {
  value: Language; onSelect: (language: Language) => void; disabled?: boolean; light?: boolean;
}) {
  const { fontScale, width } = useWindowDimensions();
  const singleColumn = fontScale > 1.35 || width < 310;
  const rtl = languages.find(language => language.code === value)?.rtl ?? false;
  return <View accessibilityRole="radiogroup" accessibilityLabel={translate(value, 'Choose your language')} style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
    {languages.map(language => {
      const selected = language.code === value;
      const foreground = selected || light ? '#091427' : '#F6F8FC';
      return <Pressable key={language.code} accessibilityRole="radio" accessibilityLabel={`${language.nativeName} (${language.name})`} accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled} onPress={() => onSelect(language.code)} style={({ pressed }) => [styles.card, singleColumn && { flexBasis: '100%' }, { flexDirection: rtl ? 'row-reverse' : 'row', backgroundColor: selected ? '#A9C9FF' : light ? '#FFFFFF' : '#161A1B', borderColor: selected ? '#7CA6F1' : light ? '#D4DDEC' : '#2A3032', opacity: disabled ? 0.55 : pressed ? 0.7 : 1 }]}>
        <View style={[styles.mark, { backgroundColor: selected ? '#091427' : light ? '#EAF1FF' : '#192F4E' }]}><Text allowFontScaling={false} style={{ fontFamily: language.code === 'am' ? fonts.ethiopic : fonts.bold, fontSize: 12, color: selected ? '#A9C9FF' : foreground }}>{language.mark}</Text></View>
        <View style={styles.names}><Text style={{ fontFamily: language.code === 'am' ? fonts.ethiopic : fonts.bold, fontSize: 14, lineHeight: 21, color: foreground, writingDirection: language.rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' }}>{language.nativeName}</Text><Text style={{ fontFamily: fonts.medium, fontSize: 11, lineHeight: 16, color: selected ? '#163E98' : light ? '#415C81' : '#B2C2D9', textAlign: rtl ? 'right' : 'left' }}>{language.name}</Text></View>
        {selected && <View style={[styles.selectedMark, rtl ? { left: 6 } : { right: 6 }]}><Icon name="checkmark" size={9} color="#091427" /></View>}
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  grid: { flexWrap: 'wrap', gap: 8 },
  card: { flexBasis: '46%', flexGrow: 1, minWidth: 0, minHeight: 60, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 8 },
  mark: { width: 29, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  names: { flex: 1, minWidth: 0, gap: 0 },
  selectedMark: { position: 'absolute', top: 5, width: 13, height: 13, borderRadius: 7, backgroundColor: '#D4DDEC', alignItems: 'center', justifyContent: 'center' },
});
