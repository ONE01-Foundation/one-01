/**
 * OneChat — talking to ONE. ONE does not answer from itself: it finds the representatives listed in the
 * field, asks all of them the same thing, and shows what each one answered, with the way to book.
 * When nobody is there yet, it offers to post the want to the network. Voice is the browser's own
 * speech recognition; where there is none, ONE says so.
 */
import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { rep, repLink } from '../../services/rep';
import { CATEGORIES, net } from '../../services/net';
import { money } from '../../services/shop';
import { isWeb, rtlProps, rtlStyle, T, useFace } from '../now/ui';
import { Face } from './kit';
import { catName, keep, local, type NetRep } from './NetScreen';
import { Big, Icon, O, Orb, shadow } from './look';

/* ───────── which field is this about ───────── */

const WORDS: [string, RegExp][] = [
  ['beauty', /תספורת|ספר|מספרה|זקן|ציפורניים|לק|גבות|ריסים|איפור|קוסמטיק|שיער|החלקה|צבע לשיער|מניקור|פדיקור/],
  ['fitness', /כושר|אימון|מאמן|פילאטיס|יוגה|חדר כושר|ריצה|ספינינג|קרוספיט/],
  ['learn', /שיעור|מורה|לימוד|נהיגה|טסט|מתמטיקה|אנגלית|בגרות|קורס|חוג|פסנתר|גיטרה/],
  ['health', /רופא|טיפול|פיזיו|עיסוי|נטורופת|דיאטנ|פסיכו|שיניים|קלינאי|רפלקס|דיקור|בריאות/],
  ['food', /אוכל|פיצה|המבורגר|שווארמה|סושי|קפה|מסעדה|ארוחה|צהריים|קייטרינג|עוגה|משלוח אוכל|פלאפל|מאפה/],
  ['home', /אינסטלטור|חשמלאי|שיפוץ|צבעי|מזגן|ניקיון|הובלה|מנעולן|נגר|גינון|הדברה|בית/],
  ['auto', /רכב|מוסך|צמיג|טיפול לרכב|פנצ'ר|שטיפת רכב|מונית|גרר/],
  ['digital', /אתר|עיצוב|לוגו|שיווק|דיגיטל|צילום|וידאו|סושיאל/],
  ['law', /עורך דין|עו"ד|רואה חשבון|הנהלת חשבונות|משכנתא|ביטוח|מס|חוזה/],
];
export const guess = (text: string) => WORDS.find(([, re]) => re.test(text))?.[0] ?? null;

const SUGGEST = ['לקבוע תספורת השבוע', 'פיצה במשלוח הערב', 'שיעור נהיגה ניסיון', 'אימון אישי בבוקר', 'חשמלאי לתיקון קטן'];

/* ───────── what is said ───────── */

interface Answer { slug: string; name: string; accent: string; web: boolean; host: string | null; area: string; text: string; known: boolean; price: number | null; what: string | null; go: string | null; mode: string | null }
type Msg =
  | { id: string; who: 'me'; text: string }
  | { id: string; who: 'one'; text: string }
  | { id: string; who: 'pick'; text: string; asked: string }
  | { id: string; who: 'answers'; asked: string; cat: string; list: Answer[] | null; total: number }
  | { id: string; who: 'post'; asked: string; cat: string; done?: boolean };

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Ask each listed representative in the field, like a customer would, and gather what they said. */
async function askAll(text: string, reps: NetRep[]): Promise<Answer[]> {
  const out = await Promise.all(reps.map(async (r): Promise<Answer> => {
    const k = `one_rep_${r.slug}`;
    let token: string | undefined;
    if (isWeb) try { token = localStorage.getItem(k) ?? undefined; } catch { /* fine */ }
    const base = { slug: r.slug, name: r.name, accent: r.accent, web: r.web, host: r.host, area: r.area };
    try {
      const d = await rep<{ token: string; reply: string; known?: boolean; mode?: string | null; priced?: { id: number; name: string; price: number | null }[]; want?: { items: { id: number }[]; day?: string; time?: string } | null; sources?: unknown[] }>({ action: 'say', slug: r.slug, token, text });
      if (isWeb) try { localStorage.setItem(k, d.token); } catch { /* fine */ }
      const priced = (d.priced ?? []).filter((x) => x.price !== null);
      const known = d.known !== false && !(r.web && !(d.sources ?? []).length);
      const ids = d.want?.items.length ? d.want.items.map((x) => x.id) : priced.slice(0, 1).map((x) => x.id);
      const go = d.mode && ids.length ? `${repLink(r.slug)}&go=${ids.join(',')}${d.want?.day ? `&day=${d.want.day}` : ''}${d.want?.time ? `&time=${d.want.time}` : ''}` : null;
      return { ...base, text: d.reply, known, price: known && priced.length ? priced[0].price : null, what: priced[0]?.name ?? null, go, mode: d.mode ?? null };
    } catch (e) {
      return { ...base, text: said(e), known: false, price: null, what: null, go: null, mode: null };
    }
  }));
  // what they know first, and among those the lower price
  return out.sort((a, b) => Number(b.known) - Number(a.known) || (a.price === null ? 1 : 0) - (b.price === null ? 1 : 0) || (a.price ?? 0) - (b.price ?? 0));
}

function AnswerCard({ m }: { m: Extract<Msg, { who: 'answers' }> }) {
  if (!m.list) return <Thinking text={m.total === 0 ? 'בודק מי בתחום…' : m.total === 1 ? 'שואל עסק אחד…' : `שואל ${m.total} עסקים…`} />;
  const known = m.list.filter((a) => a.known);
  const prices = known.filter((a) => a.price !== null);
  const sum = [known.length ? (known.length === 1 ? 'תשובה אחת' : `${known.length} תשובות`) : 'אף אחד לא ענה בוודאות',
    prices.length > 1 && prices[0].price !== prices[prices.length - 1].price ? `מ-${money(prices[0].price ?? 0)} עד ${money(prices[prices.length - 1].price ?? 0)}` : ''].filter(Boolean).join(' · ');
  return (
    <View style={{ gap: 10 }}>
      <T style={{ color: O.ink, fontSize: 18, lineHeight: 27 }}>שאלתי {m.list.length === 1 ? 'עסק אחד' : `${m.list.length} עסקים`} ב{catName(m.cat)}. {sum}.</T>
      {m.list.map((a) => (
        <View key={a.slug} style={{ backgroundColor: O.card, borderRadius: 22, padding: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Face color={a.accent} size={36} />
            <View style={{ flex: 1 }}>
              <T w="600" numberOfLines={1} style={{ color: O.ink, fontSize: 17 }}>{a.name}</T>
              <T numberOfLines={1} style={{ color: O.soft, fontSize: 14, lineHeight: 19 }}>{[a.area, a.web ? `לא רשמי, לפי ${a.host}` : ''].filter(Boolean).join(' · ')}</T>
            </View>
            {a.price !== null && <T w="600" style={{ color: O.ink, fontSize: 17 }}>{money(a.price)}</T>}
          </View>
          <T style={{ color: a.known ? O.ink : O.soft, fontSize: 16, lineHeight: 24 }}>{a.text}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {a.go && <Chip dark label={a.mode === 'service' ? 'לקבוע תור' : 'להזמין'} onPress={() => { void Linking.openURL(a.go ?? ''); }} />}
            <Chip label="להמשיך איתו" onPress={() => { void Linking.openURL(repLink(a.slug)); }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Chip({ label, onPress, dark }: { label: string; onPress: () => void; dark?: boolean }) {
  return (
    <Pressable onPress={() => { haptic.select(); onPress(); }} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 42, paddingHorizontal: 16, borderRadius: 21, justifyContent: 'center', backgroundColor: dark ? O.ink : O.card, borderWidth: dark ? 0 : 1, borderColor: O.line, opacity: pressed ? 0.75 : 1 })}>
      <T w="500" style={{ color: dark ? '#fff' : O.ink, fontSize: 16, lineHeight: 22 }}>{label}</T>
    </Pressable>
  );
}

const Thinking = ({ text = 'חושב…' }: { text?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite">
    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: O.ink }} />
    <T style={{ color: O.soft, fontSize: 18 }}>{text}</T>
  </View>
);

/* ───────── voice ───────── */

interface Rec { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } } }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }
const Speech = (): (new () => Rec) | null => (isWeb ? ((globalThis as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (globalThis as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition ?? null) : null);
export const canListen = () => !!Speech();

/** Listens until stopped; `text` grows as the words come. */
function useListen(onEnd?: (t: string) => void) {
  const [text, setText] = useState('');
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = useRef<Rec | null>(null);
  const got = useRef('');
  const start = () => {
    const S = Speech();
    if (!S) { setErr('הדפדפן הזה לא יודע להקשיב. אפשר לכתוב.'); return; }
    const x = new S();
    x.lang = 'he-IL'; x.interimResults = true; x.continuous = true;
    got.current = ''; setText(''); setErr(null);
    x.onresult = (e) => {
      let fin = '', mid = '';
      for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (mid += e.results[i][0].transcript));
      got.current = `${fin}${mid}`.trim(); setText(got.current);
    };
    x.onerror = (e) => setErr(e.error === 'not-allowed' ? 'אין גישה למיקרופון. אפשר לאשר בהגדרות האתר בדפדפן.' : e.error === 'no-speech' ? 'לא שמעתי. אפשר לנסות שוב.' : 'ההקלטה נעצרה.');
    x.onend = () => { setOn(false); r.current = null; onEnd?.(got.current); };
    r.current = x; setOn(true);
    try { x.start(); } catch { setOn(false); }
  };
  const stop = () => r.current?.stop();
  useEffect(() => () => r.current?.stop(), []);
  return { text, on, err, start, stop, setText };
}

/* ───────── the conversation ───────── */

export function OneChat({ start, onClose, onAdd, onWant }: { start: 'chat' | 'voice' | 'call'; onClose: () => void; onAdd: () => void; onWant: (text: string, cat: string) => void }) {
  const insets = useSafeAreaInsets();
  const face = useFace('400');
  const [ghost, setGhost] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => local<Msg[]>('one_chat_v1', []).filter((m) => m.who !== 'answers' || m.list));
  const [v, setV] = useState('');
  const [mode, setMode] = useState(start);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const listen = useListen();
  useEffect(() => { if (!ghost) keep('one_chat_v1', msgs.slice(-40)); }, [msgs, ghost]);
  useEffect(() => { if (mode === 'voice') listen.start(); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); }, [msgs]);

  const put = (m: Msg) => setMsgs((x) => [...x, m]);
  const patch = (id: string, p: Partial<Msg>) => setMsgs((x) => x.map((m) => (m.id === id ? ({ ...m, ...p } as Msg) : m)));

  const ask = async (text: string, cat: string) => {
    const id = uid();
    put({ id, who: 'answers', asked: text, cat, list: null, total: 0 });
    try {
      const { reps } = await net<{ reps: NetRep[] }>({ action: 'list', category: cat });
      const there = reps.slice(0, 6);
      if (!there.length) {
        setMsgs((x) => x.filter((m) => m.id !== id));
        put({ id: uid(), who: 'one', text: `עוד אין ברשת נציגים ב${catName(cat)}. אפשר לפרסם את זה כרצון, בלי שם ובלי טלפון, והעסקים בתחום יראו ויציעו.` });
        put({ id: uid(), who: 'post', asked: text, cat });
        return;
      }
      patch(id, { total: there.length });
      const list = await askAll(text, there);
      patch(id, { list });
      haptic.success();
    } catch (e) {
      setMsgs((x) => x.filter((m) => m.id !== id));
      put({ id: uid(), who: 'one', text: `לא הצלחתי לשאול עכשיו: ${said(e)}` });
    }
  };

  const send = (raw = v) => {
    const text = raw.trim();
    if (text.length < 2) return;
    haptic.press(); setV(''); listen.setText('');
    put({ id: uid(), who: 'me', text });
    const cat = guess(text);
    if (cat) void ask(text, cat);
    else put({ id: uid(), who: 'pick', text: 'באיזה תחום לחפש?', asked: text });
  };

  const empty = msgs.length === 0;
  const Top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: insets.top + 12 }}>
      <Pressable onPress={() => { haptic.select(); setGhost(!ghost); if (!ghost) { setMsgs([]); keep('one_chat_v1', []); } }} accessibilityRole="switch" accessibilityState={{ checked: ghost }} accessibilityLabel="שיחה זמנית, לא נשמרת" hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="ghost" size={30} color={ghost ? O.ink : O.faint} />
      </Pressable>
      {ghost && <T style={{ color: O.soft, fontSize: 15 }}>שיחה זמנית: לא נשמרת</T>}
      <Pressable onPress={() => { listen.stop(); onClose(); }} accessibilityRole="button" accessibilityLabel="לסגור את השיחה" hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="down" size={28} color={O.faint} />
      </Pressable>
    </View>
  );

  if (mode === 'voice' || mode === 'call') {
    const call = mode === 'call';
    return (
      <View {...rtlProps} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 60, backgroundColor: O.ground }}>
        {Top}
        <View style={{ flex: 1, paddingHorizontal: 26, paddingTop: 30, gap: 24, alignItems: call ? 'center' : 'stretch' }}>
          {call && <Orb size={110} ring={listen.on ? O.mint : undefined} />}
          <T w="600" style={{ color: listen.text ? O.ink : O.soft, fontSize: 26, lineHeight: 36, textAlign: call ? 'center' : undefined }}>
            {listen.text || (listen.on ? 'אני מקשיב…' : call ? 'במה אני יכול לעזור?' : ' ')}
          </T>
          {!!listen.err && <T style={{ color: O.red, fontSize: 16 }}>{listen.err}</T>}
        </View>
        {call ? (
          <View style={{ marginHorizontal: 20, marginBottom: insets.bottom + 20, backgroundColor: O.card, borderRadius: 40, padding: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', ...shadow }}>
            <Pressable onPress={() => { listen.stop(); setMode('chat'); onAdd(); }} accessibilityRole="button" accessibilityLabel="הוספה" style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={26} /></Pressable>
            <Pressable onPress={() => { if (listen.text) { listen.stop(); setMode('chat'); send(listen.text); } }} accessibilityRole="button" accessibilityLabel="לשלוח את מה שנאמר" style={{ width: 66, height: 66, borderRadius: 33, backgroundColor: O.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={26} color="#fff" /></Pressable>
            <Pressable onPress={() => (listen.on ? listen.stop() : listen.start())} accessibilityRole="button" accessibilityLabel={listen.on ? 'להשתיק' : 'להקשיב'} style={{ width: 66, height: 66, borderRadius: 33, backgroundColor: listen.on ? '#EDECE8' : O.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={26} color={listen.on ? O.soft : '#fff'} /></Pressable>
            <Pressable onPress={() => { listen.stop(); setMode('chat'); }} accessibilityRole="button" accessibilityLabel="לסיים" style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: O.red, alignItems: 'center', justifyContent: 'center' }}><Icon name="hang" size={30} color="#fff" /></Pressable>
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: 22, paddingBottom: insets.bottom + 30 }}>
            <Big light label="שלח" disabled={!listen.text} style={{ minWidth: 220 }} onPress={() => { const t = listen.text; listen.stop(); setMode('chat'); send(t); }} />
            <Pressable onPress={() => (listen.on ? listen.stop() : listen.start())} accessibilityRole="button" accessibilityLabel={listen.on ? 'לעצור' : 'להקליט שוב'}>
              <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: O.ink, borderWidth: 5, borderColor: listen.on ? O.mint : O.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={34} color="#fff" /></View>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  return (
    <View {...rtlProps} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 60, backgroundColor: O.ground }}>
      {Top}
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 24, gap: 18, flexGrow: 1 }}>
        <View style={{ alignItems: 'center', gap: 16, paddingTop: empty ? 40 : 0 }}>
          <Orb size={empty ? 110 : 76} />
          {empty && <T w="600" style={{ color: O.ink, fontSize: 25, lineHeight: 34, textAlign: 'center' }}>במה אני יכול לעזור?</T>}
          {empty && <T style={{ color: O.soft, fontSize: 16, lineHeight: 23, textAlign: 'center', maxWidth: 420 }}>אני שואל את כל הנציגים בתחום ביחד, ומביא מה כל אחד ענה. רק ממה שהעסק אישר.</T>}
        </View>
        {msgs.map((m) => m.who === 'me' ? (
          <View key={m.id} style={{ alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: O.card, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 14 }}>
            <T w="500" style={{ color: O.ink, fontSize: 18, lineHeight: 26 }}>{m.text}</T>
          </View>
        ) : m.who === 'one' ? (
          <T key={m.id} style={{ color: O.ink, fontSize: 18, lineHeight: 27 }}>{m.text}</T>
        ) : m.who === 'pick' ? (
          <View key={m.id} style={{ gap: 10 }}>
            <T style={{ color: O.ink, fontSize: 18, lineHeight: 27 }}>{m.text}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATEGORIES.map(([k, label]) => <Chip key={k} label={label} onPress={() => { setMsgs((x) => x.filter((y) => y.id !== m.id)); void ask(m.asked, k); }} />)}
            </View>
          </View>
        ) : m.who === 'post' ? (
          <View key={m.id} style={{ flexDirection: 'row', gap: 8 }}>
            <Chip dark label="לפרסם כרצון" onPress={() => onWant(m.asked, m.cat)} />
          </View>
        ) : <AnswerCard key={m.id} m={m} />)}
      </ScrollView>
      <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: insets.bottom + 14, gap: 12 }}>
        {empty && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 4 }}>
            {SUGGEST.map((s) => <Chip key={s} label={s} onPress={() => send(s)} />)}
          </ScrollView>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: O.card, borderRadius: 36, paddingVertical: 8, paddingHorizontal: 10, gap: 6, ...shadow }}>
          <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel="הוספה" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={26} /></Pressable>
          <TextInput {...rtlProps} value={v} onChangeText={setV} onSubmitEditing={() => send()} placeholder="לבקש משהו…" placeholderTextColor={O.faint} accessibilityLabel="מה לבקש" returnKeyType="send" blurOnSubmit={false}
            style={[{ flex: 1, minWidth: 0, fontSize: 18, color: O.ink, minHeight: 48, paddingHorizontal: 6 }, face, rtlStyle, isWeb ? ({ outlineStyle: 'none' } as object) : null]} />
          <Pressable onPress={() => (v.trim() ? send() : canListen() ? setMode('call') : put({ id: uid(), who: 'one', text: 'הדפדפן הזה לא יודע להקשיב. אפשר לכתוב, ואני שואל.' }))} accessibilityRole="button" accessibilityLabel={v.trim() ? 'לשלוח' : 'לדבר בקול'}
            style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: O.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={v.trim() ? 'send' : 'phone'} size={26} color="#fff" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
