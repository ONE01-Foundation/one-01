/**
 * look — the ONE app's own parts: warm paper, black ONE, white cards, one mint for "more".
 * The figure is a black circle with two eyes; it opens the conversation from the bar at the bottom.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { haptic } from '../../utils/haptics';
import { isWeb, ND, rtlProps, T } from '../now/ui';

export const O = {
  ground: '#F4F3EF', card: '#FFFFFF', ink: '#0B0B0B', soft: '#6B6B6B', faint: '#B4B3AE', line: '#E4E2DC',
  mint: '#7ADCB6', mintInk: '#0E3B2A', badge: '#2FBF88', blue: '#3D8BEA', red: '#E5484D', scrim: 'rgba(17,17,17,0.5)',
};
export const wide = (w: number) => w >= 760;

/* ───────── icons ───────── */

type IconName = 'globe' | 'home' | 'search' | 'down' | 'x' | 'plus' | 'phone' | 'mic' | 'send' | 'ghost' | 'check' | 'speaker' | 'video' | 'hang' | 'scan' | 'doc' | 'image' | 'gear' | 'back' | 'chev';
export function Icon({ name, size = 24, color = O.ink }: { name: IconName; size?: number; color?: string }) {
  const s = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const body = (() => {
    switch (name) {
      case 'globe': return <><Circle cx={12} cy={12} r={9} {...s} /><Path d="M3 12h18M12 3c2.6 2.5 3.8 5.5 3.8 9s-1.2 6.5-3.8 9c-2.6-2.5-3.8-5.5-3.8-9S9.4 5.5 12 3z" {...s} /></>;
      case 'home': return <Path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H14v-5.5h-4v5.5H5.5A1.5 1.5 0 0 1 4 19z" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />;
      case 'search': return <><Circle cx={10.5} cy={10.5} r={6.5} {...s} strokeWidth={2.4} /><Path d="m15.5 15.5 5 5" {...s} strokeWidth={2.4} /></>;
      case 'down': return <Path d="m6 9 6 6 6-6" {...s} />;
      case 'chev': return <Path d="m15 6-6 6 6 6" {...s} />;
      case 'back': return <Path d="m9 6 6 6-6 6" {...s} />;
      case 'x': return <Path d="M6 6l12 12M18 6 6 18" {...s} strokeWidth={2.6} />;
      case 'plus': return <Path d="M12 5v14M5 12h14" {...s} strokeWidth={2.4} />;
      case 'phone': return <Path d="M6.6 3.5h2.6l1.4 4-1.9 1.3a11 11 0 0 0 6.5 6.5l1.3-1.9 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" fill={color} />;
      case 'mic': return <><Path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z" fill={color} /><Path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" {...s} /></>;
      case 'send': return <Path d="M12 19V5M6 11l6-6 6 6" {...s} strokeWidth={2.4} />;
      case 'ghost': return <Circle cx={12} cy={12} r={8.5} {...s} strokeDasharray="3.2 3" />;
      case 'check': return <Path d="m6 12.5 4 4 8-9" {...s} strokeWidth={2.6} />;
      case 'speaker': return <><Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill={color} /><Path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" {...s} /></>;
      case 'video': return <><Path d="M3.5 7.5h11v9h-11z" fill={color} /><Path d="m14.5 11 6-3.5v9l-6-3.5z" fill={color} /></>;
      case 'hang': return <Path d="M3 13.5c5-4.6 13-4.6 18 0l-2.3 2.6-3.6-1.4v-2.4a10 10 0 0 0-6.2 0v2.4l-3.6 1.4z" fill={color} />;
      case 'scan': return <><Circle cx={11} cy={11} r={6} {...s} /><Path d="m15.5 15.5 4.5 4.5" {...s} /></>;
      case 'doc': return <Path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20zM14 3.5V8h4M9.5 12h5M9.5 15h5M9.5 18h3" {...s} />;
      case 'image': return <><Path d="M4 5h16v14H4z" {...s} /><Circle cx={9} cy={10} r={1.8} fill={color} /><Path d="m5 18 5-5 3 3 2.5-2.5L19 17" {...s} /></>;
      case 'gear': return <><Circle cx={12} cy={12} r={3} {...s} /><Path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6" {...s} /></>;
    }
  })();
  return <Svg width={size} height={size} viewBox="0 0 24 24">{body}</Svg>;
}

/* ───────── ONE ───────── */

/** The figure. `blink` closes the eyes now and then; `listening` gives it the mint ring of the microphone. */
export function Orb({ size = 64, blink = true, ring }: { size?: number; blink?: boolean; ring?: string }) {
  const lid = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!blink) return;
    let on = true;
    const loop = () => {
      if (!on) return;
      Animated.sequence([
        Animated.delay(2600 + Math.random() * 3200),
        Animated.timing(lid, { toValue: 0.12, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: ND }),
        Animated.timing(lid, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: ND }),
      ]).start(({ finished }) => { if (finished) loop(); });
    };
    loop();
    return () => { on = false; lid.stopAnimation(); };
  }, [blink, lid]);
  const eye = { width: size * 0.2, height: size * 0.3, borderRadius: size * 0.1, backgroundColor: '#fff', transform: [{ scaleY: lid }] };
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: O.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.07, borderWidth: ring ? 4 : 0, borderColor: ring }}>
      <Animated.View style={eye} /><Animated.View style={eye} />
    </View>
  );
}

