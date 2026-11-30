/**
 * CommandOverlay — hold the floating logo to talk, or flick it up to type: an AI
 * command bar over a blurred app. What you say is transcribed live on screen; a tiny
 * intent parser turns it into an action the host performs INSIDE the current product
 * (e.g. "deposit $20 in Winzi" opens the Winzi deposit pad pre-filled; "invite a
 * friend to Pong for $10" opens a private-game invite). Voice uses the Web Speech API
 * where available (web); everywhere else it falls back to the keyboard.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Platform, Animated, Easing } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { ExitIcon } from './brand';
import type { ShellTheme } from '../../data/one01/platform';

export type Command =
  | { kind: 'deposit'; app: string; amount: number }
  | { kind: 'gameInvite'; app: string; game: string; amount: number }
  | { kind: 'open'; app: string }
  | { kind: 'unknown'; text: string };

const APP_WORDS: { id: string; re: RegExp; name: string }[] = [
  { id: 'winzi', re: /winzi|וינזי|ווינזי/i, name: 'Winzi' },
  { id: 'mixstar', re: /mixstar|מיקס ?סטאר/i, name: 'MixStar' },
  { id: 'one01', re: /one ?01|וואן ?01/i, name: 'ONE01' },
  { id: 'one', re: /\bone\b|וואן/i, name: 'ONE' },
];
const appName = (id: string) => APP_WORDS.find((a) => a.id === id)?.name ?? 'ONE01';

/** Turn free text (spoken or typed) into an action the host can perform. */
export function parseCommand(text: string): Command {
  const s = ' ' + text.toLowerCase() + ' ';
  const num = s.match(/(\d[\d,]*)/);
  const amount = num ? parseInt(num[1].replace(/,/g, ''), 10) : 0;
  const app = APP_WORDS.find((a) => a.re.test(s))?.id ?? '';
  if (/\b(pong|game|match|invite|tournament)\b|פונג|משחק|תזמין|הזמן|טורניר/.test(s))
    return { kind: 'gameInvite', app: app || 'winzi', game: /pong|פונג/.test(s) ? 'Pong' : 'a match', amount };
  if (/\b(deposit|top ?up|add|fund|load)\b|תפקיד|הפקד|הפקדה|תטען|להפקיד/.test(s))
    return { kind: 'deposit', app: app || 'one01', amount };
  if (app && /\b(open|go|switch|show)\b|פתח|עבור|תעבור|תפתח/.test(s)) return { kind: 'open', app };
  return { kind: 'unknown', text };
}

/** A one-line human preview of a parsed command, or null if nothing actionable yet. */
export function previewCommand(c: Command): string | null {
  if (c.kind === 'deposit') return `Deposit${c.amount ? ` $${c.amount}` : ''} · ${appName(c.app)}`;
  if (c.kind === 'gameInvite') return `Invite to ${c.game}${c.amount ? ` · $${c.amount}` : ''} · ${appName(c.app)}`;
  if (c.kind === 'open') return `Open ${appName(c.app)}`;
  return null;
}

const SUGGESTIONS = [
  'Deposit $20 to Winzi',
  'Invite a friend to Pong for $10',
  'Open MixStar',
  'Top up $50 on ONE',
  'Start a tournament on Winzi',
];

type SR = { start: () => void; stop: () => void; abort: () => void; onresult: ((e: unknown) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; continuous: boolean; interimResults: boolean; lang: string };
function makeRecognizer(): SR | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const Ctor = (window as unknown as { webkitSpeechRecognition?: new () => SR; SpeechRecognition?: new () => SR }).webkitSpeechRecognition
    ?? (window as unknown as { SpeechRecognition?: new () => SR }).SpeechRecognition;
  if (!Ctor) return null;
  try { return new Ctor(); } catch { return null; }
}

