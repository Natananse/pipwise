import React, { useState } from 'react';
import { View } from 'react-native';
import { glossary } from '../lib/glossary';
import { AppButton, AppInput, Label, Sheet } from './design';
import { fonts } from '../lib/theme';

export function LessonGlossary({ language }: { language: 'en' | 'am' }) {
  const am = language === 'am';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const title = am ? 'የቃላት መፍቻ' : 'Trading glossary';
  const entries = glossary.filter(parts => parts.join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <AppButton compact variant="secondary" label={title} onPress={() => setOpen(true)} />
    <Sheet visible={open} title={title} closeLabel={am ? 'ዝጋ' : 'Close'} onClose={() => setOpen(false)}>
      <AppInput label={am ? 'ቃል ይፈልጉ' : 'Search terms'} value={query} onChangeText={setQuery} style={am ? { fontFamily: fonts.ethiopic } : undefined} />
      {!entries.length && <Label>{am ? 'የሚዛመድ ቃል አልተገኘም።' : 'No matching terms.'}</Label>}
      {open && entries.map(([en, term, meaning, amharic]) => <View key={en} style={{ gap: 6 }}>
        <Label bold size={16}>{am ? term + ' (' + en + ')' : en}</Label>
        <Label>{am ? amharic : meaning}</Label>
      </View>)}
    </Sheet>
  </>;
}
