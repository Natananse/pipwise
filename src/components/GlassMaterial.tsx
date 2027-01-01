import { BlurTargetView, BlurView } from 'expo-blur';
import React, { memo, useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { headerColors } from './headerColors';

type Target = React.RefObject<React.ComponentRef<typeof View> | null>;

export function useSolidGlass() {
  const [solid, setSolid] = useState(Platform.OS === 'ios');
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let pending = true;
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', value => {
      pending = false;
      setSolid(value);
    });
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
      if (pending) setSolid(value);
    }).catch(() => { /* Keep the opaque, high-contrast surface. */ });
    return () => { pending = false; sub.remove(); };
  }, []);
  return solid;
}

// Android 12+ can blur the shared target on the GPU. Older devices retain the
// translucent lens and edge highlights without running a software blur.
export const GlassLens = memo(function GlassLens({ target, solid, dock }: { target: Target; solid: boolean; dock?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + 'lens';
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, solid && styles.solid]}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    {!solid && <>
      <BlurView intensity={dock ? 48 : 32} tint="dark" style={StyleSheet.absoluteFill}
        {...(Platform.OS === 'android' && { blurTarget: target, blurMethod: 'dimezisBlurViewSdk31Plus' as const })} />
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="10%" y1="0%" x2="35%" y2="100%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={dock ? 0.15 : 0.24} />
            <Stop offset=".46" stopColor="#D4FFE9" stopOpacity=".08" />
            <Stop offset=".75" stopColor="#70DFA9" stopOpacity=".05" />
            <Stop offset="1" stopColor="#ADFFD8" stopOpacity=".17" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </>}
  </View>;
});

/** The dock only samples its own small backdrop on Android, never the chart or a whole screen. */
export const NavigationGlass = memo(function NavigationGlass({ vertical, solid }: { vertical: boolean; solid: boolean }) {
  const target = useRef<React.ComponentRef<typeof View>>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + 'dock';
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shell, solid && styles.solid]}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    {!solid && <>
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 360 72" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={id} x1="0%" y1="0%" x2={vertical ? '15%' : '100%'} y2={vertical ? '100%' : '30%'}>
              <Stop offset="0" stopColor="#025C40" />
              <Stop offset=".34" stopColor={headerColors.background} />
              <Stop offset=".64" stopColor="#003827" />
              <Stop offset="1" stopColor="#006847" />
            </LinearGradient>
          </Defs>
          <Rect width="360" height="72" fill={`url(#${id})`} opacity=".9" />
          <Path d={vertical ? 'M-8 0 H360 C58 11 185 42 -8 60Z' : 'M-5 47 C72 122 183 4 264 -4 H-5Z'}
            fill="#ADFFD9" opacity=".09" />
        </Svg>
      </BlurTargetView>
      <GlassLens target={target} solid={false} dock />
    </>}
    <View style={[StyleSheet.absoluteFill, styles.edge]} />
  </View>;
});

/** A single movable highlight keeps five tab icons crisp above the glass. */
export const SelectionGlass = memo(function SelectionGlass({ solid }: { solid: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + 'pearl';
  if (solid) return null;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.selection]}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="18%" y1="0%" x2="60%" y2="100%">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset=".46" stopColor="#D5FAE8" />
          <Stop offset=".85" stopColor="#AAEACF" />
          <Stop offset="1" stopColor="#DAFFEA" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </View>;
});

const styles = StyleSheet.create({
  solid: { backgroundColor: headerColors.solid },
  shell: { overflow: 'hidden', borderRadius: 38 },
  edge: {
    borderRadius: 38, borderWidth: 1, borderColor: '#DDFFEC66',
    borderTopColor: '#FFFFFFB8', borderBottomColor: '#7EE9B585',
  },
  selection: { overflow: 'hidden', borderRadius: 29, borderColor: '#FFFFFFCA', borderWidth: 1 },
});
