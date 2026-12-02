/**
 * Merge 2048 — Winzi's flagship puzzle game. A real, complete 2048: slide the board,
 * equal tiles merge and double. It plays with swipe (mobile/web) OR the arrow keys (web),
 * with proper sliding + merge animations.
 *
 * The Winzi wager wrapped around it: stake credits, then a live POT grows as your top tile
 * climbs (128→1× · 256→1.5× · 512→2.5× · 1024→5× · 2048 jackpot→10×). Cash out any time to
 * bank the pot — or push for a bigger tile and risk the board locking up (you bust, stake gone).
 * Free mode (⟡0) is pure high-score play. Still virtual — no crypto.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Easing, PanResponder, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { haptic } from '../../utils/haptics';
import { type ShellTheme, type HomeItem } from '../../data/one01/platform';
import { useOne01PlatformStore } from '../../stores/one01PlatformStore';
import { ExitIcon } from './brand';

type Dir = 'up' | 'down' | 'left' | 'right';
type Tile = { id: number; val: number; r: number; c: number };
const V: Record<Dir, { r: number; c: number }> = {
  up: { r: -1, c: 0 },
  down: { r: 1, c: 0 },
  left: { r: 0, c: -1 },
  right: { r: 0, c: 1 },
};

const N = 4; // grid size
const TARGET = 2048;

// tile palette — neutral low tiles climbing into Winzi gold
function tileStyle(val: number): { bg: string; fg: string; glow?: string } {
  switch (val) {
    case 2: return { bg: '#2A2D38', fg: '#C9CEDA' };
    case 4: return { bg: '#33384A', fg: '#DCE1EC' };
    case 8: return { bg: '#4E4636', fg: '#FCE9B8' };
    case 16: return { bg: '#6B5A2E', fg: '#FDEFC2' };
    case 32: return { bg: '#8A6E24', fg: '#FFF4CC' };
    case 64: return { bg: '#A9821A', fg: '#FFF8DA' };
    case 128: return { bg: '#D1A50F', fg: '#1A1403', glow: '#F9D800' };
    case 256: return { bg: '#E6B800', fg: '#1A1403', glow: '#F9D800' };
    case 512: return { bg: '#F4C400', fg: '#1A1403', glow: '#FFD400' };
    case 1024: return { bg: '#FFCE1A', fg: '#1A1403', glow: '#FFE066' };
    default: return { bg: '#FFD700', fg: '#1A1403', glow: '#FFEA80' }; // 2048+
  }
}

// multiplier your stake earns at a given top tile
function potMult(top: number): number {
  if (top >= 2048) return 10;
  if (top >= 1024) return 5;
  if (top >= 512) return 2.5;
  if (top >= 256) return 1.5;
  if (top >= 128) return 1;
  return 0;
}
const NEXT_GOAL: Record<number, number> = { 0: 128, 2: 128, 4: 128, 8: 128, 16: 128, 32: 128, 64: 128, 128: 256, 256: 512, 512: 1024, 1024: 2048 };

/* ───────── pure board logic ───────── */

let TID = 1;
const emptyCells = (tiles: Tile[]): [number, number][] => {
  const used = new Set(tiles.map((t) => t.r * N + t.c));
  const out: [number, number][] = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!used.has(r * N + c)) out.push([r, c]);
  return out;
};
const makeTile = (r: number, c: number, val: number): Tile => ({ id: TID++, val, r, c });

function planMove(tiles: Tile[], dir: Dir) {
  const grid: (Tile & { merged?: boolean } | null)[][] = Array.from({ length: N }, () => Array(N).fill(null));
  tiles.forEach((t) => { grid[t.r][t.c] = { ...t }; });
  const v = V[dir];
  const rows = v.r === 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
  const cols = v.c === 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
  let moved = false;
  let gained = 0;
  const removed: { id: number; toR: number; toC: number }[] = [];

  for (const r of rows) for (const c of cols) {
    const tile = grid[r][c];
    if (!tile) continue;
    // farthest empty + the cell beyond it
    let pr = r, pc = c, cr = r + v.r, cc = c + v.c;
    while (cr >= 0 && cr < N && cc >= 0 && cc < N && !grid[cr][cc]) { pr = cr; pc = cc; cr += v.r; cc += v.c; }
    const next = cr >= 0 && cr < N && cc >= 0 && cc < N ? grid[cr][cc] : null;
    if (next && next.val === tile.val && !next.merged) {
      grid[r][c] = null;
      next.val *= 2;
      next.merged = true;
      gained += next.val;
      removed.push({ id: tile.id, toR: next.r, toC: next.c });
      moved = true;
    } else if (pr !== r || pc !== c) {
      grid[r][c] = null;
      tile.r = pr; tile.c = pc;
      grid[pr][pc] = tile;
      moved = true;
    }
  }
  const survivors: { id: number; val: number; r: number; c: number; merged: boolean }[] = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const t = grid[r][c]; if (t) survivors.push({ id: t.id, val: t.val, r, c, merged: !!t.merged }); }
  return { moved, gained, survivors, removed };
}

