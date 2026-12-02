/**
 * NowScreen — "ONE — דבר אחד" (homeMode 'now').
 *
 *   pour    everything on your mind, in any order
 *   taking  the words leave the page and go into ONE while the AI sorts them
 *   brief   what ONE is holding now
 *   one     a single thing, with a first step small enough to start
 *   focus   the sun crosses the sky while you do it
 *   night   the day is closed; ONE keeps the rest until morning
 *
 * Tapping ONE at any calm moment starts a one-minute breath.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, AppState, Easing, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable,
  ScrollView, TextInput, View, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { useFonts } from 'expo-font';
import { Rubik_300Light } from '@expo-google-fonts/rubik/300Light';
import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { Rubik_600SemiBold } from '@expo-google-fonts/rubik/600SemiBold';
import { haptic } from '../../utils/haptics';
import { applyWebHead } from '../../utils/webHead';
import { createSpeechRecognizer, isSpeechSupported, type SpeechRecognizer } from '../../utils/speech';
import { useThemeStore } from '../../stores/themeStore';
import { useNowStore } from '../../stores/nowStore';
import { fragments, isOpen, livedDay, nextReturn, pickOne, type SortResult, type Thing } from './core';
import { shrinkStep, sortPour } from './sort';
import { Held } from './Held';
import { Btn, C, CloseIcon, FontsReady, isWeb, Lights, MicIcon, ND, Rise, rtlProps, rtlStyle, Sky, Sun, T, useFace } from './ui';

const SUN = 132;
export const countHe = (n: number) => (n === 1 ? 'דבר אחד' : `${n} דברים`);

type Ui = 'home' | 'pour' | 'taking' | 'brief' | 'care' | 'breath';
type Scene = Exclude<Ui, 'home'> | 'one' | 'focus' | 'night';
type Sorted = SortResult & { failed: boolean };

export function NowScreen() {
  const [loaded, fontError] = useFonts({ Rubik_300Light, Rubik_400Regular, Rubik_500Medium, Rubik_600SemiBold });
  const hydrated = useNowStore((s) => s.hydrated);
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), 1500); return () => clearTimeout(t); }, []);
  if (!hydrated || !(loaded || fontError || waited)) return <View style={{ flex: 1, backgroundColor: C.clearTop }} />;
  return <FontsReady.Provider value={loaded}><Stage /></FontsReady.Provider>;
}

function useClock(everyMs: number): Date {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    const i = setInterval(() => set(new Date()), everyMs);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') set(new Date()); });
    return () => { clearInterval(i); sub.remove(); };
  }, [everyMs]);
  return now;
}

function Stage() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const s = useNowStore();
  const now = useClock(s.focus ? 1000 : 20000);

  const [ui, setUi] = useState<Ui>(() => (s.things.length === 0 && s.pours.length === 0 ? 'pour' : 'home'));
  const [held, setHeld] = useState(false);
  const [text, setText] = useState('');
  const [sorted, setSorted] = useState<Sorted | null>(null);
  const [undo, setUndo] = useState<{ label: string; prev: Thing[] } | null>(null);

  const closed = s.closedDay === livedDay(now);
  const focused = s.focus ? s.things.find((t) => t.id === s.focus?.id && isOpen(t)) : undefined;
  const scene: Scene = ui !== 'home' ? ui : closed ? 'night' : focused ? 'focus' : 'one';
  const one = useMemo(() => pickOne(s.things, now), [s.things, now]);
  const open = s.things.filter(isOpen);

  // ── sky ──
  const dark = closed || scene === 'pour' || scene === 'taking' || scene === 'care';
  const poured = Math.min(1, text.length / 240);
  const heavy = closed ? 0 : scene === 'pour' ? 1 - 0.2 * poured : scene === 'taking' || scene === 'care' ? 0.85 : 0;
  const skyTop = closed ? C.nightTop : heavy > 0 ? C.heavyTop : C.clearTop;
  const appBg = useThemeStore((x) => x.colors.background);
  useEffect(() => { applyWebHead(skyTop); }, [skyTop]);
  useEffect(() => () => applyWebHead(appBg), [appBg]);

  // ── layout ──
  const colW = Math.min(width, 460);
  const seaH = 124 + insets.bottom;
  const seaTop = height - seaH;
  const topY = insets.top + Math.min(172, Math.max(128, height * 0.2));

  // ── where ONE is ──
  const progress = s.focus ? Math.min(1, (now.getTime() - s.focus.start) / (s.focus.minutes * 60000)) : 0;
  const arcBase = insets.top + height * 0.34;
  const spot = ((): { x: number; y: number; k: number } => {
    switch (scene) {
      case 'pour': case 'care': return { x: 0, y: insets.top + 58, k: 0.46 };
      case 'taking': return { x: 0, y: height * 0.3, k: 1.05 };
      case 'breath': return { x: 0, y: height * 0.4, k: 1 };
      case 'night': return { x: 0, y: insets.top + height * 0.24, k: 0.9 };
      // right to left, the way the day is read in Hebrew
      case 'focus': return { x: Math.cos(Math.PI * progress) * colW * 0.34, y: arcBase - Math.sin(Math.PI * progress) * height * 0.2, k: 0.56 };
      default: return { x: 0, y: topY, k: 0.8 };
    }
  })();
  const x = useRef(new Animated.Value(spot.x)).current;
  const y = useRef(new Animated.Value(spot.y)).current;
  const k = useRef(new Animated.Value(spot.k)).current;
  const breath = useRef(new Animated.Value(1)).current;
  const lastScene = useRef(scene);
  useEffect(() => {
    const gliding = scene === 'focus' && lastScene.current === 'focus';
    lastScene.current = scene;
    const go = (v: Animated.Value, toValue: number) =>
      Animated.timing(v, { toValue, duration: gliding ? 1000 : 950, easing: gliding ? Easing.linear : Easing.inOut(Easing.cubic), useNativeDriver: ND });
    Animated.parallel([go(x, spot.x), go(y, spot.y), go(k, spot.k)]).start();
  }, [scene, spot.x, spot.y, spot.k, x, y, k]);

  // ── actions ──
  const act = useCallback((label: string, fn: () => void) => {
    const prev = useNowStore.getState().things;
    fn();
    setUndo({ label, prev });
  }, []);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  const handOver = () => {
    const v = text.trim();
    if (!v) return;
    Keyboard.dismiss();
    haptic.press();
    s.keepPour(v); // kept word for word before anything else can go wrong
    setSorted(null);
    setUi('taking');
    void sortPour(v, s.onDevice).then((r) => {
      useNowStore.getState().take(r.things);
      setSorted(r);
    });
  };
  const arrived = useCallback((r: Sorted) => {
    haptic.success();
    setText('');
    setUi(r.care ? 'care' : 'brief');
  }, []);

  const canBreathe = scene === 'one' || scene === 'night';
  const contentTop = topY + SUN * 0.4 + 26;

  return (
    <View {...rtlProps} style={[{ flex: 1, backgroundColor: skyTop }, isWeb ? null : { direction: 'rtl' }]}>
      <StatusBar style={dark ? 'light' : 'dark'} animated />
      <Sky width={width} height={height} seaTop={scene === 'pour' || scene === 'care' ? height : seaTop} heavy={heavy} night={closed ? 1 : 0} />

      {/* ONE */}
      <Animated.View style={{ position: 'absolute', left: width / 2 - SUN / 2, top: -SUN / 2, width: SUN, height: SUN, transform: [{ translateX: x }, { translateY: y }, { scale: k }, { scale: breath }] }}>
        <Pressable disabled={!canBreathe} onPress={() => { haptic.tap(); setUi('breath'); }} accessibilityRole="button" accessibilityLabel="דקה של נשימה">
          <Sun size={SUN} moon={closed} glow={closed ? 0.3 : scene === 'pour' ? 0.25 + 0.6 * poured : 0.95} gazeY={scene === 'pour' || scene === 'one' ? 0.9 : 0} />
        </Pressable>
      </Animated.View>

      <View style={{ flex: 1, width: colW, alignSelf: 'center' }}>
        {scene === 'pour' && (
          <Pour text={text} setText={setText} onHand={handOver} onClose={open.length > 0 || s.pours.length > 0 ? () => setUi('home') : undefined} top={insets.top + 100} bottom={insets.bottom} />
        )}
        {scene === 'taking' && (
          <Taking text={text} width={colW} height={height} target={height * 0.3} sorted={sorted} onArrived={arrived} />
        )}
        {scene === 'care' && <Care top={insets.top + 110} onGo={() => setUi(sorted && sorted.things.length > 0 ? 'brief' : 'home')} />}
        {scene === 'brief' && sorted && <Brief sorted={sorted} total={open.length} top={contentTop} night={closed} onGo={() => setUi('home')} />}
        {scene === 'one' && (
          <View style={{ flex: 1 }}>
            <View style={{ position: 'absolute', zIndex: 2, top: insets.top + 8, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
              <Btn kind="text" label="לפרוק עוד" onPress={() => setUi('pour')} />
              <Btn kind="text" label="לסגור את היום" onPress={() => { haptic.press(); s.closeDay(); }} />
            </View>
            <ScrollView contentContainerStyle={{ paddingTop: contentTop, paddingHorizontal: 24, paddingBottom: seaH + 70 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {one ? <One key={one.id} t={one} act={act} /> : <Nothing now={now} onHeld={() => setHeld(true)} />}
            </ScrollView>
          </View>
        )}
        {scene === 'focus' && focused && s.focus && (
          <FocusView t={focused} left={Math.max(0, Math.ceil(s.focus.minutes - (now.getTime() - s.focus.start) / 60000))} top={arcBase + 44} act={act} />
        )}
        {scene === 'breath' && <Breath v={breath} top={height * 0.4 + SUN * 1.05} dark={closed} onEnd={() => setUi('home')} />}
        {scene === 'night' && (
          <Night top={insets.top + height * 0.24 + 92} things={s.things} now={now} onPour={() => setUi('pour')} onOpen={() => { haptic.tap(); s.openDay(); }} />
        )}
      </View>

      {/* the water, with everything ONE holds */}
      {(scene === 'one' || scene === 'night' || scene === 'brief') && (
        <Pressable onPress={() => { haptic.tap(); setHeld(true); }} accessibilityRole="button" accessibilityLabel={`מה אצל ONE: ${countHe(open.length)}`}
          style={{ position: 'absolute', left: 0, right: 0, top: seaTop, height: seaH, alignItems: 'center' }}>
          <Lights count={open.length} width={width} height={62} />
          <View style={{ position: 'absolute', bottom: insets.bottom + 14 }}>
            <T w="500" style={{ color: C.white, fontSize: 16 }}>{open.length === 0 ? 'אין כלום אצלי' : `${countHe(open.length)} אצלי`}</T>
          </View>
        </Pressable>
      )}

      {undo && !held && (
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', bottom: seaH + 12, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.ink, borderRadius: 24, paddingLeft: 6, paddingRight: 18 }}>
            <T style={{ color: C.white, fontSize: 15 }}>{undo.label}</T>
            <Btn kind="text" onDark label="ביטול" onPress={() => { s.restore(undo.prev); setUndo(null); }} />
          </View>
        </View>
      )}

      {held && <Held now={now} act={act} onClose={() => setHeld(false)} onWiped={() => { setHeld(false); setUi('pour'); }} />}
    </View>
  );
}

type Act = (label: string, fn: () => void) => void;

/* ───────────── pour ───────────── */

function Pour({ text, setText, onHand, onClose, top, bottom }: {
  text: string; setText: React.Dispatch<React.SetStateAction<string>>; onHand: () => void; onClose?: () => void; top: number; bottom: number;
}) {
  const face = useFace('400');
  const onDevice = useNowStore((s) => s.onDevice);
  const setOnDevice = useNowStore((s) => s.setOnDevice);
  const [listening, setListening] = useState(false);
  const rec = useRef<SpeechRecognizer | null>(null);
  useEffect(() => () => rec.current?.stop(), []);

  const mic = () => {
    haptic.select();
    if (listening) { rec.current?.stop(); return; }
    rec.current = createSpeechRecognizer({
      lang: 'he-IL',
      onResult: (chunk, final) => { if (final) setText((v) => (v && !/\s$/.test(v) ? `${v}\n` : v) + chunk.trim()); },
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });
    if (!rec.current) return;
    rec.current.start();
    setListening(true);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, paddingTop: top, paddingHorizontal: 24, paddingBottom: bottom + 14 }}>
      {onClose && (
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="סגירה" hitSlop={10} style={{ position: 'absolute', top: top - 82, right: 16, padding: 11 }}>
          <CloseIcon color={C.white} />
        </Pressable>
      )}
      <Rise>
        <T w="300" accessibilityRole="header" style={{ color: C.white, fontSize: 32, lineHeight: 40, textAlign: 'center' }}>מה יושב על הראש?</T>
      </Rise>
      <TextInput
        {...rtlProps} value={text} onChangeText={setText} multiline autoFocus={isWeb} textAlignVertical="top"
        accessibilityLabel="מה יושב על הראש"
        placeholder={'הכול, בלי סדר.\nמשימות, דאגות, מי מחכה לתשובה.'} placeholderTextColor="rgba(255,255,255,0.66)" selectionColor="#FFD98A"
        style={[{ flex: 1, color: C.white, fontSize: 20, lineHeight: 32, marginTop: 20, paddingVertical: 4 }, face, rtlStyle, isWeb ? ({ outlineStyle: 'none', resize: 'none' } as object) : null]}
      />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <Btn onDark label="להעביר ל-ONE" onPress={onHand} disabled={!text.trim()} style={{ flex: 1 }} />
        {isSpeechSupported() && (
          <Pressable onPress={mic} accessibilityRole="button" accessibilityState={{ selected: listening }} accessibilityLabel={listening ? 'להפסיק להקשיב' : 'לדבר במקום לכתוב'}
            style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? '#FFD98A' : 'rgba(255,255,255,0.18)' }}>
            <MicIcon color={listening ? C.ink : C.white} />
          </Pressable>
        )}
      </View>
      <Pressable onPress={() => { haptic.select(); setOnDevice(!onDevice); }} accessibilityRole="switch" accessibilityState={{ checked: onDevice }} style={{ paddingVertical: 12 }}>
        <T style={{ color: C.whiteSoft, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>
          {onDevice ? 'הטקסט נשאר במכשיר. הסידור פשוט יותר.' : 'כדי לסדר, הטקסט נשלח ל-AI של OpenAI.'}
          {'\n'}
          <T w="500" style={{ color: C.white, fontSize: 14, lineHeight: 20, textDecorationLine: 'underline' }}>{onDevice ? 'לסדר עם AI' : 'לסדר רק במכשיר'}</T>
        </T>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

/* ───────────── taking ───────────── */

function Flyer({ label, x, y, dy, delay }: { label: string; x: number; y: number; dy: number; delay: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, delay, duration: 1150, easing: Easing.in(Easing.cubic), useNativeDriver: ND }).start();
  }, [v, delay]);
  return (
    <Animated.View style={{
      position: 'absolute', left: 0, right: 0, top: y, alignItems: 'center', paddingHorizontal: 40,
      opacity: v.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.9, 0] }),
      transform: [
        { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [x, 0] }) },
        { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
        { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.12] }) },
      ],
    }}>
      <T numberOfLines={1} style={{ color: C.white, fontSize: 18 }}>{label}</T>
    </Animated.View>
  );
}

