/**
 * ShowEpisode — MixStar's flagship interactive reality episode, "Lockdown".
 *
 * Five strangers, one exit. It plays as a real episode, not a one-shot bet:
 *   • an intro to the cast (name · trait · live audience support)
 *   • three elimination rounds — each has a challenge, a live phase where the support
 *     meters drift and a reaction ticker scrolls, and YOUR prediction (who gets voted
 *     out) with an optional stake that pays at live odds
 *   • a round-2 immunity twist that can save the favorite
 *   • a finale where the last two face off and YOUR vote is the deciding audience vote
 *     (it can genuinely flip a close result) — back your pick to win the pot
 *   • a crown screen with the winner + your episode scorecard
 * Still virtual — no crypto.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { haptic } from '../../utils/haptics';
import { type ShellTheme, type HomeItem } from '../../data/one01/platform';
import { useOne01PlatformStore } from '../../stores/one01PlatformStore';
import { ExitIcon } from './brand';

type C = { id: string; name: string; emoji: string; trait: string; support: number };

const CAST0: C[] = [
  { id: 'mara', name: 'Mara', emoji: '🧗‍♀️', trait: 'The strategist', support: 22 },
  { id: 'theo', name: 'Theo', emoji: '🧑‍🚀', trait: 'The wildcard', support: 18 },
  { id: 'ines', name: 'Inès', emoji: '💃', trait: 'The charmer', support: 24 },
  { id: 'kwame', name: 'Kwame', emoji: '🧑‍🍳', trait: 'The peacemaker', support: 20 },
  { id: 'ryo', name: 'Ryo', emoji: '🥷', trait: 'The dark horse', support: 16 },
];

type Round = { name: string; flavor: string; twist: 'immunity' | null; events: string[] };
const ROUNDS: Round[] = [
  { name: 'The Vault', flavor: 'A trust game in the dark — someone always betrays.', twist: null,
    events: ['Mara locks the vault early — the house is furious.', 'Theo makes a reckless gamble…', 'An alliance cracks on live camera.'] },
  { name: 'Endurance', flavor: 'Last hands on the pillar win immunity.', twist: 'immunity',
    events: ['Three hours in and nobody blinks.', 'Inès whispers a deal to Ryo.', 'The favorite grabs immunity — safe tonight.'] },
  { name: 'The Reckoning', flavor: 'Open vote. No more hiding.', twist: null,
    events: ['Old betrayals resurface on the big screen.', 'The house turns on the frontrunner.', 'A shock swing in the final seconds.'] },
];

const FINALE_EVENTS = ['The jury files in.', 'The votes are read one by one…', 'It’s neck and neck — the room is silent.'];
const clampOdds = (p: number) => Math.min(8, Math.max(1.2, 1 / Math.max(0.08, p)));
const norm = (list: C[]): C[] => { const s = list.reduce((a, c) => a + c.support, 0) || 1; return list.map((c) => ({ ...c, support: (c.support / s) * 100 })); };

export function ShowEpisode({ th, item, onClose }: { th: ShellTheme; item: HomeItem; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const accent = th.accent; // MixStar violet
  const accentFg = '#fff';
  const colW = Math.min(width - 36, 440);

  const balance = useOne01PlatformStore((s) => s.balance);
  const credit = useOne01PlatformStore((s) => s.credit);
  const debit = useOne01PlatformStore((s) => s.debit);
  const notePlay = useOne01PlatformStore((s) => s.notePlay);

  const [cast, setCast] = useState<C[]>(() => norm(CAST0));
  const [phase, setPhase] = useState<'intro' | 'challenge' | 'predict' | 'live' | 'reveal' | 'finaleP' | 'finaleLive' | 'crown'>('intro');
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [stake, setStake] = useState(50);
  const [lockedOdds, setLockedOdds] = useState(1);
  const [timer, setTimer] = useState(6);
  const [ticker, setTicker] = useState<string[]>([]);
  const [eliminated, setEliminated] = useState<C | null>(null);
  const [lastWin, setLastWin] = useState<number | null>(null); // payout from the last reveal (null = no stake)
  const [decisive, setDecisive] = useState(false);
  const [winner, setWinner] = useState<C | null>(null);
  // scorecard
  const [calls, setCalls] = useState(0);
  const [net, setNet] = useState(0);

  // the room drifts during 'live'; resolve from the freshest values via a ref
  const castRef = useRef(cast); castRef.current = cast;

  // remember the episode once it crowns (best = vote-offs called; a win = backed the winner)
  const noted = useRef(false);
  useEffect(() => {
    if (phase === 'intro') { noted.current = false; return; }
    if (phase === 'crown' && !noted.current) { noted.current = true; notePlay('lockdown', { score: calls, win: lastHit }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const immuneId = useMemo(() => {
    if (phase === 'intro' || round >= ROUNDS.length) return null;
    return ROUNDS[round].twist === 'immunity' ? [...cast].sort((a, b) => b.support - a.support)[0]?.id ?? null : null;
  }, [phase, round, cast]);

  // elimination weights → probabilities → odds (lower support = more likely out; immune = safe)
  const outOdds = useMemo(() => {
    const w = cast.map((c) => ({ id: c.id, w: c.id === immuneId ? 0 : Math.max(2, 32 - c.support) + 5 }));
    const sum = w.reduce((a, x) => a + x.w, 0) || 1;
    const m: Record<string, number> = {};
    w.forEach((x) => { m[x.id] = x.w === 0 ? 0 : clampOdds(x.w / sum); });
    return m;
  }, [cast, immuneId]);

  // finale: back-the-winner odds from support
  const winOdds = useMemo(() => {
    const sum = cast.reduce((a, c) => a + c.support, 0) || 1;
    const m: Record<string, number> = {};
    cast.forEach((c) => { m[c.id] = clampOdds(c.support / sum); });
    return m;
  }, [cast]);

  const isFinale = phase === 'finaleP' || phase === 'finaleLive';
  const liveing = phase === 'live' || phase === 'finaleLive';

  /* ── live simulation: drift support + reveal ticker + countdown ── */
  useEffect(() => {
    if (!liveing) return;
    const events = isFinale ? FINALE_EVENTS : ROUNDS[round].events;
    setTicker([]); setTimer(6);
    let t = 6;
    const clock = setInterval(() => {
      t -= 1; setTimer(Math.max(0, t));
      // drift the room
      setCast((prev) => norm(prev.map((c) => ({ ...c, support: Math.max(4, c.support + (Math.random() * 6 - 3) + (c.id === immuneId ? 1.5 : 0)) }))));
      // reveal an event every couple seconds
      const idx = Math.floor((6 - t) / 2);
      if (idx >= 0 && idx < events.length) setTicker((tk) => (tk.includes(events[idx]) ? tk : [...tk, events[idx]]));
      if (t <= 0) { clearInterval(clock); if (isFinale) resolveFinale(); else resolveRound(); }
    }, 1000);
    return () => clearInterval(clock);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const resolveRound = () => {
    // weighted-random elimination, respecting immunity (use the freshest drifted room)
    const pool = castRef.current.filter((c) => c.id !== immuneId);
    const weights = pool.map((c) => Math.max(2, 32 - c.support) + 5);
    const total = weights.reduce((a, w) => a + w, 0);
    let roll = Math.random() * total; let out = pool[0];
    for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) { out = pool[i]; break; } }
    const hit = pick === out.id;
    let win: number | null = null;
    if (pick) {
      if (stake > 0) { if (hit) { const w = Math.round(stake * lockedOdds); win = w; credit(w, `${item.title} · called the vote-off`); setNet((n) => n + (w - stake)); } else { win = 0; setNet((n) => n - stake); } }
      else { win = null; if (hit) credit(5, `${item.title} · free call`); }
      if (hit) setCalls((c) => c + 1);
    }
    setLastWin(win); setEliminated(out); setLastHit(hit);
    haptic[hit ? 'success' : 'warning']();
    setPhase('reveal');
  };

  const [lastHit, setLastHit] = useState(false);

  const nextRound = () => {
    const remaining = cast.filter((c) => c.id !== eliminated?.id);
    setCast(norm(remaining)); setPick(null); setEliminated(null); setLastWin(null);
    if (remaining.length > 2) { setRound((r) => r + 1); setPhase('challenge'); }
    else { setPhase('finaleP'); }
    haptic.select();
  };

  const resolveFinale = () => {
    const [a, b] = castRef.current;
    const na = a.support + (Math.random() * 10 - 5);
    const nb = b.support + (Math.random() * 10 - 5);
    const VOTE = 9;
    const ta = (pick === a.id ? na + VOTE : na);
    const tb = (pick === b.id ? nb + VOTE : nb);
    const w = ta >= tb ? a : b;
    const flipped = (na >= nb) !== (ta >= tb);
    const hit = pick === w.id;
    let win: number | null = null;
    if (stake > 0) { if (hit) { const w = Math.round(stake * lockedOdds); win = w; credit(w, `${item.title} · backed the winner`); setNet((n) => n + (w - stake)); } else { win = 0; setNet((n) => n - stake); } }
    else if (hit) credit(5, `${item.title} · free vote`);
    setLastWin(win); setWinner(w); setDecisive(flipped); setLastHit(hit);
    haptic.success();
    setPhase('crown');
  };

  const lockPrediction = () => {
    if (!pick) return;
    if (stake > 0 && !debit(stake, `${item.title} · ${isFinale ? 'final vote' : 'round bet'}`)) { haptic.warning(); return; }
    setLockedOdds((isFinale ? winOdds : outOdds)[pick] ?? 1);
    haptic.press();
    setPhase(isFinale ? 'finaleLive' : 'live');
  };

  const lead = [...cast].sort((a, b) => b.support - a.support)[0];
  const r = ROUNDS[Math.min(round, ROUNDS.length - 1)];

  /* ── bar row ── */
  const Bar = ({ c, mode }: { c: C; mode: 'predict' | 'live' | 'finale' }) => {
    const selected = pick === c.id;
    const immune = c.id === immuneId;
    const odds = (isFinale ? winOdds : outOdds)[c.id] ?? 1;
    const tappable = (phase === 'predict' || phase === 'finaleP') && !immune;
    return (
      <Pressable key={c.id} disabled={!tappable} onPress={() => { haptic.select(); setPick(c.id); }} style={[styles.bar, { borderColor: selected ? accent : 'rgba(255,255,255,0.12)' }]}>
        <View style={styles.barFillWrap}><View style={[styles.barFill, { width: `${Math.round(c.support)}%`, backgroundColor: selected ? accent : immune ? 'rgba(96,165,250,0.4)' : 'rgba(255,255,255,0.14)' }]} /></View>
        <View style={styles.barRow}>
          <Text style={{ fontSize: 22 }}>{c.emoji}</Text>
          <View style={styles.flex}>
            <Text style={styles.barName}>{c.name}{immune ? '  🛡️' : ''}</Text>
            <Text style={styles.barTrait}>{selected ? (mode === 'finale' ? 'your vote' : 'you called out') : immune ? 'immune — safe tonight' : c.trait}</Text>
          </View>
          {mode === 'predict' && !immune ? <Text style={styles.barOdds}>{odds.toFixed(1)}×</Text> : null}
          <Text style={styles.barPct}>{Math.round(c.support)}%</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <LinearGradient colors={item.bg ?? ['#0F2A3A', '#061018']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.root}>
      <View style={[styles.topbar, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.close}><ExitIcon size={14} color="#fff" /></Pressable>
        <View style={styles.flex} />
        {(liveing) && <View style={styles.liveTag}><View style={styles.liveDot} /><Text style={styles.liveTxt}>LIVE · 0:{timer < 10 ? `0${timer}` : timer}</Text></View>}
        {!liveing && phase !== 'intro' && <View style={styles.epTag}><Text style={styles.epTxt}>{isFinale || phase === 'crown' ? 'FINALE' : `ROUND ${round + 1}/3`}</Text></View>}
      </View>

      <View style={[styles.body, { width: colW }]}>
        {/* ── INTRO ── */}
        {phase === 'intro' && (
          <View style={styles.pad}>
            <Text style={{ fontSize: 52, textAlign: 'center' }}>{item.emoji ?? '🔒'}</Text>
            <Text style={styles.h1}>Lockdown</Text>
            <Text style={styles.lede}>Five strangers. One exit. The house votes someone out every round — you call who goes, then cast the deciding vote in the finale.</Text>
            <Text style={styles.castHdr}>Tonight’s cast</Text>
            <View style={{ gap: 9, marginTop: 10 }}>
              {cast.map((c) => (
                <View key={c.id} style={styles.castCard}>
                  <Text style={{ fontSize: 24 }}>{c.emoji}</Text>
                  <View style={styles.flex}><Text style={styles.barName}>{c.name}</Text><Text style={styles.barTrait}>{c.trait}</Text></View>
                  <Text style={styles.barPct}>{Math.round(c.support)}%</Text>
                </View>
              ))}
            </View>
            <Pressable onPress={() => { haptic.press(); setPhase('challenge'); }} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>Start the episode ›</Text></Pressable>
          </View>
        )}

        {/* ── CHALLENGE card ── */}
        {phase === 'challenge' && (
          <View style={[styles.pad, styles.centerCol]}>
            <Text style={styles.roundKicker}>ROUND {round + 1} · CHALLENGE</Text>
            <Text style={styles.h1}>{r.name}</Text>
            <Text style={styles.lede}>{r.flavor}</Text>
            {r.twist === 'immunity' && <View style={styles.twistPill}><Text style={styles.twistTxt}>🛡️ Twist: tonight’s favorite wins immunity</Text></View>}
            <Pressable onPress={() => { haptic.select(); setPick(null); setStake(50); setPhase('predict'); }} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>Enter the house ›</Text></Pressable>
          </View>
        )}

        {/* ── PREDICT / LIVE / FINALE share the stage + bars ── */}
        {(phase === 'predict' || phase === 'live' || phase === 'finaleP' || phase === 'finaleLive') && (
          <View style={styles.pad}>
            <Text style={styles.stageQ}>
              {phase === 'predict' ? 'Who gets voted out?' : phase === 'finaleP' ? 'The final two — who wins?' : phase === 'finaleLive' ? 'The votes are in…' : `The house is deciding…`}
            </Text>
            <Text style={styles.stageSub}>{isFinale ? 'Your vote is the deciding audience vote.' : liveing ? `Leading the room: ${lead?.name}` : `${r.name} · lower support, higher risk`}</Text>

            <View style={{ gap: 9, marginTop: 14 }}>
              {cast.map((c) => <Bar key={c.id} c={c} mode={isFinale ? 'finale' : phase === 'live' ? 'live' : 'predict'} />)}
            </View>

            {/* live ticker */}
            {liveing && (
              <View style={styles.ticker}>
                {ticker.map((t, i) => (<View key={i} style={styles.tickRow}><Text style={[styles.tickDot, { color: accent }]}>›</Text><Text style={styles.tickTxt}>{t}</Text></View>))}
                {ticker.length === 0 && <Text style={styles.tickTxt}>Cameras rolling…</Text>}
              </View>
            )}

            {/* predict controls */}
            {(phase === 'predict' || phase === 'finaleP') && (
              <View style={styles.foot}>
                <View style={styles.chipRow}>
                  {[0, 25, 50, 100].map((s) => { const on = s === stake; const dis = s > balance; return (
                    <Pressable key={s} disabled={dis} onPress={() => { haptic.select(); setStake(s); }} style={[styles.chip, { borderColor: on ? accent : 'rgba(255,255,255,0.18)', backgroundColor: on ? accent : 'rgba(255,255,255,0.06)' }, dis && { opacity: 0.3 }]}>
                      <Text style={[styles.chipTxt, { color: on ? accentFg : '#fff' }]}>{s === 0 ? 'Free' : `⟡${s}`}</Text>
                    </Pressable>); })}
                </View>
                <Pressable onPress={lockPrediction} disabled={!pick} style={[styles.cta, styles.full, { backgroundColor: pick ? accent : 'rgba(255,255,255,0.14)', marginTop: 12 }]}>
                  <Text style={[styles.ctaTxt, { color: pick ? accentFg : 'rgba(255,255,255,0.5)' }]}>
                    {!pick ? (isFinale ? 'Pick who wins' : 'Pick who’s out') : stake > 0 ? `${isFinale ? 'Vote & back' : 'Call it'} · ⟡${stake} → ⟡${Math.round(stake * ((isFinale ? winOdds : outOdds)[pick] ?? 1))}` : isFinale ? 'Cast free vote' : 'Call it free'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* ── REVEAL ── */}
        {phase === 'reveal' && eliminated && (
          <View style={[styles.pad, styles.centerCol]}>
            <Text style={{ fontSize: 56 }}>{eliminated.emoji}</Text>
            <Text style={styles.revealName}>{eliminated.name} is out</Text>
            <Text style={styles.lede}>The house has spoken. {eliminated.name} leaves the Lockdown.</Text>
            {pick && (
              <Text style={[styles.resultTxt, { color: lastHit ? '#4ade80' : '#f87171' }]}>
                {lastHit ? (lastWin ? `You called it — +⟡${lastWin}` : 'You called it! 🎯') : lastWin === 0 ? `Not this time — −⟡${stake}` : 'You missed that one'}
              </Text>
            )}
            <Pressable onPress={nextRound} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>{cast.length - 1 > 2 ? 'Next round ›' : 'To the finale ›'}</Text></Pressable>
          </View>
        )}

        {/* ── CROWN ── */}
        {phase === 'crown' && winner && (
          <View style={[styles.pad, styles.centerCol]}>
            <Text style={{ fontSize: 60 }}>👑</Text>
            <Text style={styles.h1}>{winner.name} wins Lockdown</Text>
            <Text style={styles.lede}>{winner.emoji} {winner.trait} takes the season.{decisive ? ' Your vote was the one that decided it.' : ''}</Text>
            {pick && (
              <Text style={[styles.resultTxt, { color: lastHit ? '#4ade80' : '#f87171' }]}>
                {lastHit ? (lastWin ? `You backed the winner — +⟡${lastWin}` : 'You backed the winner! 🏆') : lastWin === 0 ? `Your pick lost — −⟡${stake}` : 'Your pick didn’t take it'}
              </Text>
            )}
            <View style={styles.scoreCard}>
              <View style={styles.scoreCell}><Text style={styles.scoreNum}>{calls}/3</Text><Text style={styles.scoreLbl}>vote-offs called</Text></View>
              <View style={styles.scoreDiv} />
              <View style={styles.scoreCell}><Text style={[styles.scoreNum, { color: net >= 0 ? '#4ade80' : '#f87171' }]}>{net >= 0 ? '+' : ''}⟡{net}</Text><Text style={styles.scoreLbl}>episode net</Text></View>
            </View>
            <View style={styles.doneRow}>
              <Pressable onPress={() => { setCast(norm(CAST0)); setRound(0); setPick(null); setCalls(0); setNet(0); setWinner(null); setPhase('intro'); }} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>Watch again</Text></Pressable>
              <Pressable onPress={onClose} style={styles.ctaGhost}><Text style={styles.ctaGhostTxt}>Done</Text></Pressable>
            </View>
          </View>
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, alignItems: 'center' },
  flex: { flex: 1 },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, alignSelf: 'stretch' },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#ef2d56', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  liveTxt: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 0.3, fontVariant: ['tabular-nums'] },
  epTag: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  epTxt: { color: '#fff', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4 },

  body: { flex: 1, alignSelf: 'center' },
  pad: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20 },
  centerCol: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 7 },
  h1: { color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: -0.5, textAlign: 'center', marginTop: 8 },
  lede: { color: 'rgba(255,255,255,0.72)', fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginTop: 4 },
  castHdr: { color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 24 },
  castCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 12 },

  roundKicker: { color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  twistPill: { backgroundColor: 'rgba(96,165,250,0.18)', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, marginTop: 14 },
  twistTxt: { color: '#93C5FD', fontSize: 13.5, fontWeight: '800' },

  stageQ: { color: '#fff', fontSize: 23, fontWeight: '900', letterSpacing: -0.3 },
  stageSub: { color: 'rgba(255,255,255,0.65)', fontSize: 13.5, marginTop: 3, fontWeight: '600' },

  bar: { height: 60, borderRadius: 15, borderWidth: 1.5, overflow: 'hidden', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' },
  barFillWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  barFill: { height: '100%' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 15 },
  barName: { color: '#fff', fontSize: 16, fontWeight: '800' },
  barTrait: { color: 'rgba(255,255,255,0.7)', fontSize: 12.5, marginTop: 1, fontWeight: '600' },
  barOdds: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  barPct: { color: '#fff', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'right' },

  ticker: { marginTop: 14, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 13, padding: 13, gap: 7, minHeight: 56 },
  tickRow: { flexDirection: 'row', gap: 8 },
  tickDot: { fontSize: 14, fontWeight: '900' },
  tickTxt: { color: 'rgba(255,255,255,0.82)', fontSize: 13.5, fontWeight: '600', flex: 1, lineHeight: 19 },

  foot: { marginTop: 16 },
  chipRow: { flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap' },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9, minWidth: 60, alignItems: 'center' },
  chipTxt: { fontSize: 14, fontWeight: '800' },

  revealName: { color: '#fff', fontSize: 27, fontWeight: '900', marginTop: 8, textAlign: 'center' },
  resultTxt: { fontSize: 16, fontWeight: '900', marginTop: 10, textAlign: 'center' },

  scoreCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, marginTop: 18, gap: 18 },
  scoreCell: { alignItems: 'center' },
  scoreNum: { color: '#fff', fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  scoreLbl: { color: 'rgba(255,255,255,0.6)', fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  scoreDiv: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.18)' },

  cta: { borderRadius: 999, paddingHorizontal: 32, paddingVertical: 14, marginTop: 18 },
  full: { alignItems: 'center', alignSelf: 'stretch' },
  ctaTxt: { fontSize: 16, fontWeight: '900' },
  ctaGhost: { borderRadius: 999, paddingHorizontal: 26, paddingVertical: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)', marginTop: 18 },
  ctaGhostTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  doneRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
});
