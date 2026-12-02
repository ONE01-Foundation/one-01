/**
 * OneWorld — your personal ONE home: the world BEFORE any platform.
 *
 * Here you haven't entered anything. You're with YOUR ONE — it runs everything for you and
 * guards your privacy. From here you see ALL your active things and ONE's recommendations
 * across every platform, WITHOUT entering any of them. When you choose to enter a platform,
 * your ONE goes in with you to talk to that platform's ONE (its live terminal / API).
 */
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { LivingOrb } from './LivingOrb';
import { OneMark, WinziMark, MixStarMark, XitMark, SodexMark, One01Mark, ExitIcon } from './brand';
import type { MarkId } from '../../data/one01/platform';
import { HOME, PRODUCTS, type ProductId, type HomeItem } from '../../data/one01/platform';
import type { DetailKind } from './DetailPage';
import { useOne01PlatformStore, dayChangePct } from '../../stores/one01PlatformStore';
import { haptic } from '../../utils/haptics';

// your ONE's private space — calm + neutral; platforms bring their own colour as accents
const WT = { bg: '#0A0B10', surface: '#15171F', surface2: '#1E212B', text: '#ECEEF4', muted: '#878E9E', border: '#242834' };
const ONE_TEAL = '#2ED8A7';
const ONE01_ACCENT = '#7C9CF5'; // ONE01 (the factory) isn't a ProductId — give it its own soft indigo badge

function PMark({ mark, size }: { mark: MarkId; size: number }) {
  switch (mark) {
    case 'one': return <OneMark size={size} color="#FFFFFF" eye="#0A0A0A" />;
    case 'winzi': return <WinziMark size={size} />;
    case 'mixstar': return <MixStarMark size={size} />;
    case 'xit': return <XitMark size={size} />;
    case 'sodex': return <SodexMark size={size} color="#FFFFFF" />;
    default: return <One01Mark size={size} color="#FFFFFF" />;
  }
}

interface Row { key: string; emoji: string; title: string; sub: string; accent: string; badge: string; onPress?: () => void; }

// which platforms your ONE can walk you into
const PLATFORMS: ProductId[] = ['one', 'winzi', 'xit', 'sodex', 'mixstar'];