function Taking({ text, width, height, target, sorted, onArrived }: {
  text: string; width: number; height: number; target: number; sorted: Sorted | null; onArrived: (r: Sorted) => void;
}) {
  const parts = useMemo(() => fragments(text).slice(0, 12), [text]);
  const [landed, setLanded] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setLanded(true), 1500 + parts.length * 140);
    const b = setTimeout(() => setSlow(true), 5200 + parts.length * 140);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [parts.length]);
  useEffect(() => { if (landed && sorted) onArrived(sorted); }, [landed, sorted, onArrived]);

  const from = height * 0.5;
  const gap = Math.min(40, (height * 0.42) / Math.max(1, parts.length));
  return (
    <View style={{ flex: 1 }}>
      {parts.map((p, i) => {
        const y = from + i * gap;
        return <Flyer key={i} label={p} x={(((i * 0.618034) % 1) - 0.5) * width * 0.2} y={y} dy={target - y - 12} delay={350 + i * 140} />;
      })}
      {landed && (
        <Rise style={{ position: 'absolute', left: 24, right: 24, top: target + SUN * 0.9 }}>
          <T w="300" accessibilityLiveRegion="polite" style={{ color: C.white, fontSize: 26, lineHeight: 34, textAlign: 'center' }}>זה אצלי. רגע מסדר.</T>
          {slow && <T style={{ color: C.whiteSoft, textAlign: 'center', marginTop: 10 }}>בינתיים, נשימה אחת ארוכה.</T>}
        </Rise>
      )}
    </View>
  );
}