const movesLeft = (tiles: Tile[]): boolean => {
  if (tiles.length < N * N) return true;
  const g: number[][] = Array.from({ length: N }, () => Array(N).fill(0));
  tiles.forEach((t) => { g[t.r][t.c] = t.val; });
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (c + 1 < N && g[r][c] === g[r][c + 1]) return true;
    if (r + 1 < N && g[r][c] === g[r + 1][c]) return true;
  }
  return false;
};

/* ───────── component ───────── */

export function Merge2048({ th, item, onClose }: { th: ShellTheme; item: HomeItem; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const accent = th.accent; // Winzi gold
  const accentFg = '#1A1403';

  const balance = useOne01PlatformStore((s) => s.balance);
  const credit = useOne01PlatformStore((s) => s.credit);
  const debit = useOne01PlatformStore((s) => s.debit);
  const notePlay = useOne01PlatformStore((s) => s.notePlay);

  const board = Math.min(width - 36, 400);
  const GAP = 10;
  const CELL = (board - GAP * (N + 1)) / N;
  const cellXY = useCallback((r: number, c: number) => ({ x: GAP + c * (CELL + GAP), y: GAP + r * (CELL + GAP) }), [CELL]);

  const [phase, setPhase] = useState<'stake' | 'play' | 'cashed' | 'bust'>('stake');
  const [stake, setStake] = useState(100);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [won, setWon] = useState(false);
  const [banked, setBanked] = useState(0);

  const posRef = useRef<Map<number, Animated.ValueXY>>(new Map());
  const scaleRef = useRef<Map<number, Animated.Value>>(new Map());
  const animating = useRef(false);

  const top = useMemo(() => tiles.reduce((m, t) => Math.max(m, t.val), 0), [tiles]);
  const pot = stake > 0 ? Math.round(stake * potMult(top)) : 0;
  const goal = NEXT_GOAL[top] ?? TARGET;

  // remember this run once it ends (best = top tile; a win = jackpot or a profitable cash-out)
  const noted = useRef(false);
  useEffect(() => {
    if (phase === 'stake' || phase === 'play') { noted.current = false; return; }
    if (!noted.current) { noted.current = true; notePlay('merge', { score: top, win: won || banked > 0 }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const makePos = (t: Tile, pop: boolean) => {
    posRef.current.set(t.id, new Animated.ValueXY(cellXY(t.r, t.c)));
    const s = new Animated.Value(pop ? 0 : 1);
    scaleRef.current.set(t.id, s);
    if (pop) Animated.spring(s, { toValue: 1, useNativeDriver: false, friction: 5, tension: 160 }).start();
  };

  const reset = useCallback(() => {
    posRef.current.clear(); scaleRef.current.clear();
    const t: Tile[] = [];
    const cells = emptyCells(t);
    for (let i = 0; i < 2; i++) {
      const idx = Math.floor(Math.random() * cells.length);
      const [r, c] = cells.splice(idx, 1)[0];
      const nt = makeTile(r, c, Math.random() < 0.9 ? 2 : 4);
      makePos(nt, true); t.push(nt);
    }
    setTiles(t); setScore(0); setWon(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [CELL]);

  const start = () => {
    if (stake > 0 && !debit(stake, `${item.title} · stake`)) { haptic.warning(); return; }
    haptic.press();
    reset(); setPhase('play');
  };

  const popScale = (id: number) => {
    const s = scaleRef.current.get(id); if (!s) return;
    Animated.sequence([
      Animated.timing(s, { toValue: 1.16, duration: 80, useNativeDriver: false }),
      Animated.timing(s, { toValue: 1, duration: 90, useNativeDriver: false }),
    ]).start();
  };

  const settle = useCallback((finalTiles: Tile[], jackpot: boolean) => {
    if (jackpot) {
      setWon(true);
      const win = stake > 0 ? stake * 10 : 2048;
      credit(win, `${item.title} · 2048 jackpot`);
      setBanked(win); haptic.success();
      setTimeout(() => setPhase('cashed'), 650);
    } else if (!movesLeft(finalTiles)) {
      haptic.warning();
      setBanked(stake > 0 ? -stake : 0);
      setTimeout(() => setPhase('bust'), 350);
    }
  }, [stake, credit, item.title]);

  const doMove = useCallback((dir: Dir) => {
    if (animating.current || phase !== 'play') return;
    const plan = planMove(tiles, dir);
    if (!plan.moved) return;
    animating.current = true;
    haptic.select();
    const anims: Animated.CompositeAnimation[] = [];
    const easing = Easing.out(Easing.cubic);
    plan.survivors.forEach((s) => { const p = posRef.current.get(s.id); if (p) anims.push(Animated.timing(p, { toValue: cellXY(s.r, s.c), duration: 110, easing, useNativeDriver: false })); });
    plan.removed.forEach((rm) => { const p = posRef.current.get(rm.id); if (p) anims.push(Animated.timing(p, { toValue: cellXY(rm.toR, rm.toC), duration: 110, easing, useNativeDriver: false })); });

    Animated.parallel(anims).start(() => {
      plan.removed.forEach((rm) => { posRef.current.delete(rm.id); scaleRef.current.delete(rm.id); });
      const newTiles: Tile[] = plan.survivors.map((s) => ({ id: s.id, val: s.val, r: s.r, c: s.c }));
      // spawn a new tile
      const cells = emptyCells(newTiles);
      let spawned: Tile | null = null;
      if (cells.length) {
        const [r, c] = cells[Math.floor(Math.random() * cells.length)];
        spawned = makeTile(r, c, Math.random() < 0.9 ? 2 : 4);
        makePos(spawned, true);
      }
      const finalTiles = spawned ? [...newTiles, spawned] : newTiles;
      setTiles(finalTiles);
      setScore((sc) => { const n = sc + plan.gained; setBest((b) => Math.max(b, n)); return n; });
      plan.survivors.filter((s) => s.merged).forEach((s) => popScale(s.id));
      animating.current = false;
      const jackpot = finalTiles.some((t) => t.val >= TARGET);
      settle(finalTiles, jackpot);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles, phase, cellXY, settle]);

  // keep a live ref so the keyboard/pan handlers always see the latest mover
  const moveRef = useRef(doMove);
  moveRef.current = doMove;

  // web: arrow keys
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
      const dir = map[e.key];
      if (dir) { e.preventDefault(); moveRef.current(dir); }
    };
    window.addEventListener('keydown', onKey, { passive: false });
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // swipe (mobile + web)
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 || Math.abs(g.dy) > 12,
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) < 18 && Math.abs(g.dy) < 18) return;
        const dir: Dir = Math.abs(g.dx) > Math.abs(g.dy) ? (g.dx > 0 ? 'right' : 'left') : (g.dy > 0 ? 'down' : 'up');
        moveRef.current(dir);
      },
    }),
  ).current;

  const cashOut = () => {
    if (stake <= 0 || pot <= 0) return;
    haptic.success();
    credit(pot, `${item.title} · cashed out`);
    setBanked(pot); setPhase('cashed');
  };

  const topPct = Math.min(100, Math.round((top / goal) * 100));

  return (
    <LinearGradient colors={['#13110A', '#0A0A0A']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.root}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.close}><ExitIcon size={14} color="#fff" /></Pressable>
        <View style={styles.flex} />
        {phase === 'play' && (
          <>
            <View style={styles.hud}><Text style={styles.hudLbl}>SCORE</Text><Text style={styles.hudVal}>{score.toLocaleString()}</Text></View>
            <View style={[styles.hud, { marginLeft: 8 }]}><Text style={styles.hudLbl}>BEST TILE</Text><Text style={styles.hudVal}>{top || '—'}</Text></View>
          </>
        )}
      </View>

      {phase === 'stake' && (
        <View style={styles.center}>
          <Text style={{ fontSize: 60 }}>{item.emoji ?? '🔢'}</Text>
          <Text style={styles.bigTitle}>2048</Text>
          <Text style={styles.sub}>Swipe (or arrow keys) to slide. Equal tiles merge and double. Your pot grows with your top tile — cash out, or chase 2048 for the 10× jackpot.</Text>
          <View style={styles.ladder}>
            {[[128, '1×'], [256, '1.5×'], [512, '2.5×'], [1024, '5×'], [2048, '10×']].map(([t, m]) => (
              <View key={t as number} style={styles.ladderCell}><Text style={styles.ladderTile}>{t}</Text><Text style={[styles.ladderMult, { color: accent }]}>{m}</Text></View>
            ))}
          </View>
          <Text style={styles.stakeLbl}>Your stake</Text>
          <View style={styles.chipRow}>
            {[0, 100, 250, 500].map((s) => {
              const on = s === stake; const dis = s > balance;
              return (
                <Pressable key={s} disabled={dis} onPress={() => { haptic.select(); setStake(s); }} style={[styles.chip, { borderColor: on ? accent : 'rgba(255,255,255,0.18)', backgroundColor: on ? accent : 'rgba(255,255,255,0.06)' }, dis && { opacity: 0.3 }]}>
                  <Text style={[styles.chipTxt, { color: on ? accentFg : '#fff' }]}>{s === 0 ? 'Free' : `⟡${s}`}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.balLine}>Balance ⟡{balance.toLocaleString()}</Text>
          <Pressable onPress={start} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>{stake > 0 ? `Play · ⟡${stake}` : 'Play free'}</Text></Pressable>
        </View>
      )}

      {phase === 'play' && (
        <View style={styles.playWrap}>
          {/* pot / goal banner */}
          <View style={styles.potRow}>
            {stake > 0 ? (
              <>
                <View style={styles.potBox}>
                  <Text style={styles.potLbl}>POT</Text>
                  <Text style={[styles.potVal, { color: pot > 0 ? accent : 'rgba(255,255,255,0.5)' }]}>⟡{pot}</Text>
                </View>
                <View style={styles.goalBox}>
                  <Text style={styles.goalLbl}>{top >= 128 ? `Next: ${goal} → ${potMult(goal)}×` : `Reach 128 to start the pot`}</Text>
                  <View style={styles.goalTrack}><View style={[styles.goalFill, { width: `${topPct}%`, backgroundColor: accent }]} /></View>
                </View>
              </>
            ) : (
              <View style={styles.potBox}><Text style={styles.potLbl}>FREE PLAY · BEST {best.toLocaleString()}</Text></View>
            )}
          </View>

          {/* board */}
          <View style={styles.boardWrap} {...pan.panHandlers}>
            <View style={[styles.board, { width: board, height: board }]}>
              {/* empty cells */}
              {Array.from({ length: N * N }).map((_, i) => {
                const r = Math.floor(i / N), c = i % N; const { x, y } = cellXY(r, c);
                return <View key={`bg${i}`} style={[styles.bgCell, { width: CELL, height: CELL, left: x, top: y }]} />;
              })}
              {/* tiles */}
              {tiles.map((t) => {
                const p = posRef.current.get(t.id); const s = scaleRef.current.get(t.id);
                if (!p) return null;
                const st = tileStyle(t.val);
                const digits = String(t.val).length;
                const fs = digits >= 4 ? CELL * 0.3 : digits === 3 ? CELL * 0.36 : CELL * 0.44;
                return (
                  <Animated.View key={t.id} style={[styles.tile, { width: CELL, height: CELL, backgroundColor: st.bg, transform: [{ translateX: p.x }, { translateY: p.y }, { scale: s ?? 1 }] }, st.glow ? { shadowColor: st.glow, shadowOpacity: 0.85, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8 } : null]}>
                    <Text style={{ color: st.fg, fontSize: fs, fontWeight: '900' }} allowFontScaling={false}>{t.val}</Text>
                  </Animated.View>
                );
              })}
            </View>
          </View>

          {/* controls */}
          <View style={styles.ctrlRow}>
            {stake > 0 ? (
              <Pressable onPress={cashOut} disabled={pot <= 0} style={[styles.cashBtn, { backgroundColor: pot > 0 ? accent : 'rgba(255,255,255,0.12)' }]}>
                <Text style={[styles.cashTxt, { color: pot > 0 ? accentFg : 'rgba(255,255,255,0.5)' }]}>{pot > 0 ? `Cash out ⟡${pot}` : 'Reach 128 to cash out'}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={onClose} style={[styles.cashBtn, { backgroundColor: 'rgba(255,255,255,0.1)' }]}><Text style={[styles.cashTxt, { color: '#fff' }]}>Done</Text></Pressable>
            )}
          </View>
          <Text style={styles.howto}>{Platform.OS === 'web' ? 'Swipe or use the arrow keys' : 'Swipe to move'}</Text>
        </View>
      )}

      {(phase === 'cashed' || phase === 'bust') && (
        <View style={styles.center}>
          <Text style={{ fontSize: 58 }}>{won ? '🏆' : phase === 'cashed' ? '💰' : '🧱'}</Text>
          <Text style={styles.bigTitle}>{won ? '2048 — Jackpot!' : phase === 'cashed' ? 'Cashed out' : 'Board locked'}</Text>
          <Text style={styles.scoreLine}>Top tile {top} · Score {score.toLocaleString()}</Text>
          <Text style={[styles.deltaTxt, { color: banked > 0 ? '#4ade80' : banked < 0 ? '#f87171' : 'rgba(255,255,255,0.75)' }]}>
            {banked > 0 ? `+⟡${banked} to your wallet` : banked < 0 ? `−⟡${-banked} lost` : 'Nice run'}
          </Text>
          <View style={styles.doneRow}>
            <Pressable onPress={() => setPhase('stake')} style={[styles.cta, { backgroundColor: accent }]}><Text style={[styles.ctaTxt, { color: accentFg }]}>Play again</Text></Pressable>
            <Pressable onPress={onClose} style={styles.ctaGhost}><Text style={styles.ctaGhostTxt}>Done</Text></Pressable>
          </View>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 },
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  hud: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', minWidth: 76 },
  hudLbl: { color: 'rgba(255,255,255,0.5)', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  hudVal: { color: '#fff', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34, gap: 7 },
  bigTitle: { color: '#fff', fontSize: 30, fontWeight: '900', marginTop: 8, textAlign: 'center', letterSpacing: -0.5 },
  sub: { color: 'rgba(255,255,255,0.68)', fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginTop: 4 },
  ladder: { flexDirection: 'row', gap: 7, marginTop: 20 },
  ladderCell: { alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 11, paddingVertical: 9, paddingHorizontal: 9, minWidth: 54 },
  ladderTile: { color: '#fff', fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'] },
  ladderMult: { fontSize: 12.5, fontWeight: '800' },
  stakeLbl: { color: 'rgba(255,255,255,0.55)', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 24 },
  chipRow: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9, minWidth: 62, alignItems: 'center' },
  chipTxt: { fontSize: 14, fontWeight: '800' },
  balLine: { color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: '600', marginTop: 12 },
  cta: { borderRadius: 999, paddingHorizontal: 34, paddingVertical: 14, marginTop: 18 },
  ctaTxt: { fontSize: 16, fontWeight: '900' },
  ctaGhost: { borderRadius: 999, paddingHorizontal: 26, paddingVertical: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)', marginTop: 18 },
  ctaGhostTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  scoreLine: { color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  deltaTxt: { fontSize: 18, fontWeight: '900', marginTop: 8 },
  doneRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },

  playWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  potRow: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: 400, paddingHorizontal: 2 },
  potBox: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' },
  potLbl: { color: 'rgba(255,255,255,0.5)', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  potVal: { fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 1 },
  goalBox: { flex: 1, gap: 7 },
  goalLbl: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, fontWeight: '700' },
  goalTrack: { height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  goalFill: { height: '100%', borderRadius: 4 },

  boardWrap: { alignItems: 'center', justifyContent: 'center' },
  board: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16, position: 'relative' },
  bgCell: { position: 'absolute', borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.045)' },
  tile: { position: 'absolute', left: 0, top: 0, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  ctrlRow: { width: '100%', maxWidth: 400, paddingHorizontal: 2 },
  cashBtn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  cashTxt: { fontSize: 16, fontWeight: '900' },
  howto: { color: 'rgba(255,255,255,0.4)', fontSize: 12, fontWeight: '600' },
});
