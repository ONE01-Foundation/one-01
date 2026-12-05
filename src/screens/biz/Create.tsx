/**
 * Create — a new representative, made in a short talk with ONE: for whom, the name, what the business does,
 * the price list, the hours, the address and WhatsApp. Then it is built, the price list is checked together,
 * and the management code is kept. The work itself is Minute's `launch`.
 */
import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { pickShot } from '../../utils/pickShot';
import { repLink } from '../../services/rep';
import { readHours, shop } from '../../services/shop';
import { useBizStore } from '../../stores/bizStore';
import { isWeb, rtlProps, rtlStyle, T, useFace } from '../now/ui';
import { Check, type Found } from './Catalog';
import { Oops } from './kit';
import { Done, drawPictures, KIND_LIST, launch, said, type Kind, type Made, type Who } from './Minute';
import { Icon, O, Orb, shadow } from './look';
import { UPDATE } from './Welcome';

type Step = 'who' | 'name' | 'kind' | 'menu' | 'h0' | 'h1' | 'h2' | 'address' | 'phone' | 'sure' | 'build' | 'check' | 'done';
interface Line { id: number; me: boolean; text: string }

const ASK: Record<Exclude<Step, 'build' | 'check' | 'done'>, (n: string) => string> = {
  who: () => 'שלום, אני ONE. אני אבנה לך נציג שעונה ללקוחות רק ממה שאישרת, קובע תורים ומקבל הזמנות, גם כשסגור. בשביל מי?',
  name: () => 'איך קוראים לעסק?',
  kind: (n) => `מה ${n} עושה?`,
  menu: () => 'יש מחירון או תפריט? צילום ברור של השלט, הדף או המסך מספיק. אני קורא כל צילום פעמיים, ובודקים ביחד לפני ששומרים.',
  h0: () => 'מתי פתוחים בימים ראשון עד חמישי? לדוגמה 9-19, או 9-13, 16-20.',
  h1: () => 'ובשישי?',
  h2: () => 'ובשבת?',
  address: () => 'מה הכתובת? לא חובה.',
  phone: () => 'לאיזה וואטסאפ לשלוח לך לקוחות שרוצים להתקדם?',
  sure: () => 'רק לוודא: זה העסק שלך, או שמותר לך לפעול בשמו, והפרטים נכונים?',
};
const EXAMPLE = 'barber-example';