/* ───────────── care ───────────── */

function Care({ top, onGo }: { top: number; onGo: () => void }) {
  const call = (n: string) => { void Linking.openURL(`tel:${n}`).catch(() => undefined); };
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top, paddingHorizontal: 28, paddingBottom: 40 }}>
      <Rise>
        <T w="300" accessibilityRole="header" style={{ color: C.white, fontSize: 30, lineHeight: 38, textAlign: 'center' }}>לפני הכול, זה.</T>
        <T style={{ color: C.white, fontSize: 18, lineHeight: 28, textAlign: 'center', marginTop: 18 }}>
          חלק ממה שכתבת נשמע כבד מאוד, ואפליקציה היא לא מי שצריך להחזיק את זה איתך. יש אנשים שמחכים לשיחה כזאת עכשיו, בכל שעה ובלי להזדהות.
        </T>
        <View style={{ gap: 10, marginTop: 26 }}>
          <Btn onDark label="ער״ן, עזרה ראשונה נפשית: 1201" onPress={() => call('1201')} />
          <Btn onDark kind="soft" label="סכנה מיידית, מד״א: 101" onPress={() => call('101')} />
          <Btn onDark kind="text" label="להמשיך" onPress={onGo} />
        </View>
      </Rise>
    </ScrollView>
  );
}

