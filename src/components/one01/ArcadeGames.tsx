/**
 * ArcadeGames — three genuinely playable Winzi games, each its own mechanic, sharing the
 * GameKit stake/result chrome. All virtual credits, no crypto.
 *   • SniperGame  — precision timing: fire when the shrinking reticle is tightest on the target.
 *   • StrikerGame — penalty shootout: read the keeper's lean, pick a corner, beat the dive.
 *   • RacerGame   — endless lane-dodge: steer between lanes; a live pot grows with distance,
 *                   bank it any time or crash and lose the stake. Powers racer/drift/speedway/kart.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { haptic } from '../../utils/haptics';
import { type ShellTheme, type HomeItem } from '../../data/one01/platform';
import { useOne01PlatformStore } from '../../stores/one01PlatformStore';
import { StakeScreen, ResultScreen, TopBar, Hud, kitStyles } from './GameKit';

const GOLD_FG = '#1A1403';

/* ══════════════════════════ SNIPER ══════════════════════════ */

const S_SHOTS = 8;
const S_RMAX = 1, S_RMIN = 0.18, S_DUR = 1150, S_TARGET = 430, S_RETICLE = 170;

export function SniperGame({ th, item, onClose }: { th: ShellTheme; item: HomeItem; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const accent = th.accent, accentFg = GOLD_FG;
  const balance = useOne01PlatformStore((s) => s.balance);
  const credit = useOne01PlatformStore((s) => s.credit);
  const debit = useOne01PlatformStore((s) => s.debit);
  const notePlay = useOne01PlatformStore((s) => s.notePlay);

  const [phase, setPhase] = useState<'stake' | 'play' | 'done'>('stake');
  const [stake, setStake] = useState(100);
  const [shot, setShot] = useState(0);
  const [score, setScore] = useState(0);
  const [ring, setRing] = useState(1);
  const [pos, setPos] = useState({ x: width / 2, y: height / 2 });
  const [pop, setPop] = useState<{ pts: number; k: number } | null>(null);
  const [delta, setDelta] = useState(0);

  const shotRef = useRef(0), scoreRef = useRef(0), ringRef = useRef(1), t0 = useRef(0), fired = useRef(false), loop = useRef<ReturnType<typeof setInterval> | null>(null);

  const topSafe = insets.top + 108, botSafe = insets.bottom + 110;
  const areaH = Math.max(160, height - topSafe - botSafe);

  const finish = useCallback(() => {
    const sc = scoreRef.current, win = sc >= S_TARGET;
    let d = 0;
    if (stake > 0) { if (win) { d = stake; credit(stake * 2, `${item.title} · bullseye bonus`); } else d = -stake; }
    else if (sc > 0) credit(Math.round(sc / 25), `${item.title} · practice`);
    notePlay(item.id, { score: sc, win }); setDelta(d); haptic[win || stake === 0 ? 'success' : 'warning'](); setPhase('done');
  }, [stake, credit, notePlay, item.id, item.title]);

  const beginShot = useCallback(() => {
    fired.current = false; t0.current = Date.now(); setRing(1); ringRef.current = 1;
    setPos({ x: 44 + Math.random() * (width - 88), y: topSafe + 30 + Math.random() * (areaH - 60) });
    if (loop.current) clearInterval(loop.current);
    loop.current = setInterval(() => {
      const p = (Date.now() - t0.current) / S_DUR, pc = Math.min(1, p);
      const r = S_RMAX - (S_RMAX - S_RMIN) * (1 - Math.abs(2 * pc - 1));
      ringRef.current = r; setRing(r);
      if (p >= 1.12 && !fired.current) resolveShot(0);
    }, 16);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, areaH, topSafe]);

  const resolveShot = useCallback((pts: number) => {
    if (fired.current && pts !== 0) return;
    fired.current = true; if (loop.current) clearInterval(loop.current);
    scoreRef.current += pts; setScore(scoreRef.current);
    if (pts > 0) setPop({ pts, k: Date.now() });
    shotRef.current += 1; setShot(shotRef.current);
    haptic[pts >= 70 ? 'success' : pts > 0 ? 'select' : 'warning']();
    setTimeout(() => { if (shotRef.current >= S_SHOTS) finish(); else beginShot(); }, 420);
  }, [beginShot, finish]);

  const fire = () => {
    if (fired.current || phase !== 'play') return;
    const r = ringRef.current, closeness = Math.max(0, 1 - (r - S_RMIN) / (S_RMAX - S_RMIN));
    resolveShot(Math.round(100 * Math.pow(closeness, 1.4)));
  };
  const fireRef = useRef(fire); fireRef.current = fire;

  useEffect(() => () => { if (loop.current) clearInterval(loop.current); }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const k = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); fireRef.current(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const start = () => { if (stake > 0 && !debit(stake, `${item.title} · stake`)) { haptic.warning(); return; } haptic.press(); scoreRef.current = 0; shotRef.current = 0; setScore(0); setShot(0); setPhase('play'); beginShot(); };

  const rPx = S_RETICLE * ring;
  return (
    <LinearGradient colors={['#161203', '#0A0A0A']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={kitStyles.root}>
      <TopBar onClose={onClose}>
        {phase === 'play' && <><Hud label="SHOT" value={`${Math.min(shot + 1, S_SHOTS)}/${S_SHOTS}`} /><Hud label="SCORE" value={score} /></>}
      </TopBar>

      {phase === 'stake' && <StakeScreen emoji={item.emoji ?? '🎯'} title="Sniper" blurb="A reticle tightens on each target. Tap (or press Space) at the split-second it’s smallest for a bullseye. 8 shots — beat 430 to win." accent={accent} accentFg={accentFg} balance={balance} stake={stake} onPick={setStake} onStart={start} />}

      {phase === 'play' && (
        <Pressable onPress={fire} style={styles.area}>
          {/* target */}
          <View style={[styles.bullseye, { left: pos.x - 26, top: pos.y - 26 }]}>
            <View style={styles.bOuter} /><View style={styles.bMid} /><View style={[styles.bDot, { backgroundColor: accent }]} />
          </View>
          {/* shrinking reticle */}
          <View pointerEvents="none" style={[styles.reticle, { width: rPx, height: rPx, borderRadius: rPx / 2, left: pos.x - rPx / 2, top: pos.y - rPx / 2, borderColor: ring < 0.32 ? '#4ade80' : accent, opacity: 0.9 }]} />
          {pop && <Text key={pop.k} style={[styles.pop, { left: pos.x - 30, top: pos.y - 64, color: pop.pts >= 70 ? '#4ade80' : '#fff' }]}>+{pop.pts}</Text>}
          <Text style={[styles.hint, { bottom: insets.bottom + 26 }]}>Tap anywhere to fire</Text>
        </Pressable>
      )}

      {phase === 'done' && <ResultScreen emoji={score >= S_TARGET ? '🏆' : '🎯'} title={score >= S_TARGET ? 'Sharp shooter!' : 'Run over'} detail={`Score ${score} · target ${S_TARGET}`} delta={delta} accent={accent} accentFg={accentFg} onAgain={() => setPhase('stake')} onClose={onClose} />}
    </LinearGradient>
  );
}

/* ══════════════════════════ STRIKER ══════════════════════════ */

const K_SHOTS = 5, K_WIN = 3;
const ZONES = ['TL', 'TC', 'TR', 'BL', 'BC', 'BR'] as const;
type Zone = typeof ZONES[number];
const colOf = (z: Zone) => (z[1] === 'L' ? 0 : z[1] === 'C' ? 1 : 2);

export function StrikerGame({ th, item, onClose }: { th: ShellTheme; item: HomeItem; onClose: () => void }) {
  const accent = th.accent, accentFg = GOLD_FG;
  const balance = useOne01PlatformStore((s) => s.balance);
  const credit = useOne01PlatformStore((s) => s.credit);
  const debit = useOne01PlatformStore((s) => s.debit);
  const notePlay = useOne01PlatformStore((s) => s.notePlay);

  const [phase, setPhase] = useState<'stake' | 'play' | 'done'>('stake');
  const [stake, setStake] = useState(100);
  const [shot, setShot] = useState(0);
  const [goals, setGoals] = useState(0);
  const [keeper, setKeeper] = useState<Zone>('BC');
  const [lean, setLean] = useState(0); // -1 left, 0 centre, 1 right (the tell)
  const [reveal, setReveal] = useState<{ pick: Zone; saved: boolean } | null>(null);
  const [delta, setDelta] = useState(0);
  const busy = useRef(false);

  const nextKeeper = useCallback(() => {
    const kz = ZONES[Math.floor(Math.random() * ZONES.length)];
    setKeeper(kz);
    const trueSide = colOf(kz) - 1; // -1,0,1
    setLean(Math.random() < 0.7 ? trueSide : [-1, 0, 1][Math.floor(Math.random() * 3)]);
  }, []);

  const start = () => { if (stake > 0 && !debit(stake, `${item.title} · stake`)) { haptic.warning(); return; } haptic.press(); setGoals(0); setShot(0); setReveal(null); busy.current = false; nextKeeper(); setPhase('play'); };

  const shoot = (pick: Zone) => {
    if (busy.current || phase !== 'play') return;
    busy.current = true;
    const saved = pick === keeper;
    const g = goals + (saved ? 0 : 1);
    setReveal({ pick, saved }); if (!saved) setGoals(g);
    haptic[saved ? 'warning' : 'success']();
    setTimeout(() => {
      const n = shot + 1; setShot(n); setReveal(null);
      if (n >= K_SHOTS) {
        const win = g >= K_WIN; let d = 0;
        if (stake > 0) { if (win) { d = stake; credit(stake * 2, `${item.title} · shootout won`); } else d = -stake; }
        else if (g > 0) credit(g * 3, `${item.title} · practice`);
        notePlay(item.id, { score: g, win }); setDelta(d); haptic[win || stake === 0 ? 'success' : 'warning'](); setPhase('done');
      } else { nextKeeper(); busy.current = false; }
    }, 1050);
  };

  return (
    <LinearGradient colors={['#07210F', '#05140A']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={kitStyles.root}>
      <TopBar onClose={onClose}>
        {phase === 'play' && <><Hud label="PEN" value={`${Math.min(shot + 1, K_SHOTS)}/${K_SHOTS}`} /><Hud label="GOALS" value={goals} /></>}
      </TopBar>

      {phase === 'stake' && <StakeScreen emoji={item.emoji ?? '⚽'} title="Striker" blurb="Penalty shootout. The keeper tips their lean before each kick — read it, pick the opposite corner. 5 kicks — score 3 to win." accent={accent} accentFg={accentFg} balance={balance} stake={stake} onPick={setStake} onStart={start} />}

      {phase === 'play' && (
        <View style={styles.kWrap}>
          <Text style={styles.kTell}>{reveal ? (reveal.saved ? '🧤 Saved!' : '⚽ GOAL!') : `Keeper leans ${lean < 0 ? '◀ left' : lean > 0 ? 'right ▶' : '▲ centre'}`}</Text>
          <View style={styles.goal}>
            {/* net */}
            <LinearGradient colors={['rgba(255,255,255,0.1)', 'rgba(255,255,255,0.03)']} style={StyleSheet.absoluteFill} />
            {ZONES.map((z) => {
              const picked = reveal?.pick === z, keeperHere = reveal && keeper === z;
              return (
                <Pressable key={z} disabled={!!reveal} onPress={() => shoot(z)} style={[styles.zone, { borderColor: picked ? accent : 'rgba(255,255,255,0.14)' }]}>
                  {keeperHere ? <Text style={styles.keeper}>🧤</Text> : picked ? <Text style={styles.ball}>⚽</Text> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.hint, { position: 'relative', marginTop: 16 }]}>Tap a corner to shoot</Text>
        </View>
      )}

      {phase === 'done' && <ResultScreen emoji={goals >= K_WIN ? '🏆' : '🧤'} title={goals >= K_WIN ? 'Shootout won!' : 'Keeper’s night'} detail={`${goals}/${K_SHOTS} scored`} delta={delta} accent={accent} accentFg={accentFg} onAgain={() => setPhase('stake')} onClose={onClose} />}
    </LinearGradient>
  );
}

/* ══════════════════════════ RACER ══════════════════════════ */

const LANES = 3, R_TICK = 33;
const R_MULT: [number, number][] = [[1500, 7], [1000, 4], [700, 2.5], [400, 1.5], [200, 1]];
const racePot = (d: number) => { for (const [k, m] of R_MULT) if (d >= k) return m; return 0; };
const R_NEXT: [number, number][] = [[1000, 1500], [700, 1000], [400, 700], [200, 400], [0, 200]];
const raceNext = (d: number) => { for (const [k, n] of R_NEXT) if (d >= k) return n; return 200; };

type Obs = { id: number; lane: number; y: number };

export function RacerGame({ th, item, onClose }: { th: ShellTheme; item: HomeItem; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const accent = th.accent, accentFg = GOLD_FG;
  const balance = useOne01PlatformStore((s) => s.balance);
  const credit = useOne01PlatformStore((s) => s.credit);
  const debit = useOne01PlatformStore((s) => s.debit);
  const notePlay = useOne01PlatformStore((s) => s.notePlay);

  const [phase, setPhase] = useState<'stake' | 'play' | 'done'>('stake');
  const [stake, setStake] = useState(100);
  const [lane, setLane] = useState(1);
  const [obs, setObs] = useState<Obs[]>([]);
  const [dist, setDist] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const [delta, setDelta] = useState(0);

  const laneRef = useRef(1), obsRef = useRef<Obs[]>([]), distRef = useRef(0), idRef = useRef(1), loop = useRef<ReturnType<typeof setInterval> | null>(null), tick = useRef(0);

  const topSafe = insets.top + 108, botSafe = insets.bottom + 128;
  const laneW = width / LANES;
  const laneX = (i: number) => i * laneW + laneW / 2;
  const CAR = Math.min(66, laneW * 0.56), carY = height - botSafe - CAR;

  const stop = () => { if (loop.current) clearInterval(loop.current); loop.current = null; };
  useEffect(() => () => stop(), []);

  const end = useCallback((banked: boolean) => {
    stop();
    const d = distRef.current, pot = stake > 0 ? Math.round(stake * racePot(d)) : 0;
    let dl = 0;
    if (stake > 0) { if (banked && pot > 0) { dl = pot; credit(pot, `${item.title} · banked`); } else dl = -stake; }
    else if (d > 0) credit(Math.round(d / 40), `${item.title} · practice`);
    notePlay(item.id, { score: d, win: banked && pot > 0 });
    setCrashed(!banked); setDelta(dl); haptic[banked ? 'success' : 'warning'](); setPhase('done');
  }, [stake, credit, notePlay, item.id, item.title]);
  const endRef = useRef(end); endRef.current = end;

  const start = () => {
    if (stake > 0 && !debit(stake, `${item.title} · stake`)) { haptic.warning(); return; }
    haptic.press();
    laneRef.current = 1; setLane(1); obsRef.current = []; setObs([]); distRef.current = 0; setDist(0); tick.current = 0; setCrashed(false); setPhase('play');
    stop();
    loop.current = setInterval(() => {
      tick.current += 1;
      const speed = 7 + distRef.current / 220;
      // advance
      let arr = obsRef.current.map((o) => ({ ...o, y: o.y + speed })).filter((o) => o.y < height + 40);
      // spawn spaced
      const gap = Math.max(10, 20 - Math.floor(distRef.current / 300));
      if (tick.current % gap === 0) arr.push({ id: idRef.current++, lane: Math.floor(Math.random() * LANES), y: topSafe - CAR });
      // collision
      const crash = arr.some((o) => o.lane === laneRef.current && o.y + CAR > carY + 12 && o.y < carY + CAR - 12);
      distRef.current += 1; setDist(distRef.current);
      obsRef.current = arr; setObs(arr);
      if (crash) endRef.current(false);
    }, R_TICK);
  };

  const move = (dir: -1 | 1) => { if (phase !== 'play') return; const n = Math.max(0, Math.min(LANES - 1, laneRef.current + dir)); if (n !== laneRef.current) { laneRef.current = n; setLane(n); haptic.select(); } };
  const moveRef = useRef(move); moveRef.current = move;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'a') { e.preventDefault(); moveRef.current(-1); } else if (e.key === 'ArrowRight' || e.key === 'd') { e.preventDefault(); moveRef.current(1); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const pot = stake > 0 ? Math.round(stake * racePot(dist)) : 0;
  const goal = raceNext(dist);

  return (
    <LinearGradient colors={['#101826', '#07080C']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={kitStyles.root}>
      <TopBar onClose={onClose}>
        {phase === 'play' && <><Hud label="DIST" value={dist} />{stake > 0 ? <Hud label="POT" value={`⟡${pot}`} style={{ backgroundColor: pot > 0 ? accent + '22' : undefined }} /> : null}</>}
      </TopBar>

      {phase === 'stake' && <StakeScreen emoji={item.emoji ?? '🏎️'} title={item.title} blurb="Dodge the traffic — tap left / right (or arrow keys) to switch lanes. Your pot climbs with distance: bank it any time, or crash and lose the stake." accent={accent} accentFg={accentFg} balance={balance} stake={stake} onPick={setStake} onStart={start} />}

      {phase === 'play' && (
        <View style={styles.flex}>
          {/* lane dividers */}
          {[1, 2].map((i) => <View key={i} pointerEvents="none" style={[styles.laneLine, { left: i * laneW, top: topSafe, bottom: insets.bottom }]} />)}
          {/* obstacles */}
          {obs.map((o) => (
            <View key={o.id} pointerEvents="none" style={[styles.obs, { width: CAR, height: CAR, left: laneX(o.lane) - CAR / 2, top: o.y }]}><Text style={{ fontSize: CAR * 0.6 }}>🚧</Text></View>
          ))}
          {/* car */}
          <View pointerEvents="none" style={[styles.car, { width: CAR, height: CAR, left: laneX(lane) - CAR / 2, top: carY }]}><Text style={{ fontSize: CAR * 0.7 }}>{item.emoji ?? '🏎️'}</Text></View>
          {/* goal strip + bank */}
          <View style={[styles.raceFoot, { bottom: insets.bottom + 14 }]}>
            <Text style={styles.goalTxt}>{stake > 0 ? (pot > 0 ? `Next ${goal} → ${racePot(goal)}×` : `Reach 200 to start the pot`) : `Distance ${dist}`}</Text>
            {stake > 0 ? (
              <Pressable onPress={() => endRef.current(true)} disabled={pot <= 0} style={[styles.bank, { backgroundColor: pot > 0 ? accent : 'rgba(255,255,255,0.12)' }]}><Text style={[styles.bankTxt, { color: pot > 0 ? accentFg : 'rgba(255,255,255,0.5)' }]}>{pot > 0 ? `Bank ⟡${pot}` : 'No pot yet'}</Text></Pressable>
            ) : (
              <Pressable onPress={onClose} style={[styles.bank, { backgroundColor: 'rgba(255,255,255,0.12)' }]}><Text style={[styles.bankTxt, { color: '#fff' }]}>Done</Text></Pressable>
            )}
          </View>
          {/* tap controls */}
          <Pressable onPress={() => moveRef.current(-1)} style={[styles.tapZone, { left: 0, top: topSafe, bottom: insets.bottom + 70 }]} />
          <Pressable onPress={() => moveRef.current(1)} style={[styles.tapZone, { right: 0, top: topSafe, bottom: insets.bottom + 70 }]} />
        </View>
      )}

      {phase === 'done' && <ResultScreen emoji={crashed ? '💥' : '💰'} title={crashed ? 'Crashed' : 'Banked!'} detail={`Distance ${dist}`} delta={delta} accent={accent} accentFg={accentFg} onAgain={() => setPhase('stake')} onClose={onClose} />}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  area: { flex: 1 },
  hint: { position: 'absolute', alignSelf: 'center', color: 'rgba(255,255,255,0.45)', fontSize: 12.5, fontWeight: '700', width: '100%', textAlign: 'center' },

  /* sniper */
  bullseye: { position: 'absolute', width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  bOuter: { position: 'absolute', width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: 'rgba(255,255,255,0.3)' },
  bMid: { position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: 'rgba(255,255,255,0.45)' },
  bDot: { width: 12, height: 12, borderRadius: 6 },
  reticle: { position: 'absolute', borderWidth: 2.5 },
  pop: { position: 'absolute', fontSize: 26, fontWeight: '900', width: 60, textAlign: 'center' },

  /* striker */
  kWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  kTell: { color: '#fff', fontSize: 21, fontWeight: '900', marginBottom: 16, textAlign: 'center', height: 28 },
  goal: { width: '100%', maxWidth: 420, aspectRatio: 1.5, flexDirection: 'row', flexWrap: 'wrap', borderRadius: 14, borderWidth: 3, borderColor: 'rgba(255,255,255,0.5)', overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.25)' },
  zone: { width: '33.33%', height: '50%', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  keeper: { fontSize: 42 }, ball: { fontSize: 34 },

  /* racer */
  laneLine: { position: 'absolute', width: 2, backgroundColor: 'rgba(255,255,255,0.12)' },
  obs: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  car: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  tapZone: { position: 'absolute', width: '42%' },
  raceFoot: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  goalTxt: { color: 'rgba(255,255,255,0.8)', fontSize: 13.5, fontWeight: '800', flex: 1 },
  bank: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 },
  bankTxt: { fontSize: 15, fontWeight: '900' },
});