export function Create({ demo, onDone, onOpen, onSite }: { demo: boolean; onDone: () => void; onOpen: (slug: string) => void; onSite: () => void }) {
  const insets = useSafeAreaInsets();
  const face = useFace('400');
  const add = useBizStore((s) => s.add);
  const [step, setStep] = useState<Step>('who');
  const [lines, setLines] = useState<Line[]>([{ id: 0, me: false, text: ASK.who('') }]);
  const [v, setV] = useState('');
  const [who, setWho] = useState<Who>(demo ? 'demo' : 'mine');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('barber');
  const [shots, setShots] = useState<string[][]>([]);
  const [hours, setHours] = useState(['', '', '']);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [made, setMade] = useState<Made | null>(null);
  const [list, setList] = useState<Found[] | null>(null);
  const [work, setWork] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const running = useRef(false);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); }, [lines, step, work]);

  const say = (text: string, me = false) => setLines((l) => [...l, { id: l.length, me, text }]);
  const next = (s: Step, n = name) => {
    setStep(s);
    if (s === 'sure' && who === 'demo') say(`אבנה הדגמה ל${n}: היא נראית ועונה כמו אמיתית, ובעל העסק לוקח אותה בקישור.`);
    else if (s in ASK) say(ASK[s as keyof typeof ASK](n));
  };
  const answer = (text: string, s: Step, n?: string) => { haptic.select(); say(text, true); setV(''); setTimeout(() => next(s, n), 260); };

  const build = async (sure: boolean) => {
    if (running.current) return; // a double tap must not make two businesses
    running.current = true;
    setStep('build'); setErr(null);
    try {
      const r = await launch({ who, sure, name, kind, address, phone, hours, shots }, made, setWork, add);
      setMade(r.made);
      useBizStore.getState().setSeen(UPDATE); // someone just starting needs no "what's new"
      if (r.list) { setList(r.list); setStep('check'); say(r.list.length ? `קראתי ${r.list.length} פריטים. כדאי לעבור עליהם: מה שמסומן יישמר.` : 'לא הצלחתי לקרוא פריטים מהצילום. אפשר לחזור ולצלם שוב, או להמשיך ולכתוב אחר כך.'); }
      else { haptic.success(); setStep('done'); }
    } catch (e) { haptic.warning(); setErr(said(e)); }
    setWork(null); running.current = false;
  };

  /* what can be answered now */
  const chips: [string, () => void][] =
    step === 'who' ? [
      ['לעסק שלי', () => { setWho('mine'); answer('לעסק שלי', 'name'); }],
      ['הדגמה לעסק של מישהו אחר', () => { setWho('demo'); answer('הדגמה לעסק של מישהו אחר', 'name'); }],
      ['יש לי אתר, לבנות ממנו', onSite],
      ['קודם לראות דוגמה', () => { void Linking.openURL(repLink(EXAMPLE)); }],
    ]
    : step === 'kind' ? KIND_LIST.map((k) => [k.label, () => { setKind(k.v); answer(k.label, 'menu'); }])
      : step === 'menu' ? [
        [shots.length ? 'עוד תמונה' : 'לצלם או לצרף', () => {
          pickShot().then((x) => { if (x) { haptic.success(); setShots((s) => [...s, x]); say(shots.length ? `עוד תמונה (${shots.length + 1})` : 'צילום של המחירון', true); say(shots.length >= 3 ? 'זה המקסימום. ממשיכים.' : 'קיבלתי. עוד תמונה, או שזהו?'); if (shots.length >= 3) next('h0'); } }).catch((e: unknown) => setErr(said(e)));
        }],
        ...(shots.length ? [['זהו', () => answer('זהו', 'h0')] as [string, () => void]] : [['בלי, אכתוב מחירים אחר כך', () => answer('בלי מחירון בינתיים', 'h0')] as [string, () => void]]),
      ]
        : step === 'h1' || step === 'h2' || step === 'h0' ? [['סגור', () => { const i = Number(step[1]); setHours((h) => h.map((x, n) => (n === i ? '' : x))); answer('סגור', step === 'h0' ? 'h1' : step === 'h1' ? 'h2' : 'address'); }]]
          : step === 'address' ? [['לדלג', () => answer('בלי כתובת', who === 'mine' ? 'phone' : 'sure')]]
            : step === 'phone' ? [['אחר כך', () => answer('אחר כך', 'sure')]]
              : step === 'sure' ? (who === 'mine'
                ? [['כן, והפרטים נכונים', () => { say('כן, והפרטים נכונים', true); void build(true); }], ['לא בדיוק', () => { say('לא בדיוק', true); setWho('demo'); say('אז אבנה הדגמה: היא נראית ועונה כמו אמיתית, ובעל העסק לוקח אותה בקישור. בונה?'); }]]
                : [['לבנות', () => { say('לבנות', true); void build(false); }]])
                : [];

  const typed = step === 'name' || step === 'h0' || step === 'h1' || step === 'h2' || step === 'address' || step === 'phone';
  const send = () => {
    const t = v.trim();
    if (!t) return;
    if (step === 'name') { if (t.length < 2) return; setName(t); answer(t, 'kind', t); return; }
    if (step === 'h0' || step === 'h1' || step === 'h2') {
      if (readHours(t) === null) { say(t, true); setV(''); say('לא הבנתי את השעות. לדוגמה 9-19, או 9-13, 16-20.'); return; }
      const i = Number(step[1]);
      setHours((h) => h.map((x, n) => (n === i ? t : x)));
      answer(t, step === 'h0' ? 'h1' : step === 'h1' ? 'h2' : 'address');
      return;
    }
    if (step === 'address') { setAddress(t); answer(t, who === 'mine' ? 'phone' : 'sure'); return; }
    if (step === 'phone') { setPhone(t); answer(t, 'sure'); }
  };

  return (
    <View {...rtlProps} style={{ flex: 1, backgroundColor: O.ground }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: insets.top + 12 }}>
        <View style={{ width: 44 }} />
        <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel="חזרה" hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="down" size={28} color={O.faint} />
        </Pressable>
      </View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 24, gap: 16 }}>
        <View style={{ alignItems: 'center', paddingVertical: 10 }}><Orb size={step === 'who' ? 110 : 72} /></View>
        {step !== 'done' && lines.map((l) => l.me ? (
          <View key={l.id} style={{ alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: O.card, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12 }}>
            <T w="500" style={{ color: O.ink, fontSize: 18, lineHeight: 26 }}>{l.text}</T>
          </View>
        ) : <T key={l.id} w={l.id === 0 ? '600' : '400'} style={{ color: O.ink, fontSize: l.id === 0 ? 23 : 19, lineHeight: l.id === 0 ? 33 : 28 }}>{l.text}</T>)}
        {!!work && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite">
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: O.ink }} />
            <T style={{ color: O.soft, fontSize: 18 }}>{work}</T>
          </View>
        )}
        <Oops text={err} />
        {!!err && step === 'build' && <Chips list={[['לנסות שוב', () => { void build(who === 'mine'); }]]} />}
        {step === 'check' && made && list && (
          <Check list={list} setList={setList} busy={!!work} onBack={() => { setList(null); setShots([]); setStep('menu'); say('אפשר לצלם שוב.'); }}
            onSave={(on) => {
              setWork('שומר…');
              void shop({ action: 'items', slug: made.me.slug, key: made.me.key, items: on })
                .then(() => { haptic.success(); setStep('done'); setDrawing(true); void drawPictures(made.me).finally(() => setDrawing(false)); })
                .catch((e: unknown) => setErr(said(e))).finally(() => setWork(null));
            }} />
        )}
        {step === 'done' && made && <Done made={made} photo={shots.length > 0} drawing={drawing} onOpen={onOpen} />}
      </ScrollView>
      {step !== 'build' && step !== 'check' && step !== 'done' && (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: insets.bottom + 14, gap: 12 }}>
          {chips.length > 0 && <Chips list={chips} />}
          {typed && (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: O.card, borderRadius: 36, paddingVertical: 8, paddingHorizontal: 10, gap: 6, ...shadow }}>
              <TextInput {...rtlProps} value={v} onChangeText={setV} onSubmitEditing={send} autoFocus={isWeb} blurOnSubmit={false} returnKeyType="send"
                keyboardType={step === 'phone' ? 'phone-pad' : 'default'} placeholder={step === 'name' ? 'שם העסק' : step === 'phone' ? '050-1234567' : step === 'address' ? 'רחוב, מספר, עיר' : '9-19'}
                placeholderTextColor={O.faint} accessibilityLabel={ASK[step as keyof typeof ASK](name)} maxLength={step === 'name' ? 80 : 120}
                style={[{ flex: 1, minWidth: 0, fontSize: 18, color: O.ink, minHeight: 48, paddingHorizontal: 10 }, face, rtlStyle, isWeb ? ({ outlineStyle: 'none' } as object) : null]} />
              <Pressable onPress={send} disabled={!v.trim()} accessibilityRole="button" accessibilityLabel="לשלוח"
                style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: O.ink, alignItems: 'center', justifyContent: 'center', opacity: v.trim() ? 1 : 0.35 }}>
                <Icon name="send" size={24} color="#fff" />
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function Chips({ list }: { list: [string, () => void][] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.map(([label, go]) => (
        <Pressable key={label} onPress={go} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 46, paddingHorizontal: 18, borderRadius: 23, justifyContent: 'center', backgroundColor: O.card, borderWidth: 1, borderColor: O.line, opacity: pressed ? 0.75 : 1 })}>
          <T w="500" style={{ color: O.ink, fontSize: 17, lineHeight: 23 }}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}