export function CommandOverlay({ th, mode, onClose, onRun }: { th: ShellTheme; mode: 'voice' | 'text'; onClose: () => void; onRun: (c: Command) => void }) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(mode === 'text');
  const [listening, setListening] = useState(false);
  const recRef = useRef<SR | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const accentFg = th.accent === '#F9D800' ? '#0A0A0A' : '#fff';

  const cmd = useMemo(() => parseCommand(text), [text]);
  const preview = previewCommand(cmd);

  // rotating placeholder of example asks (text mode)
  const [sugIdx, setSugIdx] = useState(0);
  useEffect(() => {
    if (!typing) return;
    const id = setInterval(() => setSugIdx((i) => (i + 1) % SUGGESTIONS.length), 2600);
    return () => clearInterval(id);
  }, [typing]);

  // mic pulse while listening
  useEffect(() => {
    if (!listening) { pulse.stopAnimation(); pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  // voice mode: try the Web Speech API; if unavailable, fall back to the keyboard
  useEffect(() => {
    if (mode !== 'voice') return;
    const rec = makeRecognizer();
    if (!rec) { setTyping(true); return; }
    recRef.current = rec;
    rec.continuous = true; rec.interimResults = true; rec.lang = 'en-US';
    rec.onresult = (e: unknown) => {
      const ev = e as { results: ArrayLike<ArrayLike<{ transcript: string }>> };
      let s = '';
      for (let i = 0; i < ev.results.length; i++) s += ev.results[i][0].transcript;
      setText(s);
    };
    rec.onerror = () => { setListening(false); setTyping(true); };
    rec.onend = () => setListening(false);
    try { rec.start(); setListening(true); haptic.select(); } catch { setTyping(true); }
    return () => { try { rec.abort(); } catch { /* already stopped */ } };
  }, [mode]);

  const stopListening = () => { try { recRef.current?.stop(); } catch { /* noop */ } setListening(false); };
  const run = () => {
    if (cmd.kind === 'unknown') { haptic.warning(); return; }
    stopListening();
    haptic.success();
    onRun(cmd);
  };
  const close = () => { stopListening(); onClose(); };

  return (
    <View style={StyleSheet.absoluteFill}>
      <BlurView intensity={38} tint="dark" style={StyleSheet.absoluteFill} />
      <Pressable style={[StyleSheet.absoluteFill, styles.scrim]} onPress={close} />
      <View style={[styles.sheet, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 18 }]} pointerEvents="box-none">
        <Pressable onPress={close} style={styles.close} hitSlop={12}><ExitIcon size={14} color="#fff" /></Pressable>

        {/* what you said / are asking, written large on screen */}
        <View style={styles.transcriptWrap} pointerEvents="none">
          {text ? (
            <Text style={styles.transcript}>{text}</Text>
          ) : (
            <Text style={styles.prompt}>{listening ? 'Listening…' : 'Ask ONE anything'}</Text>
          )}
          {preview && (
            <View style={[styles.previewChip, { backgroundColor: `${th.accent}26`, borderColor: `${th.accent}99` }]}>
              <Text style={[styles.previewTxt, { color: '#fff' }]}>→ {preview}</Text>
            </View>
          )}
        </View>

        {/* controls: mic (voice) or keyboard (text) + a Run button when actionable */}
        <View style={styles.dock}>
          {typing ? (
            <View style={[styles.inputRow, { borderColor: 'rgba(255,255,255,0.14)' }]}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={SUGGESTIONS[sugIdx]}
                placeholderTextColor="rgba(255,255,255,0.4)"
                style={styles.input}
                autoFocus
                onSubmitEditing={run}
                returnKeyType="go"
              />
            </View>
          ) : (
            <Pressable onPress={listening ? stopListening : () => { const r = makeRecognizer(); if (!r) { setTyping(true); return; } recRef.current = r; r.continuous = true; r.interimResults = true; r.lang = 'en-US'; r.onresult = (e: unknown) => { const ev = e as { results: ArrayLike<ArrayLike<{ transcript: string }>> }; let s = ''; for (let i = 0; i < ev.results.length; i++) s += ev.results[i][0].transcript; setText(s); }; r.onend = () => setListening(false); r.onerror = () => { setListening(false); setTyping(true); }; try { r.start(); setListening(true); } catch { setTyping(true); } }} style={styles.micWrap}>
              <Animated.View style={[styles.micPulse, { backgroundColor: th.accent, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.14, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }]} />
              <View style={[styles.mic, { backgroundColor: listening ? th.accent : 'rgba(255,255,255,0.12)' }]}>
                <Text style={[styles.micIcon, { color: listening ? accentFg : '#fff' }]}>🎙️</Text>
              </View>
            </Pressable>
          )}
          <View style={styles.actRow}>
            <Pressable onPress={() => setTyping((v) => !v)} style={styles.modeBtn}><Text style={styles.modeTxt}>{typing ? '🎙️ Speak' : '⌨️ Type'}</Text></Pressable>
            <Pressable onPress={run} disabled={cmd.kind === 'unknown'} style={[styles.runBtn, { backgroundColor: cmd.kind === 'unknown' ? 'rgba(255,255,255,0.1)' : th.accent }]}>
              <Text style={[styles.runTxt, { color: cmd.kind === 'unknown' ? 'rgba(255,255,255,0.45)' : accentFg }]}>Run</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>Try “Deposit $20 to Winzi” · “Invite a friend to Pong for $10”</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.42)' },
  sheet: { flex: 1, paddingHorizontal: 22, justifyContent: 'space-between' },
  close: { alignSelf: 'flex-end', width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  closeTxt: { color: '#fff', fontSize: 15, fontWeight: '700' },
  transcriptWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 },
  transcript: { color: '#fff', fontSize: 30, fontWeight: '800', textAlign: 'center', lineHeight: 38 },
  prompt: { color: 'rgba(255,255,255,0.55)', fontSize: 22, fontWeight: '700', textAlign: 'center' },
  previewChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  previewTxt: { fontSize: 15, fontWeight: '800' },
  dock: { gap: 14, alignItems: 'center' },
  inputRow: { width: '100%', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 16, height: 54, justifyContent: 'center' },
  input: { color: '#fff', fontSize: 17, fontWeight: '600' },
  micWrap: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  micPulse: { position: 'absolute', width: 72, height: 72, borderRadius: 36 },
  mic: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  micIcon: { fontSize: 30 },
  actRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  modeBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)' },
  modeTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  runBtn: { paddingHorizontal: 30, paddingVertical: 11, borderRadius: 999 },
  runTxt: { fontSize: 15, fontWeight: '800' },
  hint: { color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
