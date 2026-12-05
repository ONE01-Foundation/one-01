/**
 * Welcome — the first minute: a dot that becomes ONE, ONE saying what it is, and the two ways in
 * (make a representative, or connect one you have). Also the card of official news.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { net } from '../../services/net';
import { rep, type RepHome } from '../../services/rep';
import { useBizStore } from '../../stores/bizStore';
import { ND, rtlProps, T } from '../now/ui';
import { Field, Oops, Small } from './kit';
import { Big, Card, O, Orb, Title } from './look';

let splashed = false;

/** A clean page, a black dot in the middle that grows into ONE. Once per visit. */
export function Splash({ children }: { children: React.ReactNode }) {
  const [done, setDone] = useState(splashed);
  const k = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (done) return;
    Animated.sequence([
      Animated.timing(k, { toValue: 1, duration: 650, easing: Easing.out(Easing.back(1.4)), useNativeDriver: ND }),
      Animated.delay(260),
      Animated.timing(out, { toValue: 0, duration: 260, useNativeDriver: ND }),
    ]).start(() => { splashed = true; setDone(true); });
  }, [done, k, out]);
  if (done) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: O.ground, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="ONE">
      <Animated.View style={{ opacity: out, transform: [{ scale: k.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] }) }] }}>
        <Orb size={120} blink={false} />
      </Animated.View>
    </View>
  );
}

const SAYS = [
  'שלום, אני ONE.\nהנציג הדיגיטלי שלך.',
  'אני עונה ללקוחות שלך,\nרק ממה שאישרת.',
  'קובע תורים ומקבל הזמנות,\nגם כשסגור.',
  'כשאני לא יודע,\nאני שואל אותך ולא ממציא.',
];

export function Welcome({ onCreate, onConnect, onNet }: { onCreate: () => void; onConnect: () => void; onNet: () => void }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const go = (n: number) => {
    Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: ND }).start(() => {
      setI(n);
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: ND }).start();
    });
  };
  useEffect(() => {
    const t = setTimeout(() => go((i + 1) % SAYS.length), 3600);
    return () => clearTimeout(t);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View {...rtlProps} style={{ flex: 1, backgroundColor: O.ground, paddingTop: insets.top, paddingBottom: insets.bottom + 18, paddingHorizontal: 24 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 34 }}>
        <Orb size={120} />
        <Pressable onPress={() => go((i + 1) % SAYS.length)} accessibilityRole="button" accessibilityHint="למשפט הבא" style={{ minHeight: 92, justifyContent: 'center' }}>
          <Animated.View style={{ opacity: fade }} accessibilityLiveRegion="polite">
            <T w="600" style={{ color: O.ink, fontSize: 27, lineHeight: 38, textAlign: 'center' }}>{SAYS[i]}</T>
          </Animated.View>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {SAYS.map((_, n) => <View key={n} style={{ width: n === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: n === i ? O.ink : O.faint }} />)}
        </View>
      </View>
      <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: 14, alignItems: 'center' }}>
        <Big light label="הפעל נציג" onPress={onCreate} style={{ alignSelf: 'stretch' }} />
        <Pressable onPress={() => { haptic.select(); onConnect(); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <T style={{ color: O.soft, fontSize: 17 }}>יש לך כבר ONE? <T w="600" style={{ color: O.ink, fontSize: 17 }}>התחבר</T></T>
        </Pressable>
        <Pressable onPress={onNet} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center' }}>
          <T style={{ color: O.soft, fontSize: 15, textDecorationLine: 'underline' }}>להסתכל ברשת קודם</T>
        </Pressable>
      </View>
    </View>
  );
}

/** Connecting a representative made on another device: by its management code. */
export function Connect({ onOpen, onAdmin }: { onOpen: (slug: string) => void; onAdmin: () => void }) {
  const add = useBizStore((s) => s.add);
  const setOperator = useBizStore((s) => s.setOperator);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const connect = async () => {
    const [slug, key] = code.trim().split('.');
    setErr(null); setBusy(true);
    try {
      if (slug === 'admin') {
        await net({ action: 'admin', op: key ?? '' });
        setOperator(key ?? null);
        onAdmin();
        return;
      }
      const h = await rep<RepHome>({ action: 'home', slug: slug ?? '', key: key ?? '' });
      add({ slug, key, name: h.profile.name });
      haptic.success();
      onOpen(slug);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <View style={{ gap: 14 }}>
      <Small>כל נציג נפתח עם קוד ניהול. הוא ניתן כשהנציג נוצר, ונמצא בהגדרות של הנציג, תחת "שיתוף".</Small>
      <Field label="קוד ניהול" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} secureTextEntry onSubmitEditing={() => { if (code.includes('.')) void connect(); }} />
      <Oops text={err} />
      <Big label={busy ? 'מתחבר…' : 'להתחבר'} disabled={busy || !code.includes('.')} onPress={() => { void connect(); }} />
      <Small>הקוד נשמר רק במכשיר הזה. מי שמחזיק בו מנהל את הנציג, אז לא שולחים אותו לאף אחד.</Small>
    </View>
  );
}

/** Official news. A new id shows the card once more to everyone who has a representative. */
export const UPDATE = '2026-12-06';
const NEWS = [
  'מראה חדש: הבית של הנציג, הרשת, ו-ONE בבר התחתון.',
  'שיחה עם ONE: שאלה אחת, וכל הנציגים בתחום עונים ביחד, עם מחיר ותור.',
  'הצהרת בריאות לפני תור, ושוברי מתנה שנמכרים בדף.',
  'שיעורים קבוצתיים, זמנים פנויים להיום ולמחר, וקובץ חודשי לרואה החשבון.',
];
const MORE = [
  'בבית: התדריך למעלה מספר מה קורה, דבר אחר דבר. נגיעה עוברת לדבר הבא.',
  'הנגיעה בתמונה פותחת את ההגדרות: מה הנציג יודע, שיתוף, רשת, מנוי והתראות.',
  'החץ ליד השם מחליף בין הנציגים שלך, או פותח נציג חדש.',
  'לחיצה ארוכה על ONE בבר התחתון פותחת הקלטה, בדפדפנים שתומכים בזה.',
];
export function Update() {
  const [more, setMore] = useState(false);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignSelf: 'flex-start', backgroundColor: O.mint, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 3 }}>
        <T w="600" style={{ color: O.mintInk, fontSize: 15 }}>חדש</T>
      </View>
      <View style={{ height: 190, borderRadius: 28, backgroundColor: O.ink, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Orb size={70} />
        <T w="600" style={{ color: '#fff', fontSize: 24 }}>מראה חדש ל-ONE</T>
      </View>
      <Card style={{ gap: 10 }}>
        <Title size={19}>תקציר</Title>
        {NEWS.map((n) => <T key={n} style={{ color: O.ink, fontSize: 17, lineHeight: 25 }}>• {n}</T>)}
      </Card>
      {more ? (
        <Card style={{ gap: 10 }}>
          <Title size={19}>מידע נוסף</Title>
          {MORE.map((n) => <T key={n} style={{ color: O.soft, fontSize: 16, lineHeight: 24 }}>• {n}</T>)}
        </Card>
      ) : <Big light label="מידע נוסף" onPress={() => setMore(true)} />}
    </View>
  );
}
