/**
 * DetailPage — one App-Store-style detail page used for every tappable home
 * item and Market listing, adapting by `kind`:
 *   • project — a product (Winzi/MixStar/Xit…): Open + an Invest panel that lets
 *     you buy/sell virtual shares of the project at a live, fluctuating price.
 *   • market  — a Market listing: Get (debits credits), "What's included".
 *   • game    — a Winzi game: Play, game modes + leaderboard.
 *   • show    — a MixStar series: Watch, episodes + contestants.
 *   • process — a ONE process: Continue, steps.
 * Hero (icon + name + CTA), a stat strip, a screenshots gallery, an About
 * paragraph, and a kind-specific section + ratings. Themed by the current shell.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, Platform, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import {
  One01Mark, OneMark, WinziMark, MixStarMark, XitMark, SodexMark, DargWinMark, ExitIcon,
} from './brand';
import { PRODUCTS, KNOWLEDGE, type ShellTheme, type MarkId, type HomeItem, type ProductId } from '../../data/one01/platform';
import { PillRow } from './PillRow';
import { useOne01PlatformStore, livePrice, priceSeries, dayChangePct, APP_SEED_BALANCES } from '../../stores/one01PlatformStore';
import { haptic } from '../../utils/haptics';

export type DetailKind = 'project' | 'game' | 'show' | 'process' | 'market' | 'knowledge';

const DARK_TILE = '#131317';

function Mark({ mark, size }: { mark: MarkId; size: number }) {
  switch (mark) {
    case 'one': return <OneMark size={size} color="#FFFFFF" eye="#0A0A0A" />;
    case 'winzi': return <WinziMark size={size} />;
    case 'mixstar': return <MixStarMark size={size} />;
    case 'xit': return <XitMark size={size} />;
    case 'sodex': return <SodexMark size={size} color="#FFFFFF" />;
    case 'dargwin': return <DargWinMark size={size} />;
    case 'one01': default: return <One01Mark size={size} color="#FFFFFF" />;
  }
}

/* small deterministic rating so a given item is stable */
function ratingFor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 1000;
  return 4.3 + (h % 7) / 10; // 4.3–4.9
}

function Stars({ value, color }: { value: number; color: string }) {
  const full = Math.round(value);
  return <Text style={{ color, fontSize: 13, letterSpacing: 1 }}>{'★★★★★'.slice(0, full)}{'☆☆☆☆☆'.slice(0, 5 - full)}</Text>;
}

/* ─────────────────────────── mini price chart ─────────────────────────── */