/* ───────── parts ───────── */

export const Title = ({ children, size = 26 }: { children: React.ReactNode; size?: number }) => (
  <T w="600" accessibilityRole="header" style={{ color: O.ink, fontSize: size, lineHeight: Math.round(size * 1.28) }}>{children}</T>
);
export const Card = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ backgroundColor: O.card, borderRadius: 24, padding: 18 }, style]}>{children}</View>
);

/** A white circle with an X, in the corner of every sheet. */
export const Round = ({ icon = 'x', onPress, label = 'סגירה', size = 46 }: { icon?: IconName; onPress: () => void; label?: string; size?: number }) => (
  <Pressable onPress={() => { haptic.select(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
    style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: O.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1, ...shadow })}>
    <Icon name={icon} size={20} />
  </Pressable>
);
export const shadow = isWeb ? ({ boxShadow: '0 4px 14px rgba(0,0,0,0.10)' } as object) : { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 };

/** The big black (or white) pill: "+ נציג חדש", "הפעל נציג". */
export function Big({ label, onPress, light, disabled, icon, style }: { label: string; onPress: () => void; light?: boolean; disabled?: boolean; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={() => { haptic.press(); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [{ minHeight: 56, borderRadius: 28, paddingHorizontal: 26, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? O.card : O.ink, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, light ? shadow : null, style]}>
      {icon && <Icon name={icon} size={22} color={light ? O.ink : '#fff'} />}
      <T w="500" style={{ color: light ? O.ink : '#fff', fontSize: 19, lineHeight: 26 }}>{label}</T>
    </Pressable>
  );
}

/** Pills in a row: the chosen one is white with a black dot. A search button can close the row. */
export function Pills<V extends string>({ value, options, onChange, onSearch, dot = true }: { value: V; options: [V, string][]; onChange: (v: V) => void; onSearch?: () => void; dot?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 4, paddingHorizontal: 2, alignItems: 'center' }}>
        {options.map(([v, label]) => {
          const on = v === value;
          return (
            <Pressable key={v} onPress={() => { haptic.select(); onChange(v); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ minHeight: 44, paddingHorizontal: on ? 18 : 12, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: on ? O.card : 'transparent' }}>
              {on && dot && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: O.ink }} />}
              <T w={on ? '500' : '400'} style={{ color: on ? O.ink : O.soft, fontSize: 18, lineHeight: 24 }}>{label}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      {onSearch && (
        <Pressable onPress={onSearch} accessibilityRole="button" accessibilityLabel="חיפוש" hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="search" size={24} color={O.faint} />
        </Pressable>
      )}
    </View>
  );
}

/** A round count on a face: how many things wait. */
export const Count = ({ n }: { n: number }) => (n > 0 ? (
  <View style={{ minWidth: 30, height: 22, borderRadius: 11, backgroundColor: O.badge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, borderWidth: 2, borderColor: O.ground }}>
    <T w="600" style={{ color: '#fff', fontSize: 13, lineHeight: 17 }}>{n > 99 ? '99+' : n}</T>
  </View>
) : null);

export const Verified = ({ size = 16 }: { size?: number }) => (
  <View accessibilityLabel="בעלות אומתה" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: O.blue, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name="check" size={size * 0.75} color="#fff" />
  </View>
);

/**
 * Layer — what opens over the app. On a phone it comes up from the bottom; on a wide screen it is a card
 * in the middle. A tap outside closes it.
 */
export function Layer({ title, onClose, children, full, tall, foot }: { title?: string; onClose: () => void; children: React.ReactNode; full?: boolean; tall?: boolean; foot?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const big = wide(width);
  const k = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(k, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, [k]);
  const close = () => Animated.timing(k, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: ND }).start(() => onClose());
  const lift = k.interpolate({ inputRange: [0, 1], outputRange: [big ? 24 : height * 0.5, 0] });
  const maxH = full ? height - insets.top - 12 : big ? Math.min(height - 80, 760) : height - insets.top - 40;
  useEffect(() => {
    if (!isWeb) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  return (
    <View {...rtlProps} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 70, justifyContent: big ? 'center' : 'flex-end', alignItems: 'center' }}>
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: O.scrim, opacity: k }}>
        <Pressable accessibilityLabel="סגירה" onPress={close} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={{
        width: '100%', maxWidth: big ? 560 : undefined, maxHeight: maxH, minHeight: tall || full ? maxH : undefined, backgroundColor: O.ground,
        borderRadius: big ? 36 : undefined, borderTopLeftRadius: 36, borderTopRightRadius: 36, overflow: 'hidden',
        opacity: big ? k : 1, transform: [{ translateY: lift }], paddingBottom: big ? 18 : insets.bottom + 12,
      }}>
        {!big && <View style={{ alignSelf: 'center', width: 54, height: 6, borderRadius: 3, backgroundColor: '#C9C7C1', marginTop: 10 }} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: big ? 22 : 12, paddingBottom: 8, gap: 12 }}>
          <View style={{ flex: 1 }}>{!!title && <Title size={28}>{title}</Title>}</View>
          <Round onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: 20, gap: 14 }}>
          {children}
        </ScrollView>
        {foot && <View style={{ paddingHorizontal: 22, paddingTop: 6 }}>{foot}</View>}
      </Animated.View>
    </View>
  );
}