/* ───────────── brief ───────────── */

function Brief({ sorted, total, top, night, onGo }: { sorted: Sorted; total: number; top: number; night: boolean; onGo: () => void }) {
  const n = (lane: Thing['lane']) => sorted.things.filter((t) => t.lane === lane).length;
  const fg = night ? C.white : C.ink;
  const rows: [number, string][] = [
    [n('now'), 'לזמן הקרוב, אחד בכל פעם'],
    [n('later'), 'ליום אחר, עם תאריך חזרה'],
    [n('waiting'), 'בהמתנה למישהו, עם יום לבדיקה'],
    [n('release'), 'בלי מה לעשות, אפשר לשחרר'],
  ];
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top, paddingHorizontal: 28, paddingBottom: 200 }} showsVerticalScrollIndicator={false}>
      <Rise><T w="300" accessibilityRole="header" style={{ color: fg, fontSize: 44, lineHeight: 52, textAlign: 'center' }}>לקחתי.</T></Rise>
      <View style={{ marginTop: 20, gap: 8, alignSelf: 'center' }}>
        {rows.filter(([c]) => c > 0).map(([c, label], i) => (
          <Rise key={label} delay={350 + i * 260} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
            <T w="500" style={{ color: fg, fontSize: 22, minWidth: 26, textAlign: 'center' }}>{c}</T>
            <T style={{ color: fg, flexShrink: 1 }}>{label}</T>
          </Rise>
        ))}
      </View>
      {sorted.failed && (
        <T style={{ color: fg, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 18 }}>לא הצלחתי להגיע ל-AI, אז סידרתי לפי כללים פשוטים. הכול נשמר.</T>
      )}
      <Rise delay={1300} style={{ marginTop: 30 }}>
        <Btn onDark={night} label={night ? 'לילה טוב' : total > 0 && n('now') > 0 ? 'לראות רק אחד' : 'סגור'} onPress={() => { haptic.tap(); onGo(); }} />
      </Rise>
    </ScrollView>
  );
}

