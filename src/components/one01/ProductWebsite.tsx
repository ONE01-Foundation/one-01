/**
 * ProductWebsite — the "Website" add-on: a full product landing page (Winzi-style),
 * generated for each product and previewed inside ONE01 so the owner can later buy and
 * edit it. This is the SKELETON per the agreed structure:
 *   1. Hero (logo + big headline + subtitle + CTA + floating art + scroll chevron)
 *   2. A sticky top bar that fades in on scroll — logo one side, CTA the other
 *   3. A transparent connector line down into a 3+ step explainer (alternating text/visual)
 *   4. An outro (tagline + stats)
 *   5. A footer (logo + links + copyright)
 *
 * Themed from the product's own dark canvas + accent. Responsive (two-column on wide,
 * stacked on phone). Content lives in WEBSITES and is meant to become editable later.
 */
import React, { useRef, useId } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { OneMark, WinziMark, MixStarMark, XitMark, SodexMark, One01Mark, ExitIcon } from './brand';
import { PRODUCTS, type ProductId, type MarkId } from '../../data/one01/platform';

/** A soft radial brand glow (unique gradient id per instance — web shares the SVG DOM). */
function Glow({ color, w, h, cx = '50%', cy = '50%', r = '50%', opacity = 0.25, style }: { color: string; w: number; h: number; cx?: string; cy?: string; r?: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const id = `glow-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width={w} height={h} style={[{ position: 'absolute' }, style]} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} cx={cx} cy={cy} r={r}>
          <Stop offset="0" stopColor={color} stopOpacity={String(opacity)} />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill={`url(#${id})`} />
    </Svg>
  );
}

function Mark({ mark, size }: { mark: MarkId; size: number }) {
  switch (mark) {
    case 'one': return <OneMark size={size} color="#FFFFFF" eye="#0A0A0A" />;
    case 'winzi': return <WinziMark size={size} />;
    case 'mixstar': return <MixStarMark size={size} />;
    case 'xit': return <XitMark size={size} />;
    case 'sodex': return <SodexMark size={size} color="#FFFFFF" />;
    default: return <One01Mark size={size} color="#FFFFFF" />;
  }
}

interface SiteStat { icon: string; value: string; label: string; }
interface SiteSection { title: string; body: string; art: string[] }
export interface SiteContent {
  headline: string; highlight: string; subtitle: string; cta: string;
  heroArt: string[];
  sections: SiteSection[];
  outro: { pre: string; highlight: string; stats: SiteStat[] };
  footer: string[];
}

export const WEBSITES: Record<ProductId, SiteContent> = {
  winzi: {
    headline: 'PLAY TO', highlight: 'WIN.', subtitle: 'Turn your skill into cash with live competitive games.', cta: 'Play',
    heroArt: ['⚽', '👑', '🧩', '♟️', '💵', '⏰', '₿', '💸'],
    sections: [
      { title: 'Play', body: 'Jump into 1v1 battles, join tournaments, or set up custom games. Play for fun or play for cash.', art: ['✈️', '🏎️', '👾', '🔫', '🪖', '🏀'] },
      { title: 'Trade', body: 'Collect unique skins. Buy low, sell high, and flip for profit — with limited supplies, each one is a trading opportunity.', art: ['🧑‍🚀', '🐱', '🤠', '🧟'] },
      { title: 'Win', body: 'Cash out on your skills. Deposit with cash, credit, or crypto, compete, earn rewards, and cash out anytime.', art: ['🎯', '💵', '🏆'] },
    ],
    outro: { pre: 'Ready Set', highlight: 'WIN', stats: [{ icon: '👤', value: '24k', label: 'Players' }, { icon: '⚡', value: '2.6m', label: 'Matches' }, { icon: '🏆', value: '$4m', label: 'Wins' }] },
    footer: ['About', 'Support', 'Legal'],
  },
  one: {
    headline: 'ONE REPRESENTS', highlight: 'YOU.', subtitle: 'Your digital self — it speaks for you and reveals only what you allow.', cta: 'Meet ONE',
    heroArt: ['🤝', '🪪', '◎', '✨', '🔒', '💬'],
    sections: [
      { title: 'Represent', body: 'ONE speaks for you across every service — sharing only what you choose, nothing more.', art: ['🪪', '🔒'] },
      { title: 'Process', body: 'Turn what you need into living processes ONE drives for you, start to finish.', art: ['◎', '📦', '✅'] },
      { title: 'Disclose', body: 'Decide what each provider sees — open, ask, or private, per field.', art: ['👁️', '🤝'] },
    ],
    outro: { pre: 'One You,', highlight: 'Everywhere', stats: [{ icon: '👤', value: '2m', label: 'People' }, { icon: '◎', value: '40m', label: 'Processes' }, { icon: '🛡️', value: '99%', label: 'Private' }] },
    footer: ['About', 'Privacy', 'Legal'],
  },
  mixstar: {
    headline: 'RUN THE', highlight: 'SHOW.', subtitle: 'Watch AI reality TV and change the story with your vote.', cta: 'Watch',
    heroArt: ['🎥', '🍿', '🗳️', '✨', '🎬', '⭐'],
    sections: [
      { title: 'Watch', body: 'Interactive AI reality shows, airing live around the clock.', art: ['🎬', '🎭', '🎤'] },
      { title: 'Vote', body: 'Your calls move the story — and the odds — in real time.', art: ['🗳️', '📈'] },
      { title: 'Win', body: 'Back the right outcome and earn as the show unfolds.', art: ['🏆', '💵'] },
    ],
    outro: { pre: 'Lights, Camera,', highlight: 'VOTE', stats: [{ icon: '👤', value: '1.2m', label: 'Viewers' }, { icon: '🎬', value: '320', label: 'Shows' }, { icon: '🗳️', value: '8m', label: 'Votes' }] },
    footer: ['About', 'Support', 'Legal'],
  },
  xit: {
    headline: 'TRADE THE', highlight: 'TRENDS.', subtitle: 'Meme coins organized by the news — hedged, clear, on ONE01.', cta: 'Trade',
    heroArt: ['🪙', '📈', '🔥', '🧥', '♾️', '🐸'],
    sections: [
      { title: 'Track', body: 'Tokens grouped by trending topic — politics, tech, animals, culture.', art: ['🏛️', '💻', '🐸'] },
      { title: 'Trade', body: 'Capped downside, clean rails. Buy and sell the headline itself.', art: ['📈', '🛡️'] },
      { title: 'Win', body: 'Catch the next move first and cash out anytime.', art: ['🔥', '💵'] },
    ],
    outro: { pre: 'Ride the', highlight: 'HYPE', stats: [{ icon: '👤', value: '180k', label: 'Traders' }, { icon: '⚡', value: '$12m', label: 'Volume' }, { icon: '🪙', value: '2.4k', label: 'Tokens' }] },
    footer: ['About', 'Risk', 'Legal'],
  },
  sodex: {
    headline: 'KNOWLEDGE,', highlight: 'ALIVE.', subtitle: 'People and eras — interpretation, chidushim, and sources. Learn, or teach.', cta: 'Explore',
    heroArt: ['📚', '✡️', '🎓', '💡', '🔬', '📜'],
    sections: [
      { title: 'Learn', body: 'Living cards on the minds and eras that shaped us.', art: ['📖', '🧠'] },
      { title: 'Teach', body: 'Open a session on any topic or era — and earn on ONE01.', art: ['🎓', '💡'] },
      { title: 'Contribute', body: 'Add your chidush and sources — knowledge that grows with the community.', art: ['✍️', '📜'] },
    ],
    outro: { pre: 'Learn and', highlight: 'EARN', stats: [{ icon: '👤', value: '90k', label: 'Scholars' }, { icon: '📚', value: '12k', label: 'Topics' }, { icon: '🎓', value: '45k', label: 'Sessions' }] },
    footer: ['About', 'Sources', 'Legal'],
  },
};

// floating hero-art positions (as % of the hero box), tuned to feel scattered like the ref
const ART_POS = [
  { top: '20%', left: '22%', size: 34, rot: '-12deg' },
  { top: '16%', left: '68%', size: 40, rot: '14deg' },
  { top: '40%', left: '10%', size: 30, rot: '8deg' },
  { top: '38%', left: '82%', size: 36, rot: '-10deg' },
  { top: '60%', left: '24%', size: 32, rot: '10deg' },
  { top: '64%', left: '72%', size: 34, rot: '-8deg' },
  { top: '30%', left: '46%', size: 24, rot: '6deg' },
  { top: '72%', left: '48%', size: 22, rot: '-6deg' },
];

export function ProductWebsite({ productId, onClose }: { productId: ProductId; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 820;
  const p = PRODUCTS[productId];
  const c = p.canvas;
  const accent = p.accent;
  const accentFg = accent === '#F9D800' ? '#000' : '#fff';
  const site = WEBSITES[productId];
  const heroH = Math.max(560, height);

  const scrollY = useRef(new Animated.Value(0)).current;
  const barOpacity = scrollY.interpolate({ inputRange: [heroH * 0.5, heroH * 0.78], outputRange: [0, 1], extrapolate: 'clamp' });
  const barTranslate = scrollY.interpolate({ inputRange: [heroH * 0.5, heroH * 0.78], outputRange: [-12, 0], extrapolate: 'clamp' });

  const colW = wide ? Math.min(width, 1120) : width;
  const artCount = wide ? site.heroArt.length : Math.min(5, site.heroArt.length);

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      {/* sticky top bar — fades in on scroll: logo one side, CTA the other */}
      <Animated.View style={[styles.bar, { paddingTop: insets.top, backgroundColor: `${c.bg}EE`, borderBottomColor: c.border, opacity: barOpacity, transform: [{ translateY: barTranslate }] }]} pointerEvents="box-none">
        <View style={[styles.barInner, { width: colW }]}>
          <View style={styles.barBrand}>
            <Mark mark={p.mark} size={22} />
            <Text style={[styles.barName, { color: c.text }]}>{p.name}</Text>
          </View>
          <View style={styles.flex} />
          <Pressable style={[styles.barCta, { backgroundColor: accent }]}><Text style={[styles.barCtaTxt, { color: accentFg }]}>{site.cta}</Text></Pressable>
        </View>
      </Animated.View>

      {/* close (preview) */}
      <Pressable onPress={onClose} hitSlop={10} style={[styles.close, { top: insets.top + 10, backgroundColor: `${c.surface}CC` }]}>
        <ExitIcon size={14} color={c.text} />
      </Pressable>

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        contentContainerStyle={{ alignItems: 'center', paddingBottom: insets.bottom + 40 }}
      >
        {/* ── hero ── */}
        <View style={[styles.hero, { height: heroH, width }]}>
          <Glow color={accent} w={width} h={Math.round(heroH * 0.75)} cx="50%" cy="28%" r="55%" opacity={0.22} style={{ top: 0 }} />
          {site.heroArt.slice(0, artCount).map((emoji, i) => {
            const pos = ART_POS[i] ?? ART_POS[0];
            return <Text key={i} style={[styles.heroArt, { top: pos.top as unknown as number, left: pos.left as unknown as number, fontSize: pos.size, transform: [{ rotate: pos.rot }] }]} allowFontScaling={false}>{emoji}</Text>;
          })}
          <View style={styles.heroCenter}>
            <View style={styles.heroLogo}><Mark mark={p.mark} size={wide ? 40 : 34} /><Text style={[styles.heroWordmark, { color: c.text }]}>{p.name}</Text></View>
            <Text style={[styles.heroHeadline, { color: c.text, fontSize: wide ? 64 : 40 }]} allowFontScaling={false}>
              {site.headline} <Text style={{ color: accent }}>{site.highlight}</Text>
            </Text>
            <Text style={[styles.heroSub, { color: c.muted, maxWidth: wide ? 560 : 320 }]}>{site.subtitle}</Text>
            <Pressable style={[styles.heroCta, { backgroundColor: accent }]}><Text style={[styles.heroCtaTxt, { color: accentFg }]}>{site.cta}</Text></Pressable>
          </View>
          <Text style={[styles.chevron, { color: c.muted }]}>⌄</Text>
        </View>

        {/* ── transparent connector line into the explainer ── */}
        <LinearGradient colors={[`${accent}00`, `${accent}66`, `${c.bg}00`]} style={styles.connector} />

        {/* ── explainer: 3+ alternating steps ── */}
        <View style={{ width: colW, paddingHorizontal: wide ? 40 : 22 }}>
          {site.sections.map((s, i) => {
            const flip = i % 2 === 1; // alternate sides on wide
            const textCol = (
              <View style={[styles.col, wide && styles.colWide]}>
                <Text style={[styles.secTitle, { color: c.text }]}>{s.title}</Text>
                <Text style={[styles.secBody, { color: c.muted }]}>{s.body}</Text>
              </View>
            );
            const visCol = (
              <View style={[styles.col, wide && styles.colWide, styles.visWrap]}>
                {s.art.map((a, j) => (
                  <LinearGradient key={j} colors={[`${accent}2E`, `${c.surface}`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.visTile, { borderColor: c.border }]}>
                    <Text style={styles.visEmoji} allowFontScaling={false}>{a}</Text>
                  </LinearGradient>
                ))}
              </View>
            );
            return (
              <View key={i} style={[styles.section, wide && styles.sectionWide]}>
                {wide ? (flip ? <>{visCol}{textCol}</> : <>{textCol}{visCol}</>) : <>{textCol}{visCol}</>}
              </View>
            );
          })}
        </View>

        {/* ── outro ── */}
        <View style={[styles.outro, { width: colW }]}>
          <Text style={[styles.outroTitle, { color: c.text }]}>{site.outro.pre} <Text style={{ color: accent }}>{site.outro.highlight}</Text></Text>
          <View style={styles.statsRow}>
            {site.outro.stats.map((st) => (
              <View key={st.label} style={styles.stat}>
                <View style={styles.statTop}><Text style={styles.statIcon}>{st.icon}</Text><Text style={[styles.statLabel, { color: c.muted }]}>{st.label}</Text></View>
                <Text style={[styles.statValue, { color: c.text }]}>{st.value}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── footer ── */}
        <View style={styles.footer}>
          <Glow color={accent} w={300} h={260} opacity={0.33} style={{ top: -70, left: '50%', marginLeft: -150 }} />
          <Mark mark={p.mark} size={30} />
          <View style={styles.footLinks}>
            {site.footer.map((l) => <Text key={l} style={[styles.footLink, { color: c.muted }]}>{l}</Text>)}
          </View>
          <Text style={[styles.footCopy, { color: c.muted }]}>© One01 Foundation</Text>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  flex: { flex: 1 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  barInner: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 20, alignSelf: 'center' },
  barBrand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barName: { fontSize: 17, fontWeight: '900', letterSpacing: 0.5 },
  barCta: { paddingHorizontal: 20, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  barCtaTxt: { fontSize: 14, fontWeight: '800' },
  close: { position: 'absolute', left: 16, zIndex: 20, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  hero: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroArt: { position: 'absolute', opacity: 0.9 },
  heroCenter: { alignItems: 'center', paddingHorizontal: 24 },
  heroLogo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 22 },
  heroWordmark: { fontSize: 26, fontWeight: '900', letterSpacing: 1 },
  heroHeadline: { fontWeight: '900', letterSpacing: -1, textAlign: 'center', lineHeight: undefined },
  heroSub: { fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 16 },
  heroCta: { marginTop: 26, paddingHorizontal: 34, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  heroCtaTxt: { fontSize: 16, fontWeight: '800' },
  chevron: { position: 'absolute', bottom: 28, fontSize: 30, fontWeight: '400' },

  connector: { width: 2, height: 90, borderRadius: 1 },

  section: { paddingVertical: 34 },
  sectionWide: { flexDirection: 'row', alignItems: 'center', gap: 40, paddingVertical: 56 },
  col: { marginTop: 12 },
  colWide: { flex: 1, marginTop: 0 },
  secTitle: { fontSize: 32, fontWeight: '900', letterSpacing: -0.5 },
  secBody: { fontSize: 15.5, lineHeight: 23, marginTop: 12, maxWidth: 420 },
  visWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  visTile: { width: 104, height: 104, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  visEmoji: { fontSize: 44 },

  outro: { alignItems: 'center', paddingVertical: 70, paddingHorizontal: 24 },
  outroTitle: { fontSize: 32, fontWeight: '900', textAlign: 'center', letterSpacing: -0.5 },
  statsRow: { flexDirection: 'row', gap: 40, marginTop: 40, flexWrap: 'wrap', justifyContent: 'center' },
  stat: { alignItems: 'center', minWidth: 90 },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statIcon: { fontSize: 15 },
  statLabel: { fontSize: 13.5, fontWeight: '600' },
  statValue: { fontSize: 26, fontWeight: '900', marginTop: 8 },

  footer: { alignItems: 'center', paddingVertical: 36, gap: 14 },
  footLinks: { flexDirection: 'row', gap: 26 },
  footLink: { fontSize: 13.5, fontWeight: '600' },
  footCopy: { fontSize: 12, marginTop: 4 },
});