function MiniChart({ series, color, h = 58 }: { series: number[]; color: string; h?: number }) {
  const w = 320;
  const max = Math.max(...series);
  const min = Math.min(...series);
  const span = max - min || 1;
  const pts = series.map((v, i) => [(i / (series.length - 1)) * w, h - ((v - min) / span) * (h - 10) - 5] as const);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${w} ${h} L0 ${h} Z`;
  return (
    <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <Path d={area} fill={color} opacity={0.15} />
      <Path d={line} stroke={color} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

/* a product's @handle from its name, e.g. "ONE Pay" → "onepay" */
function linkHandle(name: string): string { return name.toLowerCase().replace(/[^a-z0-9]/g, ''); }

/* one outward link chip (website / socials) on a product detail */
function LinkChip({ th, accent, accentFg, emoji, label, primary, onPress }: { th: ShellTheme; accent: string; accentFg: string; emoji: string; label: string; primary?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={() => { haptic.select(); onPress?.(); }} style={({ pressed }) => [styles.linkChip, primary ? { backgroundColor: accent, borderColor: accent } : { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.8 }]}>
      <Text style={styles.linkEmoji} allowFontScaling={false}>{emoji}</Text>
      <Text style={[styles.linkTxt, { color: primary ? accentFg : th.text }]}>{label}</Text>
    </Pressable>
  );
}

/* ─────────────────────────── token market helpers (Xit) ─────────────────────────── */

/** Parse a market-cap label like "$614K" / "$1.0M" into a number. */
function parseMcap(label?: string): number {
  if (!label) return 0;
  const m = label.replace(/[$,\s]/g, '').match(/^([\d.]+)([KMB]?)$/i);
  if (!m) return parseFloat(label.replace(/[^0-9.]/g, '')) || 0;
  const n = parseFloat(m[1]) || 0;
  const u = m[2].toUpperCase();
  return n * (u === 'B' ? 1e9 : u === 'M' ? 1e6 : u === 'K' ? 1e3 : 1);
}

/** Compact USD, e.g. 614000 → "$614K", 1_000_000 → "$1.0M". */
function fmtUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return `$${Math.round(n)}`;
}

/** Compact count, e.g. 9200 → "9.2K". */
function fmtCount(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

function hashId(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/* ─────────────────────────── invest panel (project) ─────────────────────────── */

function InvestPanel({ th, item, accent, onToast }: { th: ShellTheme; item: HomeItem; accent: string; onToast?: (m: string) => void }) {
  const positions = useOne01PlatformStore((s) => s.positions);
  const balance = useOne01PlatformStore((s) => s.balance);
  const invest = useOne01PlatformStore((s) => s.invest);
  const divest = useOne01PlatformStore((s) => s.divest);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 2500);
    return () => clearInterval(t);
  }, []);
  const price = livePrice(item.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const series = useMemo(() => priceSeries(item.id), [item.id, tick]);
  const chg = dayChangePct(item.id);
  const up = chg >= 0;
  const chartColor = up ? '#22c55e' : '#ef4444';

  const pos = positions[item.id];
  const shares = pos?.shares ?? 0;
  const value = Math.round(shares * price);
  const plPct = pos && pos.avgCost > 0 ? ((price - pos.avgCost) / pos.avgCost) * 100 : 0;

  const [qty, setQty] = useState(1);
  const cost = qty * price;
  const canSell = shares >= qty;

  const buy = () => {
    if (invest(item.id, qty, price, `Invested · ${item.title}`)) { haptic.success(); onToast?.(`Bought ${qty} ${item.title} · −⟡${cost}`); }
    else { haptic.warning(); onToast?.('Not enough credits'); }
  };
  const sell = () => {
    if (divest(item.id, qty, price, `Sold · ${item.title}`)) { haptic.success(); onToast?.(`Sold ${qty} ${item.title} · +⟡${Math.round(qty * price)}`); }
    else { haptic.warning(); onToast?.('No shares to sell'); }
  };

  return (
    <>
      <View style={styles.secRow}>
        <Text style={[styles.secTitle, { color: th.text, marginTop: 0, paddingHorizontal: 0 }]}>Invest</Text>
        <View style={styles.flex} />
        <View style={styles.liveTag}><View style={styles.liveTagDot} /><Text style={[styles.liveTagTxt, { color: th.muted }]}>LIVE</Text></View>
      </View>
      <View style={[styles.investCard, { backgroundColor: th.surface, borderColor: th.border }]}>
        <View style={styles.investTop}>
          <View>
            <Text style={[styles.price, { color: th.text }]}>⟡ {price.toLocaleString()}</Text>
            <Text style={[styles.priceSub, { color: th.muted }]}>per share</Text>
          </View>
          <View style={styles.flex} />
          <View style={[styles.chgPill, { backgroundColor: up ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)' }]}>
            <Text style={[styles.chgTxt, { color: chartColor }]}>{up ? '▲' : '▼'} {Math.abs(chg).toFixed(2)}%</Text>
          </View>
        </View>

        <View style={{ marginTop: 10, marginHorizontal: -4 }}><MiniChart series={series} color={chartColor} /></View>

        {/* position */}
        <View style={[styles.posRow, { borderColor: th.border }]}>
          {shares > 0 ? (
            <>
              <View>
                <Text style={[styles.posLbl, { color: th.muted }]}>Your position</Text>
                <Text style={[styles.posVal, { color: th.text }]}>{shares} {shares === 1 ? 'share' : 'shares'} · ⟡{value.toLocaleString()}</Text>
              </View>
              <View style={styles.flex} />
              <Text style={[styles.posPl, { color: plPct >= 0 ? '#22c55e' : '#ef4444' }]}>{plPct >= 0 ? '+' : ''}{plPct.toFixed(1)}%</Text>
            </>
          ) : (
            <Text style={[styles.posEmpty, { color: th.muted }]}>You don't hold {item.title} yet — buy a share to start.</Text>
          )}
        </View>

        {/* quantity */}
        <View style={styles.qtyRow}>
          <Pressable onPress={() => { haptic.select(); setQty((q) => Math.max(1, q - 1)); }} style={[styles.stepBtn, { borderColor: th.border }]}><Text style={[styles.stepTxt, { color: th.text }]}>−</Text></Pressable>
          <View style={styles.qtyMid}>
            <Text style={[styles.qtyNum, { color: th.text }]}>{qty}</Text>
            <Text style={[styles.qtyLbl, { color: th.muted }]}>{qty === 1 ? 'share' : 'shares'}</Text>
          </View>
          <Pressable onPress={() => { haptic.select(); setQty((q) => Math.min(99, q + 1)); }} style={[styles.stepBtn, { borderColor: th.border }]}><Text style={[styles.stepTxt, { color: th.text }]}>+</Text></Pressable>
          <View style={styles.flex} />
          <Text style={[styles.balHint, { color: th.muted }]}>Balance ⟡{balance.toLocaleString()}</Text>
        </View>

        {/* buy / sell */}
        <View style={styles.tradeRow}>
          <Pressable onPress={buy} style={({ pressed }) => [styles.tradeBtn, { backgroundColor: accent }, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.tradeTxt, { color: accent === '#F9D800' ? '#000' : '#fff' }]}>Buy · ⟡{cost.toLocaleString()}</Text>
          </Pressable>
          <Pressable onPress={sell} disabled={!canSell} style={({ pressed }) => [styles.tradeBtn, styles.sellBtn, { borderColor: th.border }, !canSell && { opacity: 0.4 }, pressed && canSell && { opacity: 0.7 }]}>
            <Text style={[styles.tradeTxt, { color: th.text }]}>Sell</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}

/* ─────────────────────────── token trade panel (Xit meme-coins) ───────────────────────────
 * A proper news-driven meme-coin terminal (axiom-style): headline market cap, a live
 * price chart, 24h volume / liquidity / holders, and a Buy/Sell desk that trades by a
 * credit AMOUNT (with quick chips) instead of whole "shares". Backed by the same
 * positions store as InvestPanel, so a bag + P/L carry across the app. */
function TokenTradePanel({ th, item, accent, accentFg, onToast }: { th: ShellTheme; item: HomeItem; accent: string; accentFg: string; onToast?: (m: string) => void }) {
  const positions = useOne01PlatformStore((s) => s.positions);
  const mainBal = useOne01PlatformStore((s) => s.balance);
  const appBalances = useOne01PlatformStore((s) => s.appBalances);
  const buyToken = useOne01PlatformStore((s) => s.buyToken);
  const sellToken = useOne01PlatformStore((s) => s.sellToken);
  // the token desk spends the shell's own wallet (e.g. the Xit wallet shown in the header)
  const walletId = th.homeId;
  const balance = walletId === 'one01' ? mainBal : (appBalances?.[walletId] ?? APP_SEED_BALANCES[walletId] ?? 0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 2500);
    return () => clearInterval(t);
  }, []);
  const price = livePrice(item.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const series = useMemo(() => priceSeries(item.id), [item.id, tick]);
  const chg = dayChangePct(item.id);
  const up = chg >= 0;
  const chartColor = up ? '#22c55e' : '#ef4444';

  // headline market data — anchored on the real news figure, the rest derived deterministically
  const h = hashId(item.id);
  const mcap = parseMcap(item.metric) || 50000;
  const vol = mcap * (0.18 + (h % 45) / 100);
  const liq = mcap * (0.06 + (h % 14) / 100);
  const holders = 180 + (h % 9200);

  const pos = positions[item.id];
  const tokens = pos?.shares ?? 0;
  const value = Math.round(tokens * price);
  const plPct = pos && pos.avgCost > 0 ? ((price - pos.avgCost) / pos.avgCost) * 100 : 0;

  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useState(50);
  const amtCapped = side === 'buy' ? Math.min(amount, balance) : Math.min(amount, value);
  const qty = Math.max(1, Math.floor(amtCapped / price));
  const cost = qty * price;
  const sellQty = Math.min(tokens, qty);

  const buyChips: { label: string; amt: number }[] = [
    { label: '⟡10', amt: 10 }, { label: '⟡50', amt: 50 }, { label: '⟡100', amt: 100 }, { label: 'Max', amt: balance },
  ];
  const sellChips: { label: string; amt: number }[] = [
    { label: '25%', amt: Math.round(value * 0.25) }, { label: '50%', amt: Math.round(value * 0.5) }, { label: '100%', amt: value },
  ];
  const chips = side === 'buy' ? buyChips : sellChips;

  const trade = () => {
    if (side === 'buy') {
      if (buyToken(walletId, item.id, qty, price, `Bought · ${item.title}`)) { haptic.success(); onToast?.(`Bought ${qty} ${item.title} · −⟡${cost.toLocaleString()}`); }
      else { haptic.warning(); onToast?.('Not enough credits'); }
    } else {
      if (sellQty > 0 && sellToken(walletId, item.id, sellQty, price, `Sold · ${item.title}`)) { haptic.success(); onToast?.(`Sold ${sellQty} ${item.title} · +⟡${Math.round(sellQty * price).toLocaleString()}`); }
      else { haptic.warning(); onToast?.('No tokens to sell'); }
    }
  };

  const sideColor = side === 'buy' ? accent : '#ef4444';
  const sideFg = side === 'buy' ? accentFg : '#fff';
  const canTrade = side === 'buy' ? cost <= balance : sellQty > 0;

  return (
    <>
      <View style={styles.secRow}>
        <Text style={[styles.secTitle, { color: th.text, marginTop: 0, paddingHorizontal: 0 }]}>Trade</Text>
        <View style={styles.flex} />
        <View style={styles.liveTag}><View style={styles.liveTagDot} /><Text style={[styles.liveTagTxt, { color: th.muted }]}>LIVE</Text></View>
      </View>
      <View style={[styles.investCard, { backgroundColor: th.surface, borderColor: th.border }]}>
        {/* headline: market cap + 24h */}
        <View style={styles.investTop}>
          <View>
            <Text style={[styles.priceSub, { color: th.muted }]}>Market cap</Text>
            <Text style={[styles.mcapBig, { color: th.text }]}>{fmtUsd(mcap)}</Text>
          </View>
          <View style={styles.flex} />
          <View style={[styles.chgPill, { backgroundColor: up ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)' }]}>
            <Text style={[styles.chgTxt, { color: chartColor }]}>{up ? '▲' : '▼'} {Math.abs(chg).toFixed(2)}%</Text>
          </View>
        </View>

        <View style={{ marginTop: 10, marginHorizontal: -4 }}><MiniChart series={series} color={chartColor} h={64} /></View>
        <Text style={[styles.tokPriceLine, { color: th.muted }]}>⟡{price.toLocaleString()} <Text style={{ color: th.muted }}>per token</Text></Text>

        {/* market metrics */}
        <View style={[styles.metricsRow, { borderColor: th.border }]}>
          {[{ l: '24h Vol', v: fmtUsd(vol) }, { l: 'Liquidity', v: fmtUsd(liq) }, { l: 'Holders', v: fmtCount(holders) }].map((m, i) => (
            <View key={m.l} style={[styles.metricCell, i < 2 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: th.border }]}>
              <Text style={[styles.metricV, { color: th.text }]}>{m.v}</Text>
              <Text style={[styles.metricL, { color: th.muted }]}>{m.l}</Text>
            </View>
          ))}
        </View>

        {/* bag */}
        <View style={[styles.posRow, { borderColor: th.border }]}>
          {tokens > 0 ? (
            <>
              <View>
                <Text style={[styles.posLbl, { color: th.muted }]}>Your bag</Text>
                <Text style={[styles.posVal, { color: th.text }]}>{tokens.toLocaleString()} {item.title} · ⟡{value.toLocaleString()}</Text>
              </View>
              <View style={styles.flex} />
              <Text style={[styles.posPl, { color: plPct >= 0 ? '#22c55e' : '#ef4444' }]}>{plPct >= 0 ? '+' : ''}{plPct.toFixed(1)}%</Text>
            </>
          ) : (
            <Text style={[styles.posEmpty, { color: th.muted }]}>No {item.title} yet — buy the dip (or the hype).</Text>
          )}
        </View>

        {/* buy / sell desk */}
        <View style={[styles.segRow, { backgroundColor: th.surface2, borderColor: th.border }]}>
          <Pressable onPress={() => { haptic.select(); setSide('buy'); }} style={[styles.segBtn, side === 'buy' && { backgroundColor: accent }]}>
            <Text style={[styles.segTxt, { color: side === 'buy' ? accentFg : th.muted }]}>Buy</Text>
          </Pressable>
          <Pressable onPress={() => { haptic.select(); setSide('sell'); }} style={[styles.segBtn, side === 'sell' && { backgroundColor: '#ef4444' }]}>
            <Text style={[styles.segTxt, { color: side === 'sell' ? '#fff' : th.muted }]}>Sell</Text>
          </Pressable>
        </View>

        <View style={styles.chipRow}>
          {chips.map((c) => {
            const on = amount === c.amt && c.amt > 0;
            return (
              <Pressable key={c.label} onPress={() => { haptic.select(); setAmount(c.amt); }} style={[styles.chip, { borderColor: th.border }, on && { backgroundColor: th.surface2, borderColor: sideColor }]}>
                <Text style={[styles.chipTxt, { color: on ? th.text : th.muted }]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.tradeMetaRow}>
          <Text style={[styles.balHint, { color: th.muted }]}>{side === 'buy' ? `Spend ⟡${amtCapped.toLocaleString()}` : `Sell ⟡${amtCapped.toLocaleString()}`}</Text>
          <View style={styles.flex} />
          <Text style={[styles.balHint, { color: th.muted }]}>≈ {side === 'buy' ? qty.toLocaleString() : sellQty.toLocaleString()} {item.title}</Text>
        </View>

        <Pressable onPress={trade} disabled={!canTrade} style={({ pressed }) => [styles.tradeBtn, styles.tradeFull, { backgroundColor: sideColor }, !canTrade && { opacity: 0.4 }, pressed && canTrade && { opacity: 0.85 }]}>
          <Text style={[styles.tradeTxt, { color: sideFg }]}>{side === 'buy' ? `Buy · ⟡${cost.toLocaleString()}` : sellQty > 0 ? `Sell · ⟡${Math.round(sellQty * price).toLocaleString()}` : 'Sell'}</Text>
        </Pressable>
        <Text style={[styles.tokDisc, { color: th.muted }]}>Hedged pool · virtual credits · capped downside</Text>
      </View>
    </>
  );
}

/* ── preview shot — an App-Store-style screenshot that feathers into the page.
 *    On web we mask the tile edges to transparent (top/bottom + sides) so it melts
 *    into the sheet like the hero banner on the App Store, instead of a hard rect. */
function PreviewShot({ grad, emoji, mark }: { grad: [string, string]; emoji?: string; mark?: MarkId }) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      const node = ref.current as unknown as { style?: Record<string, string> } | null;
      if (node?.style) {
        const vy = 'linear-gradient(to bottom, transparent 0%, #000 14%, #000 86%, transparent 100%)';
        const vx = 'linear-gradient(to right, transparent 0%, #000 9%, #000 91%, transparent 100%)';
        node.style.maskImage = `${vy}, ${vx}`;
        node.style.WebkitMaskImage = `${vy}, ${vx}`;
        node.style.maskComposite = 'intersect';
        node.style.WebkitMaskComposite = 'source-in';
      }
    } catch { /* non-web or no DOM node */ }
  }, []);
  return (
    <View ref={ref} style={styles.shot}>
      <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {mark ? <View style={styles.shotMark}><Mark mark={mark} size={50} /></View> : <Text style={styles.shotEmoji}>{emoji}</Text>}
    </View>
  );
}

/* ─────────────────────────── knowledge card (Sodex topics) ───────────────────────────
 * The real body of a Sodex Topic: Interpretation, Chidushim (seed + community
 * contributions), and Sources, with an inline composer so you can teach — add your
 * own chidush, which persists per topic in the store. */
function KnowledgeCardView({ th, accent, accentFg, topicId, onToast }: { th: ShellTheme; accent: string; accentFg: string; topicId: string; onToast?: (m: string) => void }) {
  const card = KNOWLEDGE[topicId];
  const contributions = useOne01PlatformStore((s) => s.contributions[topicId]);
  const addChidush = useOne01PlatformStore((s) => s.addChidush);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  if (!card) return null;

  const userNotes = contributions ?? [];
  const post = () => {
    const t = draft.trim();
    if (!t) return;
    addChidush(topicId, t);
    setDraft(''); setComposing(false);
    haptic.success(); onToast?.('Your chidush was added · +12 ⟡ when reviewed');
  };

  return (
    <>
      <Text style={[styles.secTitle, { color: th.text }]}>Interpretation</Text>
      <View style={styles.list}>
        {card.interpretations.map((n, i) => (
          <View key={i} style={[styles.kNote, { backgroundColor: th.surface, borderColor: th.border }]}>
            <Text style={[styles.kBy, { color: accent }]}>{n.by}</Text>
            <Text style={[styles.kText, { color: th.text }]}>{n.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.secRowPad}>
        <Text style={[styles.secTitle, { color: th.text, paddingHorizontal: 0, marginTop: 0 }]}>Chidushim</Text>
        <View style={styles.flex} />
        <Pressable onPress={() => { haptic.select(); setComposing((v) => !v); }} style={[styles.addChip, { borderColor: accent }]}>
          <Text style={[styles.addChipTxt, { color: accent }]}>{composing ? 'Close' : '+ Add'}</Text>
        </Pressable>
      </View>

      {composing && (
        <View style={styles.sectionPadT}>
          <View style={[styles.composer, { backgroundColor: th.surface, borderColor: th.border }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Share a novel insight — what did you notice that others miss?"
              placeholderTextColor={th.muted}
              multiline
              style={[styles.composerInput, { color: th.text }]}
            />
            <View style={styles.composerRow}>
              <Text style={[styles.composerHint, { color: th.muted }]}>Teaching · reviewed by the community</Text>
              <View style={styles.flex} />
              <Pressable onPress={post} disabled={!draft.trim()} style={[styles.postBtn, { backgroundColor: accent }, !draft.trim() && { opacity: 0.4 }]}>
                <Text style={[styles.postTxt, { color: accentFg }]}>Post</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <View style={[styles.list, { marginTop: composing ? 12 : 0 }]}>
        {userNotes.map((n, i) => (
          <View key={`u${i}`} style={[styles.kNote, { backgroundColor: th.surface, borderColor: accent }]}>
            <Text style={[styles.kBy, { color: accent }]}>{n.by} · you</Text>
            <Text style={[styles.kText, { color: th.text }]}>{n.text}</Text>
          </View>
        ))}
        {card.chidushim.map((n, i) => (
          <View key={`s${i}`} style={[styles.kNote, { backgroundColor: th.surface, borderColor: th.border }]}>
            <Text style={[styles.kBy, { color: th.muted }]}>{n.by}</Text>
            <Text style={[styles.kText, { color: th.text }]}>{n.text}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.secTitle, { color: th.text }]}>Sources</Text>
      <View style={styles.list}>
        {card.sources.map((sc, i) => (
          <View key={i} style={[styles.listRow, { backgroundColor: th.surface, borderColor: th.border }]}>
            <View style={[styles.listEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 16 }}>📜</Text></View>
            <View style={styles.flex}>
              <Text style={[styles.listA, { color: th.text }]}>{sc.title}</Text>
              <Text style={[styles.listB, { color: th.muted }]}>{sc.ref}</Text>
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

export function DetailPage({ th, kind, item, onBack, onPrimary, onManage, onOpenSite, wide = false, topPad = 0, onScroll, onToast }: { th: ShellTheme; kind: DetailKind; item: HomeItem; onBack: () => void; onPrimary: () => void; onManage?: (productId: ProductId) => void; onOpenSite?: (productId: ProductId) => void; wide?: boolean; topPad?: number; onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void; onToast?: (m: string) => void }) {
  const insets = useSafeAreaInsets();
  const accent = item.product ? PRODUCTS[item.product].accent : th.accent;
  const accentFg = accent === '#F9D800' ? '#000' : '#fff';
  const rating = ratingFor(item.id);
  // a "token" is a main-section card opened INSIDE the Xit shell (not the Xit app's own detail page from ONE01)
  const isToken = kind === 'project' && th.homeId === 'xit';
  // a product's OWN app page (Winzi/MixStar/ONE… opened from ONE01) gets category tabs
  const isProductApp = kind === 'project' && !!item.product && !isToken;
  const [ptab, setPtab] = useState('info');
  // your running record for a game/show (surfaced under the stat strip)
  const record = useOne01PlatformStore((s) => s.playRecords[item.id]);
  const showInfo = !isProductApp || ptab === 'info';
  const showFinanceTab = !isProductApp || ptab === 'finance';
  const seed = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const grad: [string, string] = item.bg ?? [`${th.glow}CC`, th.surface];
  const priceN = item.priceLabel ? parseInt(item.priceLabel.replace(/[^0-9]/g, ''), 10) || 0 : 0;
  // games + shows use the App-Store "big hero" layout: a full-bleed scene at the
  // top, the app icon overlapping it, a centred name, and a docked primary button.
  const bigHero = kind === 'game' || kind === 'show';
  const heroTagline = item.subtitle ?? (kind === 'game' ? 'Play Games, Win Money' : 'Live interactive TV');

  const primaryLabel =
    isToken ? 'Trade'
      : kind === 'project' ? (item.cta ?? 'Open')
      : kind === 'market' ? (priceN > 0 ? `Get · ⟡${priceN}` : 'Get')
      : kind === 'game' ? 'Play'
      : kind === 'show' ? 'Watch'
      : kind === 'knowledge' ? 'Learn'
      : 'Continue';
  const developer =
    isToken ? `${item.subtitle ?? 'Trending'} · on Xit`
      : kind === 'project' ? `${item.title} · on ONE01`
      : kind === 'market' ? 'On ONE01 · Market'
      : kind === 'game' ? 'Winzi Studio'
      : kind === 'show' ? 'MixStar Originals'
      : kind === 'knowledge' ? `${item.subtitle ?? 'Knowledge'} · on Sodex`
      : 'ONE';

  const tokenChg = isToken ? dayChangePct(item.id) : 0;
  const stats =
    isToken
      ? [{ v: item.metric ?? '—', l: 'MKT CAP' }, { v: `${tokenChg >= 0 ? '+' : ''}${tokenChg.toFixed(1)}%`, l: '24H' }, { v: fmtCount(180 + (hashId(item.id) % 9200)), l: 'HOLDERS' }, { v: item.cat ? item.cat[0].toUpperCase() + item.cat.slice(1) : 'Trending', l: 'TOPIC' }]
      : kind === 'game'
      ? [{ v: rating.toFixed(1), l: 'RATING', stars: true }, { v: `${item.metric ?? '—'}`, l: 'ONLINE' }, { v: 'Action', l: 'GENRE' }, { v: '4+', l: 'AGE' }]
      : kind === 'show'
      ? [{ v: rating.toFixed(1), l: 'RATING', stars: true }, { v: `${item.metric ?? '—'}`, l: 'VIEWERS' }, { v: 'S1', l: 'SEASON' }, { v: 'Reality', l: 'GENRE' }]
      : kind === 'process'
      ? [{ v: '3', l: 'STEPS' }, { v: 'Active', l: 'STATUS' }, { v: 'Private', l: 'SHARED' }, { v: 'ONE', l: 'RUNS ON' }]
      : kind === 'market'
      ? [{ v: priceN > 0 ? `⟡${priceN}` : 'Free', l: 'PRICE' }, { v: 'Market', l: 'TYPE' }, { v: 'Verified', l: 'SELLER' }, { v: rating.toFixed(1), l: 'RATING', stars: true }]
      : kind === 'knowledge'
      ? [{ v: rating.toFixed(1), l: 'RATING', stars: true }, { v: `${item.metric ?? '—'}`, l: 'LEARNERS' }, { v: '6', l: 'LESSONS' }, { v: 'Open', l: 'TEACH' }]
      : [{ v: rating.toFixed(1), l: 'RATING', stars: true }, { v: '12K', l: 'USERS' }, { v: 'Verified', l: 'STATUS' }, { v: '4+', l: 'AGE' }];

  const about =
    kind === 'knowledge'
      ? (KNOWLEDGE[item.id]?.overview ?? item.blurb ?? `${item.title} is a living knowledge card on Sodex.`)
      : kind === 'game'
      ? `${item.title} is a skill-based game on Winzi. Queue into matches, climb the ranks, and cash out to your wallet — same ONE01 rails as the rest of the ecosystem.`
      : kind === 'show'
      ? `${item.title} is an interactive MixStar season. Follow the contestants, place your calls, and watch the odds move live as each episode airs.`
      : kind === 'process'
      ? `${item.title} is a guided process your ONE runs for you — with milestones, costs, and handoffs, revealing only what you allow.`
      : kind === 'market'
      ? (item.blurb ?? `${item.title} is listed on ONE01 Market. Buy once and it settles to your wallet under the same identity you use across every app.`)
      : (item.blurb ?? `${item.title} runs on ONE01, the shared layer. Same wallet, identity, and settlement as every other app. ${item.subtitle ?? ''}`.trim());

  const section: { title: string; rows: { k: string; a: string; b?: string; emoji?: string }[] } =
    kind === 'game'
      ? { title: 'Game modes', rows: [{ k: 'ranked', a: 'Ranked', b: 'Climb the ladder', emoji: '🏆' }, { k: 'duel', a: 'Duel', b: '1v1, real stakes', emoji: '⚔️' }, { k: 'tourney', a: 'Tournament', b: 'Brackets & prize pools', emoji: '🎟️' }] }
      : kind === 'show'
      ? { title: 'Episodes', rows: [{ k: 'e4', a: 'Episode 4 — Immunity', b: '42 min · voting open', emoji: '🔴' }, { k: 'e3', a: 'Episode 3 — The Twist', b: '39 min', emoji: '▶️' }, { k: 'e2', a: 'Episode 2 — Alliances', b: '41 min', emoji: '▶️' }] }
      : kind === 'process'
      ? { title: 'Steps', rows: [{ k: 's1', a: 'Gather details', b: 'Done', emoji: '✅' }, { k: 's2', a: 'Reach the provider', b: 'In progress', emoji: '⏳' }, { k: 's3', a: 'Confirm & pay', b: 'Up next', emoji: '◻️' }] }
      : kind === 'market'
      ? { title: "What's included", rows: [{ k: 'instant', a: 'Instant delivery', b: 'Straight to your ONE01 wallet', emoji: '⚡' }, { k: 'identity', a: 'Same identity', b: 'Works across every app', emoji: '🪪' }, { k: 'resell', a: 'Resellable', b: 'List it back on Market', emoji: '🏪' }] }
      : kind === 'knowledge'
      ? { title: 'In this card', rows: [{ k: 'overview', a: 'Overview', b: 'The essentials, by the community', emoji: '📖' }, { k: 'interp', a: 'Interpretation', b: 'How thinkers read it', emoji: '💭' }, { k: 'chidush', a: 'Chidushim', b: 'Novel insights, debated', emoji: '💡' }, { k: 'sources', a: 'Sources', b: 'Primary texts & references', emoji: '📜' }] }
      : { title: "What's inside", rows: [{ k: 'profiles', a: 'Profiles & permissions', b: 'Selective disclosure', emoji: '🪪' }, { k: 'market', a: 'Market & settlement', b: 'Buy, sell, wallet', emoji: '🏪' }, { k: 'live', a: 'Live updates', b: 'Same ONE01 identity', emoji: '⚡' }] };

  const leaderboard = kind === 'game' ? [{ r: '1', n: 'ace_27', s: '12,480' }, { r: '2', n: 'nova', s: '11,905' }, { r: '3', n: 'k1ng', s: '10,772' }] : null;

  return (
    <View style={styles.root}>
      {/* controls — big-hero kinds overlay their own ✕/↗ on the hero (below) */}
      {bigHero ? null : wide ? (
        <>
          <Pressable onPress={onBack} hitSlop={10} style={[styles.corner, { top: topPad, left: 24, backgroundColor: th.surface, borderColor: th.border }]}>
            <Text style={[styles.chev, { color: th.text }]}>‹</Text>
          </Pressable>
          <Pressable style={[styles.corner, { top: topPad, right: 24, backgroundColor: th.surface, borderColor: th.border }]}>
            <Text style={[styles.share, { color: th.muted }]}>↗</Text>
          </Pressable>
        </>
      ) : (
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <Pressable onPress={onBack} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}>
            <ExitIcon size={13} color={th.text} />
          </Pressable>
          <View style={styles.flex} />
          <Pressable style={[styles.round, { backgroundColor: th.surface }]}>
            <Text style={[styles.share, { color: th.muted }]}>↗</Text>
          </Pressable>
        </View>
      )}

      <ScrollView contentContainerStyle={{ paddingTop: bigHero ? 0 : wide ? topPad + 52 : 0, paddingBottom: (bigHero ? insets.bottom + 96 : insets.bottom + 40), alignItems: wide ? 'center' : 'stretch' }} showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never" onScroll={onScroll} scrollEventThrottle={16}>
        <View style={wide ? styles.colWide : styles.flex}>
        {bigHero ? (
          /* App-Store "big hero": full-bleed scene + overlapping icon + centred name */
          <>
            <View style={styles.bigHero}>
              <LinearGradient colors={grad} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
              <Text style={styles.bigHeroArt} allowFontScaling={false}>{item.emoji}</Text>
              <LinearGradient colors={['transparent', 'rgba(0,0,0,0.0)', `${grad[1]}CC`]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
              {item.live ? <View style={styles.heroLive}><View style={styles.heroLiveDot} /><Text style={styles.heroLiveTxt}>LIVE · {item.metric}</Text></View> : null}
              <Pressable onPress={onBack} hitSlop={10} style={[styles.heroCtl, { top: topPad + 10, left: 16 }]}>
                <ExitIcon size={14} color="#fff" />
              </Pressable>
              <Pressable hitSlop={10} style={[styles.heroCtl, { top: topPad + 10, right: 16 }]}>
                <Text style={styles.heroCtlTxt}>↗</Text>
              </Pressable>
            </View>
            <View style={styles.heroIconRow}>
              <View style={[styles.appIcon, { backgroundColor: grad[0] }]}>
                <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                {item.mark ? <Mark mark={item.mark} size={52} /> : <Text style={styles.appIconArt} allowFontScaling={false}>{item.emoji}</Text>}
              </View>
            </View>
            <Text style={[styles.nameC, { color: th.text }]} numberOfLines={1}>{item.title}</Text>
            <Text style={[styles.devC, { color: th.muted }]} numberOfLines={1}>{heroTagline}</Text>
          </>
        ) : (
        /* hero */
        <View style={styles.hero}>
          <View style={[styles.icon, { backgroundColor: kind === 'project' && item.mark ? DARK_TILE : grad[0] }]}>
            {kind === 'project' && item.mark ? <Mark mark={item.mark} size={56} /> : <Text style={{ fontSize: 52 }}>{item.emoji}</Text>}
          </View>
          <View style={styles.heroBody}>
            <Text style={[styles.name, { color: th.text }]} numberOfLines={2}>{item.title}</Text>
            <Text style={[styles.dev, { color: th.muted }]} numberOfLines={1}>{developer}</Text>
            <View style={styles.heroRow}>
              <Pressable onPress={onPrimary} style={[styles.cta, { backgroundColor: accent }]}>
                <Text style={[styles.ctaTxt, { color: accentFg }]}>{primaryLabel}</Text>
              </Pressable>
              <Text style={[styles.inApp, { color: th.muted }]}>In‑app · virtual</Text>
            </View>
          </View>
        </View>
        )}

        {/* stat strip */}
        <View style={[styles.stats, { borderColor: th.border }]}>
          {stats.map((s, i) => (
            <View key={s.l} style={[styles.stat, i < stats.length - 1 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: th.border }]}>
              <Text style={[styles.statV, { color: th.text }]} numberOfLines={1}>{s.v}</Text>
              {s.stars ? <Stars value={rating} color={th.muted} /> : null}
              <Text style={[styles.statL, { color: th.muted }]}>{s.l}</Text>
            </View>
          ))}
        </View>

        {/* your record — the flagship game/show remembers you */}
        {bigHero && record && record.plays > 0 && (
          <View style={[styles.record, { borderColor: accent + '55', backgroundColor: accent + '14' }]}>
            <Text style={[styles.recordKey, { color: accent }]}>YOUR RECORD</Text>
            <View style={styles.recordRow}>
              <View style={styles.recordCell}><Text style={[styles.recordNum, { color: th.text }]}>{record.plays}</Text><Text style={[styles.recordLbl, { color: th.muted }]}>{kind === 'game' ? 'plays' : 'episodes'}</Text></View>
              <View style={styles.recordCell}><Text style={[styles.recordNum, { color: th.text }]}>{kind === 'game' ? record.best : `${record.best}/3`}</Text><Text style={[styles.recordLbl, { color: th.muted }]}>{kind === 'game' ? 'best tile' : 'best calls'}</Text></View>
              <View style={styles.recordCell}><Text style={[styles.recordNum, { color: th.text }]}>{record.wins}</Text><Text style={[styles.recordLbl, { color: th.muted }]}>{kind === 'game' ? 'cash-outs' : 'wins'}</Text></View>
            </View>
          </View>
        )}

        {/* links — a product's outward presence (website + socials), like a profile's link row */}
        {kind === 'project' && item.product && (
          <View style={styles.linksRow}>
            <LinkChip th={th} accent={accent} accentFg={accentFg} emoji="🌐" label="Website" primary onPress={() => onOpenSite?.(item.product!)} />
            <LinkChip th={th} accent={accent} accentFg={accentFg} emoji="𝕏" label="X" onPress={() => onToast?.(`@${linkHandle(item.title)} on X`)} />
            <LinkChip th={th} accent={accent} accentFg={accentFg} emoji="▶" label="YouTube" onPress={() => onToast?.(`${item.title} on YouTube`)} />
            <LinkChip th={th} accent={accent} accentFg={accentFg} emoji="📷" label="Instagram" onPress={() => onToast?.(`@${linkHandle(item.title)} on Instagram`)} />
          </View>
        )}

        {/* category tabs — a product's own page is organised like a profile (Info / Stats / … ) */}
        {isProductApp && (
          <View style={{ marginTop: 16, marginBottom: 2 }}>
            <PillRow
              th={th}
              items={[{ id: 'info', label: 'Info' }, { id: 'stats', label: 'Stats' }, { id: 'community', label: 'Community' }, { id: 'finance', label: 'Finance' }, { id: 'gov', label: 'Gov' }]}
              value={ptab}
              onChange={setPtab}
              leading={<View style={[styles.round, { backgroundColor: th.surface, marginLeft: 18 }]}><Text style={{ color: th.muted, fontSize: 13 }}>⌕</Text></View>}
            />
          </View>
        )}

        {/* STATS tab — a detail breakdown + leaderboard */}
        {isProductApp && ptab === 'stats' && (
          <View style={styles.sectionPad}>
            {stats.map((s) => (
              <View key={s.l} style={[styles.statLine, { borderColor: th.border }]}>
                <Text style={[styles.statLineLbl, { color: th.muted }]}>{s.l}</Text>
                <View style={styles.flex} />
                <Text style={[styles.statLineVal, { color: th.text }]}>{s.v}</Text>
              </View>
            ))}
          </View>
        )}

        {/* COMMUNITY tab — members + top contributors */}
        {isProductApp && ptab === 'community' && (
          <View style={styles.sectionPad}>
            <Text style={[styles.secTitle, { color: th.text, paddingHorizontal: 0, marginTop: 4 }]}>Community</Text>
            <View style={styles.list}>
              {['nova', 'ace_27', 'k1ng', 'mira', 'bolt'].map((n, i) => (
                <View key={n} style={[styles.listRow, { backgroundColor: th.surface, borderColor: th.border }]}>
                  <View style={[styles.listEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 16 }}>{['🦊', '🐼', '🐺', '🦉', '⚡'][i]}</Text></View>
                  <View style={styles.flex}>
                    <Text style={[styles.listA, { color: th.text }]}>{n}</Text>
                    <Text style={[styles.listB, { color: th.muted }]}>{(2 + (seed(n) % 40))}00 pts · {['top fan', 'creator', 'veteran', 'rising', 'mod'][i]}</Text>
                  </View>
                  <View style={[styles.getPillSm, { backgroundColor: th.surface2 }]}><Text style={[styles.getPillSmTxt, { color: accent }]}>Follow</Text></View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* GOV tab — governance proposals the community votes on */}
        {isProductApp && ptab === 'gov' && (
          <View style={styles.sectionPad}>
            <Text style={[styles.secTitle, { color: th.text, paddingHorizontal: 0, marginTop: 4 }]}>Proposals</Text>
            <View style={styles.list}>
              {[{ t: 'Lower tournament fees to 3%', f: 72 }, { t: 'Add a weekly community cup', f: 88 }, { t: 'Open skin trading to all tiers', f: 54 }].map((p) => (
                <View key={p.t} style={[styles.govCard, { backgroundColor: th.surface, borderColor: th.border }]}>
                  <Text style={[styles.listA, { color: th.text }]} numberOfLines={2}>{p.t}</Text>
                  <View style={[styles.govBar, { backgroundColor: th.surface2 }]}><View style={[styles.govFill, { width: `${p.f}%`, backgroundColor: accent }]} /></View>
                  <View style={styles.govRow}>
                    <Text style={[styles.listB, { color: th.muted }]}>{p.f}% for</Text>
                    <View style={styles.flex} />
                    <Pressable onPress={() => onToast?.('Voted ✓')} style={[styles.votePill, { backgroundColor: accent }]}><Text style={[styles.votePillTxt, { color: accentFg }]}>Vote</Text></Pressable>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* manage — the owner's admin entry: opens the product's add-ons (News Banner, …) */}
        {kind === 'project' && item.product && onManage && showInfo && (
          <View style={styles.sectionPad}>
            <Pressable onPress={() => onManage(item.product!)} style={({ pressed }) => [styles.manageBtn, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
              <Text style={styles.manageEmoji}>🛠️</Text>
              <View style={styles.flex}>
                <Text style={[styles.manageTitle, { color: th.text }]}>Manage this product</Text>
                <Text style={[styles.manageSub, { color: th.muted }]}>Edit the news banner & add-ons — live</Text>
              </View>
              <Text style={[styles.manageChev, { color: th.muted }]}>›</Text>
            </Pressable>
          </View>
        )}

        {/* trade / invest panel — Xit tokens get a meme-coin desk, other projects a share invest panel */}
        {kind === 'project' && showFinanceTab && (
          <View style={styles.sectionPad}>
            {isToken
              ? <TokenTradePanel th={th} item={item} accent={accent} accentFg={accentFg} onToast={onToast} />
              : <InvestPanel th={th} item={item} accent={accent} onToast={onToast} />}
          </View>
        )}

        {/* gallery — App-Store-style previews that feather into the page.
            Games/shows lead with the big hero instead, so skip the duplicate strip. */}
        {!bigHero && showInfo && (
          <>
            <Text style={[styles.secTitle, { color: th.text }]}>Preview</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 14 }}>
              {[0, 1, 2].map((n) => (
                <View key={n} style={styles.shotCol}>
                  <PreviewShot grad={grad} emoji={kind === 'project' && item.mark ? undefined : item.emoji} mark={kind === 'project' && item.mark ? item.mark : undefined} />
                  <Text style={[styles.shotCap, { color: th.muted }]}>{kind === 'market' ? `Detail ${n + 1}` : `Screen ${n + 1}`}</Text>
                </View>
              ))}
            </ScrollView>
          </>
        )}

        {/* about */}
        {showInfo && <Text style={[styles.secTitle, { color: th.text }]}>About</Text>}
        {showInfo && <Text style={[styles.about, { color: th.muted }]}>{about}</Text>}

        {/* kind section — Sodex topics get the real living card, everything else the generic list */}
        {!showInfo ? null : kind === 'knowledge' && KNOWLEDGE[item.id] ? (
          <KnowledgeCardView th={th} accent={accent} accentFg={accentFg} topicId={item.id} onToast={onToast} />
        ) : (
          <>
            <Text style={[styles.secTitle, { color: th.text }]}>{section.title}</Text>
            <View style={styles.list}>
              {section.rows.map((r) => (
                <View key={r.k} style={[styles.listRow, { backgroundColor: th.surface, borderColor: th.border }]}>
                  <View style={[styles.listEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 18 }}>{r.emoji}</Text></View>
                  <View style={styles.flex}>
                    <Text style={[styles.listA, { color: th.text }]}>{r.a}</Text>
                    {r.b ? <Text style={[styles.listB, { color: th.muted }]}>{r.b}</Text> : null}
                  </View>
                  <Text style={[styles.chev, { color: th.muted, fontSize: 22 }]}>›</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* leaderboard (games) */}
        {leaderboard && (
          <>
            <Text style={[styles.secTitle, { color: th.text }]}>Top players</Text>
            <View style={[styles.board, { backgroundColor: th.surface, borderColor: th.border }]}>
              {leaderboard.map((p, i) => (
                <View key={p.r} style={[styles.boardRow, i < leaderboard.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: th.border }]}>
                  <Text style={[styles.rank, { color: accent }]}>{p.r}</Text>
                  <Text style={[styles.listA, styles.flex, { color: th.text }]}>{p.n}</Text>
                  <Text style={[styles.score, { color: th.muted }]}>{p.s}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* ratings — for a product app this lives under the Community tab */}
        {kind !== 'process' && (!isProductApp || ptab === 'community') && (
          <>
            <Text style={[styles.secTitle, { color: th.text }]}>Ratings & reviews</Text>
            <View style={[styles.ratings, { backgroundColor: th.surface, borderColor: th.border }]}>
              <View>
                <Text style={[styles.bigRating, { color: th.text }]}>{rating.toFixed(1)}</Text>
                <Text style={[styles.statL, { color: th.muted }]}>out of 5</Text>
              </View>
              <View style={styles.flex}>
                <Stars value={rating} color={accent} />
                <Text style={[styles.listB, { color: th.muted, marginTop: 4 }]}>2,340 ratings</Text>
              </View>
            </View>
          </>
        )}
        </View>
      </ScrollView>

      {/* docked primary action (games/shows) */}
      {bigHero && (
        <View style={[styles.dock, { paddingBottom: insets.bottom + 14, backgroundColor: th.bg, borderTopColor: th.border }]} pointerEvents="box-none">
          <Pressable onPress={onPrimary} style={({ pressed }) => [styles.dockBtn, { backgroundColor: accent }, pressed && { opacity: 0.88 }]}>
            <Text style={[styles.dockTxt, { color: accentFg }]}>{primaryLabel}</Text>
          </Pressable>
          <Text style={[styles.dockSub, { color: th.muted }]}>In‑app · virtual</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  colWide: { width: 700, maxWidth: '100%' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', zIndex: 5, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 28, fontWeight: '400', lineHeight: 30 },
  xmark: { fontSize: 17, fontWeight: '600' },
  share: { fontSize: 18, fontWeight: '700' },

  hero: { flexDirection: 'row', gap: 16, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 18 },
  icon: { width: 96, height: 96, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  heroBody: { flex: 1, justifyContent: 'center' },
  name: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  dev: { fontSize: 13.5, marginTop: 3 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  cta: { borderRadius: 999, paddingHorizontal: 26, paddingVertical: 9 },
  ctaTxt: { fontSize: 15, fontWeight: '800' },
  inApp: { fontSize: 11.5 },

  /* big hero (games / shows) */
  bigHero: { width: '100%', aspectRatio: 1.32, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  bigHeroArt: { fontSize: 150, opacity: 0.96, transform: [{ rotate: '-6deg' }], textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 10 }, textShadowRadius: 22 },
  heroCtl: { position: 'absolute', zIndex: 6, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.42)', alignItems: 'center', justifyContent: 'center' },
  heroCtlTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  heroLive: { position: 'absolute', bottom: 16, left: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  heroLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#ff3b30' },
  heroLiveTxt: { color: '#fff', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.3 },
  heroIconRow: { alignItems: 'center', marginTop: -46 },
  appIcon: { width: 92, height: 92, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(0,0,0,0.25)' },
  appIconArt: { fontSize: 46 },
  nameC: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center', marginTop: 12, paddingHorizontal: 24 },
  devC: { fontSize: 14, textAlign: 'center', marginTop: 4, paddingHorizontal: 24 },

  /* docked primary action */
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 12, paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth },
  dockBtn: { width: '100%', maxWidth: 420, borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  dockTxt: { fontSize: 17, fontWeight: '800' },
  dockSub: { fontSize: 11.5, marginTop: 7 },

  stats: { flexDirection: 'row', marginHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  statV: { fontSize: 15, fontWeight: '800' },
  statL: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  record: { marginHorizontal: 18, marginTop: 16, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 13, paddingHorizontal: 16 },
  recordKey: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.8 },
  recordRow: { flexDirection: 'row', marginTop: 10 },
  recordCell: { flex: 1, alignItems: 'center', gap: 3 },
  recordNum: { fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  recordLbl: { fontSize: 11, fontWeight: '700' },

  statLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  statLineLbl: { fontSize: 13.5, fontWeight: '600' },
  statLineVal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  getPillSm: { paddingHorizontal: 13, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  getPillSmTxt: { fontSize: 12.5, fontWeight: '800' },
  govCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, gap: 10 },
  govBar: { height: 7, borderRadius: 4, overflow: 'hidden' },
  govFill: { height: 7, borderRadius: 4 },
  govRow: { flexDirection: 'row', alignItems: 'center' },
  votePill: { paddingHorizontal: 16, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  votePillTxt: { fontSize: 12.5, fontWeight: '800' },
  linksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18, marginTop: 16 },
  linkChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  linkEmoji: { fontSize: 14 },
  linkTxt: { fontSize: 13, fontWeight: '800' },

  secTitle: { fontSize: 19, fontWeight: '800', paddingHorizontal: 18, marginTop: 26, marginBottom: 12 },
  sectionPad: { paddingHorizontal: 18, marginTop: 24 },
  manageBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 13 },
  manageEmoji: { fontSize: 22 },
  manageTitle: { fontSize: 15, fontWeight: '700' },
  manageSub: { fontSize: 12.5, marginTop: 2 },
  manageChev: { fontSize: 22, fontWeight: '600' },
  secRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveTagDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22c55e' },
  liveTagTxt: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },

  /* invest card */
  investCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16 },
  investTop: { flexDirection: 'row', alignItems: 'center' },
  price: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  priceSub: { fontSize: 12, marginTop: 1 },
  chgPill: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  chgTxt: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  posRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 10, paddingTop: 12 },
  posLbl: { fontSize: 11.5, fontWeight: '600' },
  posVal: { fontSize: 15, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  posPl: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  posEmpty: { fontSize: 13, lineHeight: 18 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  stepBtn: { width: 40, height: 40, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { fontSize: 22, fontWeight: '700' },
  qtyMid: { alignItems: 'center', minWidth: 54 },
  qtyNum: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  qtyLbl: { fontSize: 10.5, fontWeight: '600' },
  balHint: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tradeRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tradeBtn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  sellBtn: { flex: 0.6, borderWidth: StyleSheet.hairlineWidth, backgroundColor: 'transparent' },
  tradeTxt: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tradeFull: { flex: 0, width: '100%', marginTop: 12 },

  /* token trade desk (Xit) */
  mcapBig: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 1 },
  tokPriceLine: { fontSize: 12.5, fontWeight: '700', marginTop: 8, fontVariant: ['tabular-nums'] },
  metricsRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 12, paddingVertical: 11 },
  metricCell: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 4 },
  metricV: { fontSize: 14.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricL: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  segRow: { flexDirection: 'row', borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, padding: 3, gap: 3, marginTop: 14 },
  segBtn: { flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  segTxt: { fontSize: 14.5, fontWeight: '800' },
  chipRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: { flex: 1, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 10, alignItems: 'center' },
  chipTxt: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tradeMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 13 },
  tokDisc: { fontSize: 11, fontWeight: '600', textAlign: 'center', marginTop: 10 },

  /* knowledge card (Sodex) */
  secRowPad: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, marginTop: 26, marginBottom: 12 },
  addChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 6 },
  addChipTxt: { fontSize: 13, fontWeight: '800' },
  sectionPadT: { paddingHorizontal: 18 },
  composer: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12 },
  composerInput: { fontSize: 14.5, lineHeight: 20, minHeight: 64, textAlignVertical: 'top' },
  composerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  composerHint: { fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  postBtn: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 8 },
  postTxt: { fontSize: 14, fontWeight: '800' },
  kNote: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 13, gap: 5 },
  kBy: { fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  kText: { fontSize: 14, lineHeight: 20 },

  shotCol: { width: 260 },
  shot: { width: 260, height: 190, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shotEmoji: { fontSize: 78 },
  shotMark: { alignItems: 'center', justifyContent: 'center' },
  shotCap: { fontSize: 12.5, fontWeight: '700', marginTop: 9, paddingLeft: 2 },

  about: { fontSize: 14.5, lineHeight: 21, paddingHorizontal: 18 },

  list: { paddingHorizontal: 18, gap: 10 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 12 },
  listEmoji: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  listA: { fontSize: 15, fontWeight: '700' },
  listB: { fontSize: 12.5, marginTop: 2 },

  board: { marginHorizontal: 18, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14 },
  boardRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 },
  rank: { fontSize: 15, fontWeight: '800', width: 18 },
  score: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },

  ratings: { flexDirection: 'row', alignItems: 'center', gap: 20, marginHorizontal: 18, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 18 },
  bigRating: { fontSize: 40, fontWeight: '800' },
});
