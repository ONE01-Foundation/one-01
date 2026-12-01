/**
 * PillRow — the one modular pill/tab row used everywhere: home categories, drawer
 * categories, wallet tabs (Assets/History), profile tabs (Posts/Notifications/Bio).
 * Horizontal, scroll-the-active-pill-into-focus, with a soft transparent edge-fade on
 * both sides (web mask). One place to restyle them all (and to later drive from an add-on).
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, ScrollView, Platform, StyleSheet } from 'react-native';
import type { ShellTheme } from '../../data/one01/platform';
import { haptic } from '../../utils/haptics';

export interface PillItem { id: string; label: string; emoji?: string; }

export function PillRow({ th, items, value, onChange, leading, trailing, style }: {
  th: ShellTheme;
  items: PillItem[];
  value: string;
  onChange: (id: string) => void;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  style?: object;
}) {
  const scRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const posX = useRef<Record<string, number>>({});
  useEffect(() => {
    const x = posX.current[value];
    if (x != null) scRef.current?.scrollTo({ x: Math.max(0, x - 44), animated: true });
  }, [value]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      const node = (scRef.current as unknown as { getScrollableNode?: () => { style?: Record<string, string> } } | null)?.getScrollableNode?.();
      if (node?.style) {
        const m = 'linear-gradient(to right, transparent 0, #000 18px, #000 calc(100% - 44px), transparent 100%)';
        node.style.maskImage = m;
        (node.style as Record<string, string>).WebkitMaskImage = m;
      }
    } catch { /* non-web */ }
  }, []);
  const fg = th.accent === '#F9D800' ? '#000' : '#fff';
  return (
    <View style={[styles.row, style]}>
      {leading}
      <ScrollView ref={scRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll} style={styles.flex}>
        {items.map((c) => {
          const on = c.id === value;
          return (
            <Pressable key={c.id} onLayout={(e) => { posX.current[c.id] = e.nativeEvent.layout.x; }} onPress={() => { haptic.select(); onChange(c.id); }} style={[styles.pill, { backgroundColor: on ? th.accent : 'transparent', borderColor: on ? 'transparent' : th.border }]}>
              {c.emoji ? <Text style={{ fontSize: 14 }}>{c.emoji}</Text> : null}
              <Text style={[styles.pillTxt, { color: on ? fg : th.muted }]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scroll: { gap: 8, paddingRight: 36, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  pillTxt: { fontSize: 13, fontWeight: '800' },
});
