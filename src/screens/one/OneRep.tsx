/**
 * OneRep — the root surface for "ONE, the outbound representative" (homeMode
 * 'rep'). A clean, from-scratch product: three tabs (בית / תהליכים / אתה) with
 * a bottom nav, and a process thread view. Hebrew-first / RTL.
 *
 *   בית      — a living orb + one intent bar. You say what you need → ONE opens
 *              a PROCESS and starts working it.
 *   תהליכים  — every process as a thread ("by process, not by recipient"). ONE
 *              sends out on your behalf; replies come back into the thread.
 *   אתה      — your identity + what ONE knows about you, each with a disclosure
 *              tier (פתוח / שאל / פרטי).
 *
 * P1: the shell + Home create-flow + read threads + the You panel, all wired to
 * one source of truth (oneStore). P2 adds the AI draft → approve → send loop.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, Pressable, ScrollView, TextInput, Animated, Easing, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeStore } from '../../stores/themeStore';
import { useMvpStore } from '../../stores/mvpStore';
import { haptic } from '../../utils/haptics';
import { useOneStore, type OneProcess, type OneMsg, type Tier, type ProcStatus } from '../../stores/oneStore';
import { oneTokens, whenHe, type OneTokens } from './theme';

const RT = { writingDirection: 'rtl' as const, textAlign: 'right' as const };
const RTL = { direction: 'rtl' as const };

type Tab = 'home' | 'processes' | 'you';

function statusMeta(t: OneTokens, s: ProcStatus): { label: string; color: string; soft: string } {
  switch (s) {
    case 'drafting': return { label: 'בניסוח', color: t.accent, soft: t.accentSoft };
    case 'awaiting': return { label: 'ממתין', color: t.human, soft: t.humanSoft };
    case 'reply': return { label: 'תשובה', color: t.ok, soft: t.okSoft };
    case 'done': return { label: 'נסגר', color: t.faint, soft: t.panel2 };
  }
}

export function OneRep({ onExit }: { onExit: () => void }) {
  const scheme = useThemeStore((s) => s.theme);
  const t = oneTokens(scheme === 'dark' ? 'dark' : 'light');
  const insets = useSafeAreaInsets();

  const processes = useOneStore((s) => s.processes);
  const createProcess = useOneStore((s) => s.createProcess);
  const addMessage = useOneStore((s) => s.addMessage);

  const [tab, setTab] = useState<Tab>('home');
  const [openId, setOpenId] = useState<string | null>(null);

  const openProc = processes.find((p) => p.id === openId) || null;

  const go = (id: string) => { haptic.tap?.(); setOpenId(id); };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'home' && (
          <HomeTab
            t={t} insets={insets} processes={processes}
            onCreate={(intent) => {
              const id = createProcess(intent);
              // ONE acknowledges immediately (it's now drafting the outreach).
              addMessage(id, 'one', 'קיבלתי. אני מנסח את הפנייה — תוכל לאשר אותה כאן בתהליך לפני שהיא יוצאת.');
              setOpenId(id);
            }}
            onOpen={go}
            onSeeAll={() => setTab('processes')}
          />
        )}
        {tab === 'processes' && (
          <ProcessesTab t={t} insets={insets} processes={processes} onOpen={go} />
        )}
        {tab === 'you' && <YouTab t={t} insets={insets} onExit={onExit} />}
      </View>

      {/* bottom nav */}
      <View style={{
        flexDirection: 'row', backgroundColor: t.panel, borderTopWidth: 1, borderTopColor: t.line,
        paddingTop: 8, paddingBottom: (insets.bottom || 8) + 6,
      }}>
        {([['home', 'בית', '◐'], ['processes', 'תהליכים', '✉'], ['you', 'אתה', '◉']] as const).map(([k, label, icon]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => { haptic.tap?.(); setTab(k); }}
              style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}>
              <Text style={{ fontSize: 20, color: on ? t.accent : t.faint }}>{icon}</Text>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: on ? t.accent : t.faint }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* process thread overlay */}
      {openProc && (
        <ThreadView t={t} insets={insets} proc={openProc} onBack={() => setOpenId(null)} />
      )}
    </View>
  );
}

/* ───────────────────────── Home ───────────────────────── */