export function OneWorld({ onClose, onEnter, onOpenItem, onTalk }: {
  onClose: () => void;
  onEnter: (id: ProductId) => void;
  onOpenItem: (kind: DetailKind, item: HomeItem, themeId: ProductId) => void;
  onTalk: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const colW = wide ? Math.min(width - 80, 760) : width;
  const positions = useOne01PlatformStore((s) => s.positions);
  const ventures = useOne01PlatformStore((s) => s.ventures);
  const creations = useOne01PlatformStore((s) => s.creations);
  const displayName = useOne01PlatformStore((s) => s.displayName);
  const name = displayName?.trim() || 'you';

  // everything ONE is carrying for you right now — pulled from your real activity across apps
  const active: Row[] = useMemo(() => {
    const out: Row[] = [];
    Object.keys(positions).forEach((id) => {
      const tok = HOME.xit?.items.find((i) => i.id === id);
      if (tok) {
        const c = dayChangePct(id);
        out.push({ key: `pos-${id}`, emoji: tok.emoji ?? '🪙', title: tok.title, sub: `${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(1)}% · your bag`, accent: PRODUCTS.xit.accent, badge: 'Xit', onPress: () => onOpenItem('project', { ...tok, product: 'xit' }, 'xit') });
      }
    });
    ventures.forEach((v) => out.push({ key: `vt-${v.id}`, emoji: v.emoji, title: v.name, sub: `${v.status} · venture`, accent: ONE01_ACCENT, badge: 'ONE01' }));
    creations.forEach((c) => out.push({ key: `cr-${c.id}`, emoji: c.emoji, title: c.title, sub: 'earning for you', accent: ONE01_ACCENT, badge: 'ONE01' }));
    // ONE is always moving a couple of real-world processes for you
    (HOME.one?.items ?? []).slice(0, 3).forEach((it) => out.push({ key: `pr-${it.id}`, emoji: it.emoji ?? '◎', title: it.title, sub: 'ONE is handling it', accent: PRODUCTS.one.accent, badge: 'ONE', onPress: () => onOpenItem('process', it, 'one') }));
    return out;
  }, [positions, ventures, creations, onOpenItem]);

  // what ONE suggests from across your world — one pick per platform, opened without entering
  const recs: Row[] = useMemo(() => {
    const out: Row[] = [];
    const xit = HOME.xit?.items ?? [];
    if (xit.length) {
      let b = xit[0]; let ba = Math.abs(dayChangePct(b.id));
      for (const t of xit) { const a = Math.abs(dayChangePct(t.id)); if (a > ba) { b = t; ba = a; } }
      const c = dayChangePct(b.id);
      out.push({ key: `rx`, emoji: b.emoji ?? '🪙', title: `Trade ${b.title}`, sub: `${c >= 0 ? '+' : ''}${c.toFixed(1)}% · moving now`, accent: PRODUCTS.xit.accent, badge: 'Xit', onPress: () => onOpenItem('project', { ...b, product: 'xit' }, 'xit') });
    }
    const game = HOME.winzi?.items[2];
    if (game) out.push({ key: `rw`, emoji: game.emoji ?? '🎮', title: `Play ${game.title}`, sub: 'quick match · win cash', accent: PRODUCTS.winzi.accent, badge: 'Winzi', onPress: () => onOpenItem('game', game, 'winzi') });
    const topic = HOME.sodex?.items[0];
    if (topic) out.push({ key: `rs`, emoji: topic.emoji ?? '📚', title: `Learn ${topic.title}`, sub: 'a living card', accent: PRODUCTS.sodex.accent, badge: 'Sodex', onPress: () => onOpenItem('knowledge', topic, 'sodex') });
    const show = HOME.mixstar?.items.find((s) => s.live) ?? HOME.mixstar?.items[0];
    if (show) out.push({ key: `rm`, emoji: show.emoji ?? '📺', title: `Watch ${show.title}`, sub: 'live · your vote counts', accent: PRODUCTS.mixstar.accent, badge: 'MixStar', onPress: () => onOpenItem('show', show, 'mixstar') });
    return out;
  }, [onOpenItem]);

  const Section = ({ title, hint, rows }: { title: string; hint: string; rows: Row[] }) => (
    <View style={styles.section}>
      <Text style={[styles.secTitle, { color: WT.text }]}>{title}</Text>
      <Text style={[styles.secHint, { color: WT.muted }]}>{hint}</Text>
      <View style={styles.rows}>
        {rows.map((r) => (
          <Pressable key={r.key} onPress={r.onPress ? () => { haptic.select(); r.onPress!(); } : undefined} style={({ pressed }) => [styles.row, { backgroundColor: WT.surface, borderColor: WT.border }, pressed && r.onPress && { opacity: 0.8 }]}>
            <View style={[styles.rowArt, { backgroundColor: `${r.accent}1F` }]}><Text style={styles.rowEmoji} allowFontScaling={false}>{r.emoji}</Text></View>
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: WT.text }]} numberOfLines={1}>{r.title}</Text>
              <Text style={[styles.rowSub, { color: WT.muted }]} numberOfLines={1}>{r.sub}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: `${r.accent}22` }]}><Text style={[styles.badgeTxt, { color: r.accent }]}>{r.badge}</Text></View>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: WT.bg }]}>
      <Pressable onPress={onClose} hitSlop={10} style={[styles.close, { top: insets.top + 10, backgroundColor: WT.surface }]}><ExitIcon size={14} color={WT.text} /></Pressable>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }}>
        <View style={{ width: colW, paddingHorizontal: 20 }}>
          {/* hero — you, with your ONE */}
          <View style={styles.hero}>
            <LivingOrb size={92} color={ONE_TEAL} />
            <Text style={[styles.heroHi, { color: WT.text }]}>Hi {name} — I've got things from here.</Text>
            <View style={styles.privacy}><View style={styles.privDot} /><Text style={[styles.privTxt, { color: WT.muted }]}>Your ONE · shares only what you allow</Text></View>
            <Pressable onPress={() => { haptic.press(); onTalk(); }} style={[styles.talk, { backgroundColor: WT.surface, borderColor: WT.border }]}>
              <Text style={[styles.talkTxt, { color: WT.muted }]}>Talk to ONE…</Text>
              <View style={[styles.talkSend, { backgroundColor: ONE_TEAL }]}><Text style={styles.talkSendTxt}>↑</Text></View>
            </Pressable>
          </View>

          {active.length > 0 && <Section title="Happening for you" hint="everything ONE is carrying across your platforms — right here" rows={active} />}
          {recs.length > 0 && <Section title="ONE suggests" hint="picks from across your world — open them without entering" rows={recs} />}

          {/* platforms — enter WITH ONE */}
          <View style={styles.section}>
            <Text style={[styles.secTitle, { color: WT.text }]}>Your platforms</Text>
            <Text style={[styles.secHint, { color: WT.muted }]}>enter one and ONE goes in with you — to talk to its ONE</Text>
            <View style={styles.platGrid}>
              {PLATFORMS.map((id) => {
                const p = PRODUCTS[id];
                return (
                  <Pressable key={id} onPress={() => { haptic.select(); onEnter(id); }} style={({ pressed }) => [styles.plat, { backgroundColor: WT.surface, borderColor: WT.border }, pressed && { opacity: 0.85 }]}>
                    <View style={[styles.platMark, { backgroundColor: '#0E0F14' }]}><PMark mark={p.mark} size={30} /></View>
                    <Text style={[styles.platName, { color: WT.text }]} numberOfLines={1}>{p.name}</Text>
                    <Text style={[styles.platEnter, { color: p.accent }]}>Enter with ONE ›</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  flex: { flex: 1 },
  close: { position: 'absolute', left: 16, zIndex: 20, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  hero: { alignItems: 'center', paddingTop: 20, paddingBottom: 8 },
  heroHi: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center', marginTop: 18, maxWidth: 320 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  privDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ONE_TEAL },
  privTxt: { fontSize: 12.5, fontWeight: '600' },
  talk: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 420, alignSelf: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingLeft: 18, paddingRight: 6, height: 50, marginTop: 20 },
  talkTxt: { flex: 1, fontSize: 15 },
  talkSend: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  talkSendTxt: { color: '#06281F', fontSize: 19, fontWeight: '800' },

  section: { marginTop: 32 },
  secTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  secHint: { fontSize: 13, marginTop: 3, marginBottom: 14, lineHeight: 18 },
  rows: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 11 },
  rowArt: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowEmoji: { fontSize: 24 },
  rowTitle: { fontSize: 15.5, fontWeight: '800' },
  rowSub: { fontSize: 12.5, marginTop: 2, fontVariant: ['tabular-nums'] },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeTxt: { fontSize: 11.5, fontWeight: '800' },

  platGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  plat: { width: 150, flexGrow: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, gap: 8 },
  platMark: { width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  platName: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  platEnter: { fontSize: 12.5, fontWeight: '800' },
});
