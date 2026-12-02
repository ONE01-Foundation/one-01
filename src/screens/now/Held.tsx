/**
 * Held — everything ONE is keeping, opened from the water. This is where the
 * person can check that nothing fell: what's waiting for its turn, what comes
 * back and when, what can be let go, what was closed, and the original words.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { useMvpStore } from '../../stores/mvpStore';
import { useNowStore } from '../../stores/nowStore';
import { addDays, dayKey, isAwake, isOpen, whenLabel, type Thing } from './core';
import { Btn, C, CloseIcon, ND, T } from './ui';

type Act = (label: string, fn: () => void) => void;

export function Held({ now, act, onClose, onWiped }: { now: Date; act: Act; onClose: () => void; onWiped: () => void }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const s = useNowStore();
  const [sel, setSel] = useState<string | null>(null);
  const [words, setWords] = useState(false);
  const [sure, setSure] = useState(false);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, [v]);
  const close = () => Animated.timing(v, { toValue: 0, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: ND }).start(onClose);

  const open = s.things.filter(isOpen);
  const awake = open.filter((t) => isAwake(t, now));
  const rest = open.filter((t) => !isAwake(t, now) && t.lane !== 'release');
  const byDay = (a: Thing, b: Thing) => (a.wake ?? '').localeCompare(b.wake ?? '');
  const later = rest.filter((t) => t.lane !== 'waiting').sort(byDay);
  const waiting = rest.filter((t) => t.lane === 'waiting').sort(byDay);
  const release = open.filter((t) => t.lane === 'release');
  const closed = s.things.filter((t) => t.doneAt && now.getTime() - t.doneAt < 7 * 86400000).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));

  const when = (t: Thing) => (t.wake ? whenLabel(t.wake, now) : t.snoozeUntil && t.snoozeUntil > now.getTime() ? 'עוד מעט' : '');

  const row = (t: Thing, hint: string) => {
    const on = sel === t.id;
    return (
      <View key={t.id} style={{ borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Pressable onPress={() => { haptic.tap(); setSel(on ? null : t.id); }} accessibilityRole="button" accessibilityState={{ expanded: on }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, minHeight: 52 }}>
          <T style={{ flex: 1 }}>{t.title}</T>
          {!!hint && <T style={{ color: C.inkSoft, fontSize: 14 }}>{hint}</T>}
        </Pressable>
        {on && (
          <View style={{ paddingBottom: 14 }}>
            {t.raw !== t.title && <T style={{ color: C.inkSoft, fontSize: 15, lineHeight: 22, marginBottom: 8 }}>במילים שלך: {t.raw}</T>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Btn kind="solid" style={{ minHeight: 46, paddingHorizontal: 18 }} label="להביא לעכשיו" onPress={() => { haptic.press(); s.bringNow(t.id); close(); }} />
              <Btn kind="soft" style={{ backgroundColor: 'rgba(18,48,61,0.08)' }} label="סיימתי" onPress={() => { haptic.success(); act('נסגר.', () => s.done(t.id)); setSel(null); }} />
              <Btn kind="soft" style={{ backgroundColor: 'rgba(18,48,61,0.08)' }} label="לשחרר" onPress={() => { haptic.select(); act('שוחרר.', () => s.letGo(t.id)); setSel(null); }} />
            </View>
          </View>
        )}
      </View>
    );
  };
  const section = (title: string, items: Thing[], hint: (t: Thing) => string) =>
    items.length > 0 && (
      <View style={{ marginTop: 28 }}>
        <T w="500" accessibilityRole="header" style={{ color: C.inkSoft, fontSize: 15 }}>{title}</T>
        {items.map((t) => row(t, hint(t)))}
      </View>
    );
  const leave = (mode: 'platform' | 'classic') => () => { haptic.tap(); useMvpStore.getState().setHomeMode(mode); };

  return (
    <Animated.View accessibilityViewIsModal style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.panel, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: insets.top + 14, paddingHorizontal: 22, paddingBottom: insets.bottom + 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T w="300" accessibilityRole="header" style={{ fontSize: 34, lineHeight: 44 }}>מה אצלי</T>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="סגירה" hitSlop={8} style={{ padding: 11 }}><CloseIcon color={C.ink} /></Pressable>
        </View>
        {open.length === 0 && <T style={{ marginTop: 16 }}>אין כלום פתוח. כשמשהו יושב על הראש, אפשר לפרוק אותו כאן.</T>}

        {section('לזמן הקרוב', awake, () => '')}
        {section('יחזרו ביום שלהם', later, when)}
        {section('בהמתנה למישהו, יחזרו לבדיקה', waiting, when)}

        {release.length > 0 && (
          <View style={{ marginTop: 28 }}>
            <T w="500" accessibilityRole="header" style={{ color: C.inkSoft, fontSize: 15 }}>אין מה לעשות איתם עכשיו</T>
            {release.map((t) => (
              <View key={t.id} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <T>{t.raw}</T>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <Btn kind="solid" style={{ minHeight: 46, paddingHorizontal: 20 }} label="לשחרר" onPress={() => { haptic.success(); act('שוחרר.', () => s.letGo(t.id)); }} />
                  <Btn kind="soft" style={{ backgroundColor: 'rgba(18,48,61,0.08)' }} label="לשמור לשבוע הבא" onPress={() => { haptic.select(); s.patch(t.id, { lane: 'later', wake: dayKey(addDays(now, 7)) }); }} />
                </View>
              </View>
            ))}
          </View>
        )}

        {closed.length > 0 && (
          <View style={{ marginTop: 28 }}>
            <T w="500" accessibilityRole="header" style={{ color: C.inkSoft, fontSize: 15 }}>נסגרו השבוע: {closed.length}</T>
            {closed.slice(0, 12).map((t) => <T key={t.id} style={{ color: C.inkSoft, paddingVertical: 7, textDecorationLine: 'line-through' }}>{t.title}</T>)}
          </View>
        )}

        {s.pours.length > 0 && (
          <View style={{ marginTop: 28 }}>
            <Btn kind="text" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} label={words ? 'להסתיר את המילים המקוריות' : 'המילים המקוריות, בדיוק כמו שנכתבו'} onPress={() => setWords((w) => !w)} />
            {words && s.pours.map((p) => (
              <View key={p.id} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <T style={{ color: C.inkSoft, fontSize: 13 }}>{new Date(p.ts).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</T>
                <T style={{ fontSize: 16 }}>{p.text}</T>
              </View>
            ))}
          </View>
        )}

        <View style={{ marginTop: 34, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
            <View style={{ flex: 1 }}>
              <T>לסדר רק במכשיר</T>
              <T style={{ color: C.inkSoft, fontSize: 14, lineHeight: 20 }}>שום טקסט לא נשלח ל-AI. הסידור פשוט יותר.</T>
            </View>
            <Switch value={s.onDevice} onValueChange={(x) => { haptic.select(); s.setOnDevice(x); }} trackColor={{ true: C.ink, false: '#B9C7CD' }} thumbColor="#fff" accessibilityLabel="לסדר רק במכשיר" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Btn kind="text" style={{ paddingHorizontal: 0, marginLeft: 22 }} label="ל-ONE01 Platform" onPress={leave('platform')} />
            <Btn kind="text" style={{ paddingHorizontal: 0 }} label="ל-ONE הקלאסי" onPress={leave('classic')} />
          </View>
          {sure ? (
            <View style={{ paddingVertical: 10 }}>
              <T>למחוק את כל מה שאצלי, כולל המילים המקוריות? אי אפשר לשחזר.</T>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Btn kind="solid" style={{ minHeight: 46, backgroundColor: '#A63A2B' }} label="למחוק הכול" onPress={() => { haptic.warning(); s.wipe(); onWiped(); }} />
                <Btn kind="soft" style={{ backgroundColor: 'rgba(18,48,61,0.08)' }} label="להשאיר" onPress={() => setSure(false)} />
              </View>
            </View>
          ) : (
            <Btn kind="text" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} label="למחוק הכול" onPress={() => setSure(true)} />
          )}
        </View>
      </ScrollView>
    </Animated.View>
  );
}