function Orb({ t }: { t: OneTokens }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(v, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const ty = v.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  return (
    <Animated.View style={{ width: 118, height: 118, transform: [{ scale }, { translateY: ty }] }}>
      <View style={{
        width: 118, height: 118, borderRadius: 59, backgroundColor: t.accent,
        shadowColor: t.accent, shadowOpacity: 0.5, shadowRadius: 28, shadowOffset: { width: 0, height: 0 },
        overflow: 'hidden',
      }}>
        {/* depth shade */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: -10, height: 80, backgroundColor: 'rgba(0,0,0,0.33)', borderBottomLeftRadius: 59, borderBottomRightRadius: 59 }} />
        {/* glossy highlight */}
        <View style={{ position: 'absolute', top: 16, left: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.55)' }} />
        <View style={{ position: 'absolute', top: 24, left: 28, width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.9)' }} />
      </View>
    </Animated.View>
  );
}

function HomeTab({ t, insets, processes, onCreate, onOpen, onSeeAll }: {
  t: OneTokens; insets: { top: number }; processes: OneProcess[];
  onCreate: (intent: string) => void; onOpen: (id: string) => void; onSeeAll: () => void;
}) {
  const [intent, setIntent] = useState('');
  const submit = () => {
    const v = intent.trim();
    if (!v) return;
    haptic.press?.();
    onCreate(v);
    setIntent('');
  };
  const chips = ['מאמן שיעזור לי לרוץ 10 ק״מ', 'עו״ד לחוזה שכירות', 'הצעות מחיר לשיפוץ מטבח'];
  return (
    <ScrollView contentContainerStyle={{ paddingTop: (insets.top || 0) + 16, paddingHorizontal: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
      <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }, RTL]}>
        <Text style={{ fontWeight: '800', fontSize: 18, color: t.fg, letterSpacing: 1 }}>ONE</Text>
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6 }, RTL]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.ok }} />
          <Text style={[{ fontSize: 12.5, color: t.faint }, RT]}>הנציג שלך · ער</Text>
        </View>
      </View>

      <View style={{ alignItems: 'center', paddingVertical: 14 }}>
        <Orb t={t} />
        <Text style={[{ fontSize: 26, fontWeight: '800', color: t.fg, marginTop: 20, marginBottom: 6 }, RT]}>מה אתה צריך?</Text>
        <Text style={[{ fontSize: 15, color: t.muted, marginBottom: 22, maxWidth: 300 }, RT, { textAlign: 'center' }]}>
          תגיד לי בכמה מילים. אני אפתח תהליך, אנסח פנייה — ואחזיר לך תשובות לכאן.
        </Text>

        <View style={[{
          flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%',
          backgroundColor: t.panel, borderWidth: 1, borderColor: t.line2, borderRadius: 16, padding: 7,
        }, RTL]}>
          <TextInput
            value={intent} onChangeText={setIntent} onSubmitEditing={submit} returnKeyType="send"
            placeholder="למשל: מאמן שיעזור לי לרוץ 10 ק״מ" placeholderTextColor={t.faint}
            style={[{ flex: 1, color: t.fg, fontSize: 16, paddingVertical: 11, paddingHorizontal: 12 }, RT]}
          />
          <Pressable onPress={submit} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: t.onAccent, fontSize: 20, fontWeight: '800' }}>←</Text>
          </Pressable>
        </View>

        <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 14 }, RTL]}>
          {chips.map((c) => (
            <Pressable key={c} onPress={() => { haptic.tap?.(); onCreate(c); }}
              style={{ backgroundColor: t.panel, borderWidth: 1, borderColor: t.line, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 13 }}>
              <Text style={[{ fontSize: 13.5, color: t.fg }, RT]}>{c}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {processes.length > 0 && (
        <View style={{ marginTop: 26 }}>
          <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 11 }, RTL]}>
            <Text style={[{ fontSize: 12.5, letterSpacing: 1, color: t.faint, fontWeight: '700' }, RT]}>התהליכים שלך</Text>
            <Pressable onPress={onSeeAll}><Text style={{ fontSize: 13, color: t.accent, fontWeight: '700' }}>ראה הכל</Text></Pressable>
          </View>
          <View style={{ gap: 9 }}>
            {processes.slice(0, 2).map((p) => <ProcRow key={p.id} t={t} p={p} onPress={() => onOpen(p.id)} />)}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

/* ───────────────────────── Processes ───────────────────────── */

function ProcRow({ t, p, onPress }: { t: OneTokens; p: OneProcess; onPress: () => void }) {
  const sm = statusMeta(t, p.status);
  const last = p.messages[p.messages.length - 1];
  const preview =
    last.from === 'reply' ? `${last.who}: ${last.text}` :
    last.from === 'out' ? `📤 ${last.text}${last.who ? ' · ' + last.who : ''}` :
    last.from === 'one' ? `ONE: ${last.text}` : last.text;
  return (
    <Pressable onPress={onPress} style={[{
      flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.panel,
      borderWidth: 1, borderColor: t.line, borderRadius: 14, padding: 13,
    }, RTL]}>
      <View style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: sm.soft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 18 }}>{p.status === 'reply' ? '📬' : p.status === 'awaiting' ? '📤' : p.status === 'done' ? '✓' : '✎'}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[{ fontWeight: '700', fontSize: 15, color: t.fg }, RT]}>{p.title}</Text>
        <Text numberOfLines={1} style={[{ fontSize: 12.5, color: t.muted, marginTop: 2 }, RT]}>{preview}</Text>
      </View>
      <View style={{ alignItems: 'flex-start', gap: 6 }}>
        <Text style={{ fontSize: 10.5, color: t.faint }}>{whenHe(p.updatedAt)}</Text>
        <View style={{ backgroundColor: sm.soft, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9 }}>
          <Text style={{ fontSize: 10.5, fontWeight: '800', color: sm.color }}>{sm.label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function ProcessesTab({ t, insets, processes, onOpen }: {
  t: OneTokens; insets: { top: number }; processes: OneProcess[]; onOpen: (id: string) => void;
}) {
  return (
    <ScrollView contentContainerStyle={{ paddingTop: (insets.top || 0) + 16, paddingHorizontal: 18, paddingBottom: 24 }}>
      <Text style={[{ fontSize: 22, fontWeight: '800', color: t.fg, marginBottom: 4 }, RT]}>תהליכים</Text>
      <Text style={[{ fontSize: 13.5, color: t.muted, marginBottom: 18 }, RT]}>לפי תהליך, לא לפי נמען. אתה מדבר רק עם ה-ONE — הוא פונה לעולם בשמך.</Text>
      {processes.length === 0 ? (
        <Text style={[{ color: t.faint, marginTop: 20 }, RT]}>אין עדיין תהליכים. פתח אחד מהבית.</Text>
      ) : (
        <View style={{ gap: 9 }}>
          {processes.map((p) => <ProcRow key={p.id} t={t} p={p} onPress={() => onOpen(p.id)} />)}
        </View>
      )}
    </ScrollView>
  );
}

/* ───────────────────────── Thread ───────────────────────── */

function Bubble({ t, m }: { t: OneTokens; m: OneMsg }) {
  if (m.from === 'out' || m.from === 'sys') {
    return (
      <View style={{ alignSelf: 'center', backgroundColor: t.accentSoft, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 14, marginVertical: 4, maxWidth: '92%' }}>
        <Text style={[{ fontSize: 12.5, fontWeight: '700', color: t.accent }, RT, { textAlign: 'center' }]}>
          {m.from === 'out' ? `📤 ${m.text}${m.who ? ' · ' + m.who : ''}` : m.text}
        </Text>
      </View>
    );
  }
  const you = m.from === 'you';
  const reply = m.from === 'reply';
  return (
    <View style={{
      alignSelf: you ? 'flex-start' : 'flex-end', maxWidth: '84%',
      backgroundColor: you ? t.bubbleYou : reply ? t.humanSoft : t.bubbleOne,
      borderWidth: reply || (!you) ? 1 : 0, borderColor: reply ? t.human : t.line,
      borderRadius: 15, paddingVertical: 9, paddingHorizontal: 12, marginVertical: 3,
    }}>
      {reply && m.who && <Text style={[{ fontSize: 12, fontWeight: '800', color: t.human, marginBottom: 2 }, RT]}>{m.who}</Text>}
      <Text style={[{ fontSize: 15, lineHeight: 21, color: you ? t.bubbleYouFg : t.fg }, RT]}>{m.text}</Text>
    </View>
  );
}

function ThreadView({ t, insets, proc, onBack }: {
  t: OneTokens; insets: { top: number; bottom: number }; proc: OneProcess; onBack: () => void;
}) {
  const addMessage = useOneStore((s) => s.addMessage);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sm = statusMeta(t, proc.status);

  useEffect(() => {
    const id = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 60);
    return () => clearTimeout(id);
  }, [proc.messages.length]);

  const send = () => {
    const v = draft.trim();
    if (!v) return;
    haptic.tap?.();
    addMessage(proc.id, 'you', v);
    setDraft('');
    // ONE acknowledges (P2 will make this a real draft→approve→send turn).
    setTimeout(() => addMessage(proc.id, 'one', 'קיבלתי — אני מעדכן את התהליך וממשיך לטפל בזה בשמך.'), 650);
  };

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.bg }}>
      {/* header */}
      <View style={[{
        flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.panel,
        borderBottomWidth: 1, borderBottomColor: t.line,
        paddingTop: (insets.top || 0) + 12, paddingBottom: 12, paddingHorizontal: 14,
      }, RTL]}>
        <Pressable onPress={onBack} hitSlop={10}><Text style={{ fontSize: 26, color: t.fg }}>›</Text></Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[{ fontWeight: '800', fontSize: 16, color: t.fg }, RT]}>{proc.title}</Text>
          <Text numberOfLines={1} style={[{ fontSize: 12, color: t.faint }, RT]}>
            {proc.counterpart ? proc.counterpart + ' · ' : ''}אתה מדבר עם ה-ONE שלך
          </Text>
        </View>
        <View style={{ backgroundColor: sm.soft, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: sm.color }}>{sm.label}</Text>
        </View>
      </View>

      {/* messages */}
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 1 }}>
        {proc.messages.map((m) => <Bubble key={m.id} t={t} m={m} />)}
      </ScrollView>

      <Text style={[{ fontSize: 11, color: t.faint, textAlign: 'center', paddingBottom: 4 }]}>
        ההודעות שלך הולכות ל-ONE · הוא שולח החוצה ומחזיר תשובות
      </Text>
      {/* composer */}
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: (insets.bottom || 8) + 8, paddingTop: 6, backgroundColor: t.bg }, RTL]}>
        <View style={[{ flex: 1, backgroundColor: t.panel, borderWidth: 1, borderColor: t.line, borderRadius: 22, paddingHorizontal: 8 }]}>
          <TextInput
            value={draft} onChangeText={setDraft} onSubmitEditing={send} returnKeyType="send"
            placeholder="דבר עם ה-ONE שלך…" placeholderTextColor={t.faint}
            style={[{ color: t.fg, fontSize: 15, paddingVertical: 10, paddingHorizontal: 6 }, RT]}
          />
        </View>
        <Pressable onPress={send} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: t.onAccent, fontSize: 19, fontWeight: '800' }}>←</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ───────────────────────── You ───────────────────────── */

