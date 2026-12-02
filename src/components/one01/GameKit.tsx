/**
 * GameKit — shared chrome for the small Winzi arcade games (Sniper / Hoops / Racer…):
 * a close button, a stake screen, and a result screen, so each game is just its own
 * mechanic. Winzi gold accents; all virtual credits, no crypto.
 */
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { ExitIcon } from './brand';

export const STAKES = [0, 50, 100, 250];

/**
 * AI opponents with difficulty tiers. `skill` (0–1) drives how hard the AI plays; `win` is the
 * typical win rate a fair player gets at that tier; `mult` is the payout on a win — so a tougher
 * foe is less likely to beat but pays more (risk ↔ reward). Virtual credits only.
 */
export type Opp = { id: string; name: string; emoji: string; win: number; mult: number; skill: number };
export const OPPONENTS: Opp[] = [
  { id: 'rookie', name: 'Rookie', emoji: '🤖', win: 75, mult: 1.4, skill: 0.42 },
  { id: 'pro', name: 'Pro', emoji: '🦾', win: 50, mult: 2.0, skill: 0.66 },
  { id: 'legend', name: 'Legend', emoji: '👾', win: 30, mult: 3.5, skill: 0.9 },
];

export function OpponentPicker({ accent, accentFg, value, onPick }: { accent: string; accentFg: string; value: string; onPick: (o: Opp) => void }) {
  return (
    <View style={styles.oppRow}>
      {OPPONENTS.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => { haptic.select(); onPick(o); }} style={[styles.oppCard, { borderColor: on ? accent : 'rgba(255,255,255,0.14)', backgroundColor: on ? accent + '1A' : 'rgba(255,255,255,0.05)' }]}>
            <Text style={styles.oppEmoji}>{o.emoji}</Text>
            <Text style={styles.oppName}>{o.name}</Text>
            <Text style={[styles.oppWin, { color: on ? accent : 'rgba(255,255,255,0.6)' }]}>~{o.win}% win</Text>
            <View style={[styles.oppMult, { backgroundColor: on ? accent : 'rgba(255,255,255,0.12)' }]}><Text style={[styles.oppMultTxt, { color: on ? accentFg : '#fff' }]}>{o.mult}×</Text></View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CloseBtn({ onClose, top }: { onClose: () => void; top?: number }) {
  return (
    <Pressable onPress={onClose} hitSlop={12} style={[styles.close, top != null && { position: 'absolute', left: 16, top, zIndex: 20 }]}>
      <ExitIcon size={14} color="#fff" />
    </Pressable>
  );
}

export function StakeScreen({ emoji, title, blurb, accent, accentFg, balance, stake, onPick, onStart }: {
  emoji: string; title: string; blurb: string; accent: string; accentFg: string; balance: number; stake: number; onPick: (v: number) => void; onStart: () => void;
}) {
  return (
    <View style={styles.center}>
      <Text style={{ fontSize: 60 }}>{emoji}</Text>
      <Text style={styles.bigTitle}>{title}</Text>
      <Text style={styles.sub}>{blurb}</Text>
      <Text style={styles.stakeLbl}>Your stake</Text>
      <View style={styles.chipRow}>
        {STAKES.map((s) => {
          const on = s === stake; const dis = s > balance;
          return (
            <Pressable key={s} disabled={dis} onPress={() => { haptic.select(); onPick(s); }} style={[styles.chip, { borderColor: on ? accent : 'rgba(255,255,255,0.18)', backgroundColor: on ? accent : 'rgba(255,255,255,0.06)' }, dis && { opacity: 0.3 }]}>
              <Text style={[styles.chipTxt, { color: on ? accentFg : '#fff' }]}>{s === 0 ? 'Free' : `⟡${s}`}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.balLine}>Balance ⟡{balance.toLocaleString()}</Text>
      <Pressable onPress={onStart} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>{stake > 0 ? `Play · ⟡${stake}` : 'Play free'}</Text></Pressable>
    </View>
  );
}

export function ResultScreen({ emoji, title, detail, delta, accent, accentFg, onAgain, onClose }: {
  emoji: string; title: string; detail: string; delta: number; accent: string; accentFg: string; onAgain: () => void; onClose: () => void;
}) {
  return (
    <View style={styles.center}>
      <Text style={{ fontSize: 56 }}>{emoji}</Text>
      <Text style={styles.bigTitle}>{title}</Text>
      <Text style={styles.scoreLine}>{detail}</Text>
      <Text style={[styles.deltaTxt, { color: delta > 0 ? '#4ade80' : delta < 0 ? '#f87171' : 'rgba(255,255,255,0.75)' }]}>
        {delta > 0 ? `+⟡${delta} to your wallet` : delta < 0 ? `−⟡${-delta} lost` : 'Nice run'}
      </Text>
      <View style={styles.doneRow}>
        <Pressable onPress={onAgain} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>Play again</Text></Pressable>
        <Pressable onPress={onClose} style={styles.ctaGhost}><Text style={styles.ctaGhostTxt}>Done</Text></Pressable>
      </View>
    </View>
  );
}

/** HUD chip for score / timer / pot. */
export function Hud({ label, value, style }: { label: string; value: string | number; style?: object }) {
  return (
    <View style={[styles.hud, style]}>
      <Text style={styles.hudLbl}>{label}</Text>
      <Text style={styles.hudVal}>{value}</Text>
    </View>
  );
}

export function TopBar({ children, onClose }: { children?: React.ReactNode; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
      <CloseBtn onClose={onClose} />
      <View style={styles.flex} />
      {children}
    </View>
  );
}

export const kitStyles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  hud: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', minWidth: 72 },
  hudLbl: { color: 'rgba(255,255,255,0.55)', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  hudVal: { color: '#fff', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34, gap: 7 },
  bigTitle: { color: '#fff', fontSize: 29, fontWeight: '900', marginTop: 8, textAlign: 'center', letterSpacing: -0.4 },
  sub: { color: 'rgba(255,255,255,0.7)', fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginTop: 4 },
  stakeLbl: { color: 'rgba(255,255,255,0.55)', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 22 },
  chipRow: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9, minWidth: 62, alignItems: 'center' },
  chipTxt: { fontSize: 14, fontWeight: '800' },
  oppRow: { flexDirection: 'row', gap: 10, marginTop: 12, alignSelf: 'stretch' },
  oppCard: { flex: 1, borderWidth: 1.5, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 3 },
  oppEmoji: { fontSize: 30 },
  oppName: { color: '#fff', fontSize: 14, fontWeight: '900' },
  oppWin: { fontSize: 11.5, fontWeight: '700' },
  oppMult: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
  oppMultTxt: { fontSize: 13, fontWeight: '900' },
  balLine: { color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: '600', marginTop: 12 },
  scoreLine: { color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  deltaTxt: { fontSize: 18, fontWeight: '900', marginTop: 8 },
  cta: { borderRadius: 999, paddingHorizontal: 34, paddingVertical: 14, marginTop: 18 },
  ctaTxt: { fontSize: 16, fontWeight: '900' },
  ctaGhost: { borderRadius: 999, paddingHorizontal: 26, paddingVertical: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)', marginTop: 18 },
  ctaGhostTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  doneRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
});

export { styles as gameKitStyles };
