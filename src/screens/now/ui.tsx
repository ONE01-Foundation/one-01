/**
 * ui — the visual world of "ONE — דבר אחד".
 *
 * One idea carries the whole look: ONE is the sun over a still sea. The sky is
 * heavy while things sit on your mind, clears as you hand them over, and goes to
 * night (ONE becomes the moon) when the day is closed. Everything ONE holds is
 * a small light resting on the water.
 */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View,
  type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

export const isWeb = Platform.OS === 'web';
/** Native driver isn't available on web. */
export const ND = !isWeb;

export const C = {
  ink: '#12303D',
  inkSoft: '#3A5967',
  white: '#FFFFFF',
  whiteSoft: 'rgba(255,255,255,0.82)',
  panel: '#F6FAFA',
  line: 'rgba(18,48,61,0.12)',
  wash: 'rgba(255,255,255,0.55)',
  sun: '#F5A93B',
  heavyTop: '#253140',
  clearTop: '#9CCBE2',
  nightTop: '#0A131F',
};
const SKY = {
  clear: ['#9CCBE2', '#CFE6EE', '#FCEFDB'] as const,
  heavy: ['#253140', '#3B4C5F', '#55677A'] as const,
  night: ['#0A131F', '#122235', '#1D3650'] as const,
};
const SEA = {
  clear: ['#5F9FB6', '#24586E'] as const,
  heavy: ['#34485A', '#1B2836'] as const,
  night: ['#132A40', '#08121D'] as const,
};

/* ───────────── type ───────────── */

export type Weight = '300' | '400' | '500' | '600';
const FACE: Record<Weight, string> = {
  '300': 'Rubik_300Light', '400': 'Rubik_400Regular', '500': 'Rubik_500Medium', '600': 'Rubik_600SemiBold',
};
export const FontsReady = createContext(false);

export function useFace(w: Weight): TextStyle {
  const ready = useContext(FontsReady);
  if (isWeb) return { fontFamily: `${FACE[w]}, "Segoe UI", system-ui, sans-serif` };
  return ready ? { fontFamily: FACE[w] } : { fontWeight: w };
}
/** Hebrew direction: `dir` on web, Yoga `direction` on native. */
export const rtlProps = (isWeb ? { dir: 'rtl' } : {}) as object;
export const rtlStyle: TextStyle | null = isWeb ? null : { direction: 'rtl', writingDirection: 'rtl' };

export function T({ w = '400', style, ...rest }: TextProps & { w?: Weight }) {
  const face = useFace(w);
  return <Text {...rtlProps} {...rest} style={[{ color: C.ink, fontSize: 17, lineHeight: 25 }, face, rtlStyle, style]} />;
}

export function Btn({ label, kind = 'solid', onDark, style, ...p }: Omit<PressableProps, 'style'> & {
  label: string; kind?: 'solid' | 'soft' | 'text'; onDark?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === 'solid' ? (onDark ? C.white : C.ink) : kind === 'soft' ? (onDark ? 'rgba(255,255,255,0.16)' : C.wash) : 'transparent';
  const fg = kind === 'solid' ? (onDark ? C.ink : C.white) : onDark ? C.white : C.ink;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} {...p}
      style={({ pressed }) => [
        styles.btn, kind === 'solid' && styles.btnSolid,
        { backgroundColor: bg, opacity: p.disabled ? 0.4 : pressed ? 0.75 : 1 }, style,
      ]}
    >
      <T w={kind === 'text' ? '400' : '500'} style={{ color: fg, fontSize: kind === 'solid' ? 18 : 16, textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

/* ───────────── motion helpers ───────────── */

export function useReduceMotion(): boolean {
  const [v, set] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((x) => { if (live) set(x); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return v;
}

/** A value that eases toward `target` whenever it changes. */
export function useEased(target: number, duration = 900): Animated.Value {
  const v = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: target, duration, easing: Easing.inOut(Easing.cubic), useNativeDriver: ND }).start();
  }, [target, duration, v]);
  return v;
}

/** Fades and lifts its content in once, on mount. */
export function Rise({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, delay, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }, style]}>
      {children}
    </Animated.View>
  );
}

/* ───────────── sky & sea ───────────── */

function Cloud({ top, left, w, drift, opacity, still }: { top: number; left: number; w: number; drift: number; opacity: number; still: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 26000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(v, { toValue: 0, duration: 26000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, still]);
  const id = `cl${Math.round(top)}${Math.round(left)}${w}`.replace(/[^a-z0-9]/gi, '');
  return (
    <Animated.View style={{ position: 'absolute', top, left, opacity, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) }] }}>
      <Svg width={w} height={w * 0.42} viewBox="0 0 100 42">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50" cy="24" rx="50" ry="13" fill={`url(#${id})`} />
        <Ellipse cx="38" cy="18" rx="26" ry="15" fill={`url(#${id})`} />
        <Ellipse cx="64" cy="20" rx="24" ry="12" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** Full-bleed background. `heavy` / `night` are 0..1 targets over a clear sky. */
