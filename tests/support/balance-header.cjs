// Run the actual header in both route harnesses. Only host primitives are stubbed.
module.exports = function balanceHeader(load, react, width, platform = 'android') {
  let nextId = 0;
  const imports = {
    react: {
      ...react, memo: component => component, useId: () => 'lens' + nextId++,
      useEffect: react.useEffect ?? (() => {}), useRef: react.useRef ?? (current => ({ current })),
    },
    'react-native': {
      Platform: { OS: platform }, StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' } },
      View: 'View', Pressable: 'Pressable', Text: 'Text', useWindowDimensions: () => ({ width, fontScale: 1 }),
    },
    'expo-blur': { BlurTargetView: 'BlurTargetView', BlurView: 'BlurView' },
    '@expo/vector-icons': { Ionicons: 'Ionicons' },
    'react-native-svg': { __esModule: true, default: 'Svg', Path: 'Path', Defs: 'Defs', LinearGradient: 'LinearGradient', Stop: 'Stop', Rect: 'Rect' },
    '../lib/theme': { fonts: { bold: 'Bold', semibold: 'SemiBold', ethiopic: 'Ethiopic' } },
    './headerColors': load('src/components/headerColors.ts'),
  };
  return load('src/components/BalanceHeader.tsx', {
    ...imports, './GlassMaterial': load('src/components/GlassMaterial.tsx', imports),
  });
};