const TIERS: { key: Tier; label: string }[] = [
  { key: 'open', label: 'פתוח' },
  { key: 'ask', label: 'שאל' },
  { key: 'private', label: 'פרטי' },
];

function YouTab({ t, insets, onExit }: { t: OneTokens; insets: { top: number }; onExit: () => void }) {
  const displayName = useOneStore((s) => s.displayName);
  const setDisplayName = useOneStore((s) => s.setDisplayName);
  const oneHandle = useOneStore((s) => s.oneHandle);
  const facts = useOneStore((s) => s.facts);
  const setFactTier = useOneStore((s) => s.setFactTier);
  const setFactValue = useOneStore((s) => s.setFactValue);
  const resetAll = useOneStore((s) => s.resetAll);

  return (
    <ScrollView contentContainerStyle={{ paddingTop: (insets.top || 0) + 16, paddingHorizontal: 18, paddingBottom: 30 }}>
      <Text style={[{ fontSize: 22, fontWeight: '800', color: t.fg, marginBottom: 4 }, RT]}>אתה</Text>
      <Text style={[{ fontSize: 13.5, color: t.muted, marginBottom: 18 }, RT]}>מה ש-ONE יודע עליך — ומה מותר לו לחשוף כשהוא פונה בשמך.</Text>

      {/* identity card */}
      <View style={{ backgroundColor: t.panel, borderWidth: 1, borderColor: t.line, borderRadius: 16, padding: 16, marginBottom: 18 }}>
        <Text style={[{ fontSize: 11.5, letterSpacing: 1, color: t.faint, fontWeight: '700', marginBottom: 8 }, RT]}>הזהות של ה-ONE שלך</Text>
        <Text style={[{ fontSize: 15, color: t.accent, fontWeight: '700', marginBottom: 14 }, RT]}>{oneHandle}</Text>
        <Text style={[{ fontSize: 11.5, letterSpacing: 1, color: t.faint, fontWeight: '700', marginBottom: 6 }, RT]}>איך קוראים לך</Text>
        <TextInput
          value={displayName} onChangeText={setDisplayName}
          placeholder="השם שלך" placeholderTextColor={t.faint}
          style={[{ color: t.fg, fontSize: 16, backgroundColor: t.panel2, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 12 }, RT]}
        />
      </View>

      <Text style={[{ fontSize: 11.5, letterSpacing: 1, color: t.faint, fontWeight: '700', marginBottom: 10 }, RT]}>מה ONE יודע עליך</Text>
      <View style={{ gap: 10 }}>
        {facts.map((f) => (
          <View key={f.id} style={{ backgroundColor: t.panel, borderWidth: 1, borderColor: t.line, borderRadius: 14, padding: 13 }}>
            <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, RTL]}>
              <Text style={[{ fontSize: 14, fontWeight: '700', color: t.fg, width: 64 }, RT]}>{f.label}</Text>
              <TextInput
                value={f.value} onChangeText={(v) => setFactValue(f.id, v)}
                placeholder="—" placeholderTextColor={t.faint}
                style={[{ flex: 1, color: t.fg, fontSize: 15, backgroundColor: t.panel2, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 11 }, RT]}
              />
            </View>
            <View style={[{ flexDirection: 'row', gap: 6, marginTop: 10 }, RTL]}>
              {TIERS.map((tr) => {
                const on = f.tier === tr.key;
                return (
                  <Pressable key={tr.key} onPress={() => { haptic.tap?.(); setFactTier(f.id, tr.key); }}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9, backgroundColor: on ? t.accent : t.panel2, borderWidth: 1, borderColor: on ? t.accent : t.line }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: on ? t.onAccent : t.muted }}>{tr.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <Text style={[{ fontSize: 12, color: t.faint, marginTop: 14, lineHeight: 18 }, RT]}>
        🔓 פתוח = ONE חושף מיוזמתו · ❓ שאל = ONE מבקש ממך רשות לפני · 🔒 פרטי = לא יוצא לעולם.
      </Text>

      {/* the way out — mirrors the entries in the Platform's and classic ONE's Settings */}
      <Text style={[{ fontSize: 11.5, letterSpacing: 1, color: t.faint, fontWeight: '700', marginTop: 26, marginBottom: 10 }, RT]}>מעבר לאפליקציה</Text>
      <View style={{ gap: 9 }}>
        {[
          { label: 'ONE01 Platform', go: () => useMvpStore.getState().setHomeMode('platform') },
          { label: 'ONE הקלאסי', go: onExit },
        ].map((x) => (
          <Pressable key={x.label} accessibilityRole="button" onPress={() => { haptic.tap(); x.go(); }}
            style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: t.panel, borderWidth: 1, borderColor: t.line, borderRadius: 14, padding: 14 }, RTL]}>
            <Text style={[{ fontSize: 15, fontWeight: '700', color: t.fg }, RT]}>{x.label}</Text>
            <Text style={{ fontSize: 16, color: t.faint }}>‹</Text>
          </Pressable>
        ))}
      </View>

      <Pressable onPress={resetAll} style={{ marginTop: 24, alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10, borderWidth: 1, borderColor: t.line }}>
        <Text style={{ color: t.faint, fontSize: 13, fontWeight: '700' }}>אפס הכל (דמו)</Text>
      </Pressable>
    </ScrollView>
  );
}