export function Sky({ width, height, seaTop, heavy, night }: { width: number; height: number; seaTop: number; heavy: number; night: number }) {
  const h = useEased(heavy, 1100);
  const n = useEased(night, 1600);
  const still = useReduceMotion();
  const layer = (colors: readonly [string, string, ...string[]], opacity?: Animated.Value) => (
    <Animated.View style={[StyleSheet.absoluteFill, opacity ? { opacity } : null]}>
      <LinearGradient colors={colors} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
  // clouds never compete with words: faint over the dark skies people write on
  const cloudFade = Animated.multiply(
    n.interpolate({ inputRange: [0, 1], outputRange: [1, 0.12] }),
    h.interpolate({ inputRange: [0, 1], outputRange: [1, 0.22] }),
  );
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: seaTop }}>
        {layer(SKY.clear)}{layer(SKY.heavy, h)}{layer(SKY.night, n)}
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: cloudFade }]}>
        <Cloud still={still} top={height * 0.07} left={-width * 0.1} w={Math.max(240, width * 0.55)} drift={46} opacity={0.5} />
        <Cloud still={still} top={height * 0.3} left={width * 0.55} w={Math.max(260, width * 0.6)} drift={-58} opacity={0.42} />
        <Cloud still={still} top={height * 0.5} left={-width * 0.2} w={Math.max(220, width * 0.5)} drift={70} opacity={0.34} />
      </Animated.View>
      <View style={{ position: 'absolute', top: seaTop, left: 0, right: 0, bottom: 0 }}>
        {layer(SEA.clear)}{layer(SEA.heavy, h)}{layer(SEA.night, n)}
        <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.16)' }} />
      </View>
    </View>
  );
}

/** The things ONE is holding, as lights resting on the water. */
export function Lights({ count, width, height }: { count: number; width: number; height: number }) {
  const still = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(v, { toValue: 0, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, still]);
  const n = Math.min(count, 28);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) }] }]}>
      {Array.from({ length: n }, (_, i) => {
        // golden-ratio spread: even, never in a grid, and stable between renders
        const x = ((i * 0.618034 + 0.21) % 1) * (width - 40) + 20;
        const y = 10 + ((i * 0.381966) % 1) * Math.max(8, height - 30);
        const s = 4 + (y / height) * 5;
        return (
          <View key={i} style={{ position: 'absolute', left: x, top: y, alignItems: 'center' }}>
            <View style={{ width: s, height: s, borderRadius: s, backgroundColor: '#FFE9BE' }} />
            <View style={{ width: s * 0.5, height: s * 2.2, marginTop: 2, borderRadius: s, backgroundColor: 'rgba(255,233,190,0.28)' }} />
          </View>
        );
      })}
    </Animated.View>
  );
}

/* ───────────── ONE, the sun ───────────── */

export function Sun({ size, glow, moon, gazeY = 0 }: { size: number; glow: number; moon: boolean; gazeY?: number }) {
  const m = useEased(moon ? 1 : 0, 1500);
  const g = useEased(glow, 900);
  const look = useEased(gazeY, 500);
  const lid = useRef(new Animated.Value(1)).current;
  const still = useReduceMotion();

  useEffect(() => {
    if (moon) {
      Animated.timing(lid, { toValue: 0.14, duration: 1400, useNativeDriver: ND }).start();
      return;
    }
    Animated.timing(lid, { toValue: 1, duration: 400, useNativeDriver: ND }).start();
    if (still) return;
    let t: ReturnType<typeof setTimeout>;
    const blink = () => {
      Animated.sequence([
        Animated.timing(lid, { toValue: 0.08, duration: 80, useNativeDriver: ND }),
        Animated.timing(lid, { toValue: 1, duration: 130, useNativeDriver: ND }),
      ]).start();
      t = setTimeout(blink, 2800 + Math.random() * 3600);
    };
    t = setTimeout(blink, 1600);
    return () => clearTimeout(t);
  }, [moon, lid, still]);

  const halo = size * 2.6;
  const eye = { width: size * 0.115, height: size * 0.17, borderRadius: size * 0.1, backgroundColor: C.ink } as const;
  return (
    <View style={{ width: size, height: size }} accessibilityLabel="ONE">
      <Animated.View style={{ position: 'absolute', left: (size - halo) / 2, top: (size - halo) / 2, opacity: g, pointerEvents: 'none' }}>
        <Svg width={halo} height={halo} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="oneHalo" cx="50%" cy="50%" r="50%">
              <Stop offset="0.3" stopColor="#FFE7B0" stopOpacity="0.85" />
              <Stop offset="0.62" stopColor="#FFE7B0" stopOpacity="0.22" />
              <Stop offset="1" stopColor="#FFE7B0" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="50" fill="url(#oneHalo)" />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="oneSun" cx="38%" cy="32%" r="78%">
            <Stop offset="0" stopColor="#FFE6A8" />
            <Stop offset="0.55" stopColor="#F8B64A" />
            <Stop offset="1" stopColor="#E68A2E" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill="url(#oneSun)" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: m }]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="oneMoon" cx="38%" cy="32%" r="78%">
              <Stop offset="0" stopColor="#FBFCFE" />
              <Stop offset="0.6" stopColor="#D3DEEA" />
              <Stop offset="1" stopColor="#9BAEC4" />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="50" fill="url(#oneMoon)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.17,
        transform: [{ translateY: look.interpolate({ inputRange: [-1, 1], outputRange: [-size * 0.1, size * 0.1] }) }],
      }]}>
        <Animated.View style={[eye, { transform: [{ scaleY: lid }] }]} />
        <Animated.View style={[eye, { transform: [{ scaleY: lid }] }]} />
      </Animated.View>
    </View>
  );
}

/* ───────────── icons ───────────── */

export const MicIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" stroke={color} strokeWidth={1.8} />
    <Path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);
export const CloseIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
  </Svg>
);

const styles = StyleSheet.create({
  btn: { minHeight: 46, borderRadius: 23, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  btnSolid: { minHeight: 58, borderRadius: 29, paddingHorizontal: 28 },
});