/* ───────────── the one thing ───────────── */

function One({ t, act }: { t: Thing; act: Act }) {
  const s = useNowStore();
  const face = useFace('400');
  const [asking, setAsking] = useState(false);
  const [shrinking, setShrinking] = useState(false);
  const [copied, setCopied] = useState(false);

  const finish = () => { haptic.success(); act('נסגר.', () => s.done(t.id)); };
  const smaller = async () => {
    setShrinking(true);
    const step = await shrinkStep(t, s.onDevice);
    s.patch(t.id, { step, minutes: 2 });
    setShrinking(false);
    haptic.tap();
  };
  const later = (how: 'hours' | 'tomorrow' | 'week', label: string) => { haptic.select(); act(label, () => s.snooze(t.id, how)); };

  return (
    <Rise>
      <T w="500" style={{ color: C.inkSoft, fontSize: 15, textAlign: 'center' }}>רק זה עכשיו</T>
      <T w="300" accessibilityRole="header" style={{ fontSize: 34, lineHeight: 42, textAlign: 'center', marginTop: 6 }}>{t.title}</T>
      {!!t.why && <T style={{ color: C.inkSoft, fontSize: 15, textAlign: 'center', marginTop: 6 }}>{t.why}</T>}

      <View style={{ backgroundColor: C.wash, borderRadius: 22, padding: 18, marginTop: 20 }}>
        <T w="500" style={{ color: C.inkSoft, fontSize: 14, lineHeight: 20 }}>{t.message ? `הודעה מוכנה${t.to ? `: ${t.to}` : ''}` : 'הצעד הראשון'}</T>
        {t.message !== undefined ? (
          <TextInput
            {...rtlProps} multiline value={t.message} onChangeText={(m) => s.patch(t.id, { message: m })} accessibilityLabel="הודעה מוכנה לעריכה"
            style={[{ color: C.ink, fontSize: 18, lineHeight: 27, minHeight: 84, marginTop: 4, paddingVertical: 2 }, face, rtlStyle, isWeb ? ({ outlineStyle: 'none', resize: 'none' } as object) : null]}
          />
        ) : (
          <T style={{ fontSize: 19, lineHeight: 28, marginTop: 4 }}>{shrinking ? 'מקטין…' : t.step}</T>
        )}
      </View>

      <View style={{ marginTop: 18, gap: 8 }}>
        {t.message !== undefined ? (
          <>
            <Btn label="לפתוח בוואטסאפ" disabled={!t.message.trim()} onPress={() => { haptic.press(); void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(t.message ?? '')}`).catch(() => undefined); }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn kind="soft" style={{ flex: 1 }} label={copied ? 'הועתק' : 'להעתיק'} onPress={() => { void Clipboard.setStringAsync(t.message ?? '').then(() => setCopied(true)); haptic.select(); }} />
              <Btn kind="soft" style={{ flex: 1 }} label="שלחתי" onPress={() => { haptic.success(); act('יחזור לבדיקה בעוד יומיים.', () => s.sent(t.id)); }} />
            </View>
          </>
        ) : (
          <Btn label={`להתחיל, ${t.minutes === 2 ? 'שתי' : t.minutes} דקות`} disabled={shrinking} onPress={() => { haptic.press(); s.startFocus(t.id, t.minutes); }} />
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Btn kind="text" label="כבר סיימתי" onPress={finish} />
          <Btn kind="text" label="לא עכשיו" accessibilityState={{ expanded: asking }} onPress={() => { haptic.tap(); setAsking((v) => !v); }} />
          {t.message === undefined && t.minutes > 2 && <Btn kind="text" label="זה גדול לי" disabled={shrinking} onPress={() => { void smaller(); }} />}
        </View>
        {asking && (
          <Rise style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Btn kind="soft" label="עוד שעתיים" onPress={() => later('hours', 'יחזור בעוד שעתיים.')} />
            <Btn kind="soft" label="מחר" onPress={() => later('tomorrow', 'יחזור מחר.')} />
            <Btn kind="soft" label="בעוד שבוע" onPress={() => later('week', 'יחזור בעוד שבוע.')} />
          </Rise>
        )}
      </View>
    </Rise>
  );
}

function Nothing({ now, onHeld }: { now: Date; onHeld: () => void }) {
  const things = useNowStore((s) => s.things);
  const next = nextReturn(things, now);
  const letting = things.filter((t) => isOpen(t) && t.lane === 'release').length;
  return (
    <Rise>
      <T w="300" accessibilityRole="header" style={{ fontSize: 40, lineHeight: 48, textAlign: 'center' }}>אין כלום לעכשיו.</T>
      <T style={{ textAlign: 'center', fontSize: 18, lineHeight: 28, marginTop: 12 }}>
        {next ? `הדבר הבא חוזר ${next}. עד אז הוא אצלי.` : 'אפשר פשוט להיות.'}
      </T>
      {letting > 0 && <Btn kind="soft" style={{ alignSelf: 'center', marginTop: 20 }} label={`${countHe(letting)} שאפשר לשחרר`} onPress={onHeld} />}
    </Rise>
  );
}

/* ───────────── focus ───────────── */

function FocusView({ t, left, top, act }: { t: Thing; left: number; top: number; act: Act }) {
  const s = useNowStore();
  const over = left <= 0;
  const told = useRef(false);
  useEffect(() => { if (over && !told.current) { told.current = true; haptic.success(); } }, [over]);
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top, paddingHorizontal: 24, paddingBottom: 150 }} showsVerticalScrollIndicator={false}>
      <Rise>
        <T w="500" style={{ color: C.inkSoft, fontSize: 15, textAlign: 'center' }}>{t.title}</T>
        <T w="300" accessibilityRole="header" style={{ fontSize: 30, lineHeight: 40, textAlign: 'center', marginTop: 8 }}>{over ? 'הזמן עבר. ההתחלה כבר מאחור.' : t.step}</T>
        <T style={{ color: C.inkSoft, textAlign: 'center', marginTop: 12 }}>{over ? 'אפשר לעצור כאן בלב שקט, או להמשיך.' : left === 1 ? 'עוד דקה' : left === 2 ? 'עוד שתי דקות' : `עוד ${left} דקות`}</T>
        <View style={{ marginTop: 26, gap: 8 }}>
          <Btn label="סיימתי" onPress={() => { haptic.success(); act('נסגר.', () => s.done(t.id)); }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {over && <Btn kind="soft" style={{ flex: 1 }} label="עוד חמש דקות" onPress={() => { told.current = false; s.startFocus(t.id, 5); }} />}
            <Btn kind="soft" style={{ flex: 1 }} label="לעצור כאן" onPress={() => { haptic.tap(); s.endFocus(); }} />
          </View>
        </View>
      </Rise>
    </ScrollView>
  );
}

/* ───────────── breath ───────────── */

function Breath({ v, top, dark, onEnd }: { v: Animated.Value; top: number; dark: boolean; onEnd: () => void }) {
  const [inhale, setInhale] = useState(true);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    let live = true;
    let round = 0;
    let t: ReturnType<typeof setTimeout>;
    const move = (toValue: number, duration: number) =>
      Animated.timing(v, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }).start();
    const cycle = () => {
      if (!live) return;
      if (round === 6) { end.current(); return; }
      round += 1;
      setInhale(true); haptic.tap(); move(1.55, 4000);
      t = setTimeout(() => {
        if (!live) return;
        setInhale(false); move(1, 6000);
        t = setTimeout(cycle, 6000);
      }, 4000);
    };
    t = setTimeout(cycle, 900);
    return () => { live = false; clearTimeout(t); v.stopAnimation(); Animated.timing(v, { toValue: 1, duration: 600, useNativeDriver: ND }).start(); };
  }, [v]);
  const fg = dark ? C.white : C.ink;
  return (
    <Pressable onPress={onEnd} accessibilityRole="button" accessibilityLabel="לסיים את הנשימה" style={{ flex: 1, paddingTop: top, alignItems: 'center' }}>
      <T w="300" accessibilityLiveRegion="polite" style={{ color: fg, fontSize: 32, lineHeight: 40 }}>{inhale ? 'לשאוף' : 'לנשוף'}</T>
      <T style={{ color: dark ? C.whiteSoft : C.inkSoft, fontSize: 15, marginTop: 10 }}>דקה אחת. נגיעה במסך מסיימת.</T>
    </Pressable>
  );
}

/* ───────────── night ───────────── */

function Night({ top, things, now, onPour, onOpen }: { top: number; things: Thing[]; now: Date; onPour: () => void; onOpen: () => void }) {
  const today = livedDay(now);
  const did = things.filter((t) => t.doneAt && livedDay(new Date(t.doneAt)) === today).length;
  const open = things.filter(isOpen).length;
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top, paddingHorizontal: 28, paddingBottom: 170 }} showsVerticalScrollIndicator={false}>
      <Rise delay={500}>
        <T w="300" accessibilityRole="header" style={{ color: C.white, fontSize: 40, lineHeight: 48, textAlign: 'center' }}>היום נסגר.</T>
        <T style={{ color: C.white, fontSize: 18, lineHeight: 29, textAlign: 'center', marginTop: 14 }}>
          {did > 0 ? `${did === 1 ? 'דבר אחד נסגר' : `${did} דברים נסגרו`} היום. ` : ''}
          {open > 0 ? `${countHe(open)} אצלי עד הבוקר. אין מה לזכור.` : 'אין כלום פתוח.'}
        </T>
        <View style={{ marginTop: 26, gap: 4, alignItems: 'center' }}>
          <Btn onDark kind="soft" label="משהו עוד מציק" onPress={onPour} />
          <Btn onDark kind="text" label="לפתוח את היום שוב" onPress={onOpen} />
        </View>
      </Rise>
    </ScrollView>
  );
}
