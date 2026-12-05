/** Catalog — what the business sells: services with a calendar, or products and food with a basket. */
import React, { useState } from 'react';
import { Image, Linking, Pressable, TextInput, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { pickPicture, pickShot } from '../../utils/pickShot';
import { call, isArt, repLink, type RepProfile } from '../../services/rep';
import { agorot, money, readChoices, readHours, shop, STARTERS, writeChoices, writeHours, type ItemOption, type ShopBoard, type ShopItem, type ShopMode, type ShopRules, type ShopStaff } from '../../services/shop';
import type { ManagedRep } from '../../stores/bizStore';
import { T, useFace } from '../now/ui';
import { Action, B, Choice, Field, H, Oops, Panel, Small, Tick } from './kit';

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));
export type Draft = Omit<ShopItem, 'id' | 'photo'> & { id?: number; photo?: string | null };
export type Found = Draft & { take: boolean };
/** The title of a list isn't a category in it. */
export const found = (items: Draft[]): Found[] => items.map((x) => ({ ...x, section: /^(ה?מחירון|ה?תפריט|מחירים|שירותים|menu|price list|prices)$/i.test(x.section.trim()) ? '' : x.section, take: true }));
interface Props { p: RepProfile; me: ManagedRep; board: ShopBoard; load: () => Promise<void> }

export function Catalog({ p, me, board, load }: Props) {
  const { mode } = board;
  const [open, setOpen] = useState<number | 'new' | null>(null);
  const [view, setView] = useState<'items' | 'rules' | 'import'>('items');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [later, setLater] = useState(0);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await job(); haptic.success(); await load(); } catch (e) { haptic.warning(); setErr(said(e)); }
    setBusy(false);
  };
  /** Pictures come a few at a time; each round shows up as soon as it's ready. */
  const fill = () => run(async () => {
    setLeft(board.items.filter((x) => x.state !== 'off' && !x.photo).length);
    try {
      for (let i = 0; i < 12; i++) {
        const r = await call<{ done: number; left: number; waiting: number }>('studio', { action: 'fill', slug: me.slug, key: me.key });
        setLeft(r.left); setLater(r.waiting);
        await load();
        if (r.left === 0 || r.done === 0) break;
      }
    } finally { setLeft(null); }
  });
  if (!mode) { // choosing assumes no opening hours: customers would believe them
    return (
      <View style={{ gap: 12 }}>
        <H size={20}>איך לקוחות קונים ממך?</H>
        <Small>אחרי הבחירה אפשר לקבוע או להזמין מתוך השיחה, עם המחירים והשעות שלך.</Small>
        {([['service', 'נותני שירות', 'ספרים, מטפלים, קוסמטיקה, מורים, מוסכים. שירותים עם מחיר ומשך, ויומן תורים.'], ['shop', 'חנות או אוכל', 'פיצריות, בתי קפה, בגדים, מתנות. תפריט או מוצרים, עגלה, איסוף ומשלוח.']] as const).map(([m, t, d]) => (
          <Pressable key={m} accessibilityRole="button" disabled={busy} onPress={() => { void run(() => shop({ action: 'setup', slug: me.slug, key: me.key, mode: m, shop: board.shop })); }}>
            <Panel style={{ gap: 4, borderWidth: 1, borderColor: B.line }}><H size={18}>{t}</H><Small>{d}</Small></Panel>
          </Pressable>
        ))}
        <Oops text={err} />
      </View>
    );
  }
  const words = mode === 'service' ? 'שירות' : 'פריט';
  const bare = board.items.filter((x) => x.state !== 'off' && !x.photo).length;
  const unpriced = board.items.filter((x) => x.state === 'off' && x.price === null).length;
  const groups = [...new Set(board.items.map((x) => x.section))];
  const put = (d: Draft) => run(async () => { await shop({ action: 'item', slug: me.slug, key: me.key, item: d }); setOpen(null); });
  return (
    <View style={{ gap: 12 }}>
      <Choice value={view} onChange={setView} options={[{ v: 'items', label: mode === 'service' ? 'שירותים' : 'פריטים' }, { v: 'rules', label: 'שעות וכללים' }, { v: 'import', label: 'לייבא' }]} />
      {view !== 'rules' && <Oops text={err} />}
      {view === 'rules' ? <Rules key={JSON.stringify(board.shop)} mode={mode} rules={board.shop} items={board.items} me={me} run={run} busy={busy} err={err} />
        : view === 'import' ? <Import mode={mode} me={me} run={run} busy={busy} onDone={() => setView('items')} />
          : (
            <>
              {Object.keys(board.shop.hours).length === 0 && (
                <Panel style={{ gap: 8, borderWidth: 1, borderColor: '#EBCF8E' }}>
                  <T w="500" style={{ color: B.amber, fontSize: 16 }}>{mode === 'service' ? 'חסרות שעות פתיחה, ובלעדיהן אי אפשר לקבוע תור' : 'חסרות שעות פתיחה, ובלעדיהן אי אפשר להזמין'}</T>
                  <Action kind="side" label="לכתוב שעות" onPress={() => setView('rules')} style={{ alignSelf: 'flex-start' }} />
                </Panel>
              )}
              {board.items.length === 0 && (
                <Panel style={{ gap: 10 }}>
                  <H size={18}>להתחיל מהר</H>
                  <Small>שמות מוכנים בלי מחירים. כל {words} מופיע ללקוחות רק אחרי שכותבים לו מחיר.</Small>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {STARTERS[mode].map((s) => (
                      <Action key={s.label} kind="side" label={s.label} disabled={busy} onPress={() => { void run(() => shop({ action: 'items', slug: me.slug, key: me.key, items: s.items.map(([section, name, minutes]) => ({ section, name, minutes, price: null, state: 'off' })) })); }} />
                    ))}
                  </View>
                </Panel>
              )}
              {unpriced > 0 && <Panel style={{ borderWidth: 1, borderColor: '#EBCF8E' }}><T w="500" style={{ color: B.amber, fontSize: 16 }}>{unpriced === 1 ? 'פריט אחד מחכה למחיר ולא מוצג' : `${unpriced} פריטים מחכים למחיר ולא מוצגים`}</T></Panel>}
              {bare > 0 && (
                <Panel style={{ gap: 10 }}>
                  <H size={18}>{bare === 1 ? `${words} אחד בלי תמונה` : `${bare} ${mode === 'service' ? 'שירותים' : 'פריטים'} בלי תמונה`}</H>
                  <Small>ONE תשלים תמונות נקיות בסגנון אחיד. הן נוצרות ב-AI, והלקוחות רואים שהן להמחשה. תמונה אמיתית שלך תמיד עדיפה, ומחליפה אותן בלחיצה על ה{words}.</Small>
                  {later > 0 && left === null && <T w="500" style={{ color: B.amber, fontSize: 16 }}>{later === 1 ? 'תמונה אחת בהכנה' : `${later} תמונות בהכנה`}. הן יופיעו כאן לבד, אין צורך ללחוץ שוב.</T>}
                  <Action label={left !== null ? (left > 0 ? `מכין תמונות, נשארו ${left}…` : 'מכין תמונות…') : 'להשלים תמונות'} disabled={busy} onPress={() => { void fill(); }} style={{ alignSelf: 'flex-start' }} />
                </Panel>
              )}
              {groups.map((g) => (
                <View key={g} style={{ gap: 8 }}>
                  {!!g && <H size={17}>{g}</H>}
                  {board.items.filter((x) => x.section === g).map((x) => (open === x.id
                    ? <Edit key={x.id} mode={mode} me={me} from={x} busy={busy} onSave={put} onClose={() => setOpen(null)} run={run} />
                    : (
                      <Pressable key={x.id} accessibilityRole="button" onPress={() => { haptic.select(); setOpen(x.id); }}>
                        <Panel style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12 }}>
                          <View style={{ flex: 1 }}>
                            <T w="500" style={{ color: x.state === 'off' ? B.soft : B.ink }}>{x.name}</T>
                            <Small color={x.price === null && x.state === 'off' ? B.amber : B.soft}>{[x.price !== null ? money(x.price) : x.state === 'off' ? 'חסר מחיר' : 'המחיר בתיאום', x.minutes ? `${x.minutes} דק׳` : '', x.cap ? `שיעור קבוצתי · עד ${x.cap}` : '', x.options.length ? x.options.map((o) => o.name).join(', ') : '', x.state === 'out' ? 'אזל' : x.state === 'off' && x.price !== null ? 'מוסתר' : ''].filter(Boolean).join(' · ')}</Small>
                          </View>
                          {!!x.photo && <Image source={{ uri: x.photo }} style={{ width: 52, height: 52, borderRadius: 10, backgroundColor: B.ground }} />}
                        </Panel>
                      </Pressable>
                    )))}
                </View>
              ))}
              {open === 'new' ? <Edit mode={mode} me={me} busy={busy} onSave={put} onClose={() => setOpen(null)} run={run} />
                : <Action label={`להוסיף ${words}`} onPress={() => setOpen('new')} />}
              {board.items.some((x) => x.state !== 'off') && <Action kind="side" label="לראות כמו לקוח" onPress={() => { void Linking.openURL(`${repLink(p.slug)}&cat`); }} />}
            </>
          )}
    </View>
  );
}

function Edit({ mode, me, from, busy, onSave, onClose, run }: { mode: ShopMode; me: ManagedRep; from?: ShopItem; busy: boolean; onSave: (d: Draft) => void; onClose: () => void; run: (j: () => Promise<unknown>) => Promise<void> }) {
  const [d, setD] = useState<Draft>(from ?? { kind: mode === 'service' ? 'service' : 'product', section: '', name: '', about: '', price: null, minutes: mode === 'service' ? 30 : null, options: [], state: 'on' });
  const [price, setPrice] = useState(from && from.price !== null ? String(from.price / 100) : '');
  const [free, setFree] = useState(!!from && from.price === null && from.state !== 'off');
  const [opts, setOpts] = useState((from?.options ?? []).map((o) => ({ ...o, text: writeChoices(o) })));
  const [sure, setSure] = useState(false);
  // a group class: several people in the same hour, each with a place of their own
  const [group, setGroup] = useState(!!from?.cap);
  const [places, setPlaces] = useState(from?.cap ? String(from.cap) : '');
  const cap = Number(places.replace(/\D/g, '')) || 0;
  const set = (x: Partial<Draft>) => setD({ ...d, ...x });
  const amount = agorot(price);
  const setOpt = (i: number, x: Partial<ItemOption & { text: string }>) => setOpts(opts.map((o, n) => (n === i ? { ...o, ...x } : o)));
  const ready = d.name.trim() && (free || (amount !== undefined && amount !== null)) && (group ? cap >= 2 && cap <= 200 : opts.every((o) => o.name.trim() && o.text.trim()));
  const save = () => onSave({
    ...d, price: free ? null : amount ?? null,
    // it was hidden only because it had no price
    state: from && from.state === 'off' && from.price === null ? 'on' : d.state,
    cap: group ? cap : null,
    options: group ? [] : opts.map(({ text, ...o }) => { const choices = readChoices(text); return { ...o, choices, max: Math.min(o.max, choices.length) }; }),
  });
  return (
    <Panel style={{ gap: 12, borderWidth: 1, borderColor: B.green }}>
      <Field label="שם" value={d.name} onChangeText={(name) => set({ name })} maxLength={80} placeholder={mode === 'service' ? 'תספורת וזקן' : 'פיצה מרגריטה'} />
      <Field label="קטגוריה" value={d.section} onChangeText={(section) => set({ section })} maxLength={40} placeholder={mode === 'service' ? 'שיער' : 'פיצות'} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!free && <View style={{ flex: 1 }}><Field label="מחיר בשקלים" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="59.90" /></View>}
        {d.kind === 'service' && <View style={{ flex: 1 }}><Field label="משך בדקות" value={String(d.minutes ?? '')} onChangeText={(v) => set({ minutes: Number(v.replace(/\D/g, '')) || null })} keyboardType="number-pad" /></View>}
      </View>
      <Tick on={free} onChange={setFree} label="המחיר בתיאום" />
      <Field label="תיאור קצר (לא חובה)" value={d.about} onChangeText={(about) => set({ about })} multiline maxLength={300} style={{ minHeight: 64 }} />
      {d.kind === 'service' && <Tick on={group} onChange={setGroup} label="שיעור קבוצתי: כמה אנשים באותה שעה" />}
      {group && (
        <View style={{ gap: 6 }}>
          <Field label="כמה מקומות בכל מפגש" value={places} onChangeText={setPlaces} keyboardType="number-pad" placeholder="10" hint="בין 2 ל-200. אפשר לשנות לכל מפגש בנפרד." />
          <Small>את המפגשים פותחים בטאב יומן, עם ״שיעור קבוצתי חדש״. לקוחות רואים כמה מקומות נשארו ונרשמים למפגש, והמחיר הוא לאדם.</Small>
        </View>
      )}
      {!group && opts.map((o, i) => (
        <View key={i} style={{ gap: 8, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 10 }}>
          <Field label="בחירה" value={o.name} onChangeText={(name) => setOpt(i, { name })} maxLength={60} placeholder={mode === 'service' ? 'אורך שיער' : 'גודל'} />
          <Field label="אפשרויות, אחת בכל שורה" value={o.text} onChangeText={(text) => setOpt(i, { text })} multiline placeholder={'אישית\nמשפחתית +20'} hint="תוספת מחיר כותבים אחרי +" />
          <Choice value={o.max === 1 ? (o.min ? 'one' : 'maybe') : 'many'} onChange={(v) => setOpt(i, v === 'one' ? { min: 1, max: 1 } : v === 'maybe' ? { min: 0, max: 1 } : { min: 0, max: 10 })}
            options={[{ v: 'one', label: 'חובה לבחור אחת' }, { v: 'maybe', label: 'אפשר אחת' }, { v: 'many', label: 'אפשר כמה' }]} />
          <Action kind="text" label="להסיר את הבחירה" onPress={() => setOpts(opts.filter((_, n) => n !== i))} style={{ alignSelf: 'flex-start' }} />
        </View>
      ))}
      {!group && <Action kind="text" label="להוסיף בחירה (גודל, תוספות, צבע)" onPress={() => setOpts([...opts, { name: '', min: 1, max: 1, choices: [], text: '' }])} style={{ alignSelf: 'flex-start' }} />}
      {from && <Choice value={d.state} onChange={(state) => set({ state })} options={[{ v: 'on', label: 'מוצג' }, { v: 'out', label: 'אזל' }, { v: 'off', label: 'מוסתר' }]} />}
      {from && (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          {!!from.photo && <Image source={{ uri: from.photo }} style={{ width: 64, height: 64, borderRadius: 10 }} />}
          {isArt(from.photo) && <Small>להמחשה</Small>}
          <Action kind="side" label={isArt(from.photo) ? 'לשים תמונה שלי' : from.photo ? 'להחליף תמונה' : 'להוסיף תמונה'} disabled={busy} onPress={() => { void run(async () => { const image = await pickPicture('avatar'); if (image) await call('media', { action: 'set', slug: me.slug, key: me.key, kind: 'item', item: from.id, image }); }); }} />
          {!!from.photo && <Action kind="text" label="להסיר" disabled={busy} onPress={() => { void run(() => call('media', { action: 'clear', slug: me.slug, key: me.key, kind: 'item', item: from.id })); }} />}
        </View>
      )}
      {!from && <Small>תמונה אפשר להוסיף אחרי השמירה.</Small>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label={busy ? 'שומר…' : 'לשמור'} disabled={busy || !ready} onPress={save} />
        <Action kind="side" label="סגירה" onPress={onClose} />
        {from && <Action kind="text" label={sure ? 'למחוק? לחיצה נוספת' : 'למחוק'} disabled={busy} onPress={() => { if (sure) void run(() => shop({ action: 'drop', slug: me.slug, key: me.key, id: from.id })); else setSure(true); }} />}
      </View>
    </Panel>
  );
}

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
/** Questions to start from; the owner edits them. Not advice: what to ask is the business's own call. */
const HEALTH_STARTER = [
  'יש אלרגיה ידועה (לתרופות, לחומרים, לקוסמטיקה)?',
  'נלקחות תרופות באופן קבוע?',
  'יש מחלת עור, פצע או גירוי באזור הטיפול?',
  'יש היריון או הנקה?',
  'היה טיפול רפואי או אסתטי באזור הזה בחודש האחרון?',
  'יש מצב רפואי שחשוב לדעת עליו?',
];
/** "150, 250" → agorot, sorted, each 10-10,000 ₪. Null when one isn't a sum. */
const readSums = (v: string): number[] | null => {
  const parts = v.split(/[,\s]+/).filter(Boolean);
  const out = parts.map((x) => agorot(x));
  if (out.some((a) => a == null || a < 1000 || a > 1000000)) return null;
  return [...new Set(out as number[])].sort((a, b) => a - b);
};
/** A person while editing: their hours as written, and whether they differ from the business. */
interface Person { seat: number; name: string; not: number[]; own: boolean; hours: string[] }
const toPerson = (s: ShopStaff, rules: ShopRules): Person => ({ seat: s.seat, name: s.name, not: s.not, own: !!s.hours, hours: DAYS.map((_, i) => writeHours((s.hours ?? rules.hours)[i])) });
function Rules({ mode, rules, items, me, run, busy, err }: { mode: ShopMode; rules: ShopRules; items: ShopItem[]; me: ManagedRep; run: (j: () => Promise<unknown>) => Promise<void>; busy: boolean; err: string | null }) {
  const [r, setR] = useState(rules);
  const [hours, setHours] = useState(DAYS.map((_, i) => writeHours(rules.hours[i])));
  const [team, setTeam] = useState<Person[]>((rules.staff ?? []).map((s) => toPerson(s, rules)));
  const [fee, setFee] = useState(String(rules.fee / 100));
  const [min, setMin] = useState(String(rules.min / 100));
  const [deposit, setDeposit] = useState(rules.deposit ? String(rules.deposit / 100) : '');
  // the business's own health questions, one per line; and the sums a voucher can be bought for, in shekels
  const [askHealth, setAskHealth] = useState(!!rules.health?.q.length);
  const [questions, setQuestions] = useState((rules.health?.q ?? []).join('\n'));
  const [sums, setSums] = useState((rules.gifts?.amounts ?? []).map((a) => String(a / 100)).join(', '));
  const set = (x: Partial<ShopRules>) => setR({ ...r, ...x });
  const parsed = hours.map(readHours);
  const num = (v: string) => Number(v.replace(/\D/g, '')) || 0;
  const badLink = !!r.review && !/^https:\/\/[^\s<>"']{4,300}$/.test(r.review);
  const badPay = !!r.pay && !/^https:\/\/[^\s<>"']{4,300}$/.test(r.pay);
  const depositAg = (agorot(deposit) ?? 0) > 100000 ? undefined : agorot(deposit); // undefined = not a sum (or over 1,000 ₪)
  const noPay = !!depositAg && !r.pay; // a deposit nobody can pay
  const badTeam = team.some((t) => !t.name.trim() || (t.own && t.hours.some((h) => readHours(h) === null)));
  const staff = team.map((t) => ({ seat: t.seat, name: t.name.trim(), not: t.not, hours: t.own ? Object.fromEntries(t.hours.map((h, i) => [i, readHours(h) ?? []])) : null }));
  const q = askHealth && mode === 'service' ? questions.split('\n').map((l) => l.trim()).filter(Boolean) : [];
  const badHealth = askHealth && mode === 'service' && (q.length === 0 || q.length > 15 || q.some((l) => l.length > 200));
  const giftOn = !!r.gifts?.on;
  const amounts = readSums(sums);
  const badGifts = giftOn && (amounts === null || amounts.length === 0 || amounts.length > 6);
  const save = (m: ShopMode | null = mode) => run(() => shop({ action: 'setup', slug: me.slug, key: me.key, mode: m, shop: {
    ...r, staff, fee: agorot(fee) ?? 0, min: agorot(min) ?? 0, deposit: mode === 'service' ? depositAg ?? 0 : 0, pay: r.pay ?? '', hours: Object.fromEntries(parsed.map((w, i) => [i, w ?? []])),
    health: { q, items: r.health?.items ?? [], days: r.health?.days ?? 365 }, gifts: { on: giftOn, amounts: amounts ?? [] },
  } }));
  // the payment link also serves vouchers, so it shows when either needs it
  const payShown = mode === 'service' && (!!depositAg || !!r.pay);
  return (
    <View style={{ gap: 12 }}>
      <Panel style={{ gap: 10 }}>
        <H size={18}>שעות</H>
        <Small>לדוגמה 9-13, 16-20. ריק = סגור. {mode === 'service' ? 'רק בשעות האלה אפשר לקבוע.' : 'מחוץ לשעות אפשר להזמין לשעה שפתוח.'}</Small>
        {DAYS.map((d, i) => (
          <Field key={d} label={`יום ${d}`} value={hours[i]} onChangeText={(v) => setHours(hours.map((h, n) => (n === i ? v : h)))} placeholder="סגור" hint={parsed[i] === null ? 'לא הבנתי. לדוגמה: 9:00-19:00' : undefined} />
        ))}
        <Action kind="text" label="להעתיק את יום ראשון עד חמישי" onPress={() => setHours(hours.map((h, i) => (i > 0 && i < 5 ? hours[0] : h)))} style={{ alignSelf: 'flex-start' }} />
      </Panel>
      <Panel style={{ gap: 12 }}>
        {mode === 'service' ? (
          <>
            <Choice value={r.auto ? 'auto' : 'ask'} onChange={(v) => set({ auto: v === 'auto' })} options={[{ v: 'ask', label: 'באישור שלי' }, { v: 'auto', label: 'נקבע מיד' }]} />
            <Small>{r.auto ? 'מתאים רק אם כל התורים שלך מנוהלים כאן. ONE לא רואה תורים שנקבעו במקום אחר.' : 'השעה נשמרת ללקוח עד שמאשרים או דוחים.'}</Small>
            {team.length === 0 && <Field label="כמה לקוחות אפשר לקבל במקביל" value={String(r.seats)} onChangeText={(v) => set({ seats: num(v) })} keyboardType="number-pad" hint="מספר הכיסאות או החדרים. אם יש צוות, אפשר לכתוב שמות בחלק של הצוות." />}
            <Field label="תור יכול להתחיל כל כמה דקות" value={String(r.step)} onChangeText={(v) => set({ step: num(v) })} keyboardType="number-pad" />
          </>
        ) : (
          <>
            <Tick on={r.pickup} onChange={(pickup) => set({ pickup })} label="איסוף עצמי" />
            <Tick on={r.delivery} onChange={(delivery) => set({ delivery })} label="משלוחים" />
            {r.delivery && (
              <>
                <Field label="דמי משלוח בשקלים" value={fee} onChangeText={setFee} keyboardType="decimal-pad" />
                <Field label="מינימום למשלוח בשקלים" value={min} onChangeText={setMin} keyboardType="decimal-pad" />
                <Field label="לאן שולחים" value={r.area} onChangeText={(area) => set({ area })} maxLength={120} placeholder="חיפה והקריות" />
              </>
            )}
          </>
        )}
        <Field label="כתובת העסק" value={r.address} onChangeText={(address) => set({ address })} maxLength={120} />
        <Field label="קישור לכתיבת ביקורת בגוגל (לא חובה)" value={r.review ?? ''} onChangeText={(review) => set({ review: review.trim() })} maxLength={300} autoCapitalize="none" keyboardType="url" placeholder="https://g.page/r/…/review" style={{ textAlign: 'left', writingDirection: 'ltr' }}
          hint={badLink ? 'צריך קישור מלא שמתחיל ב-https://' : 'מעתיקים אותו מהפרופיל של העסק בגוגל, מהכפתור לבקשת ביקורות. אחרי תור הוא נשלח רק כשלוחצים לבקש.'} />
        <Field label={mode === 'service' ? 'כמה דקות מראש צריך לקבוע' : 'כמה דקות לוקח להכין הזמנה לשעה מסוימת'} value={String(r.notice)} onChangeText={(v) => set({ notice: num(v) })} keyboardType="number-pad" />
        <Field label="כמה ימים קדימה אפשר" value={String(r.ahead)} onChangeText={(v) => set({ ahead: num(v) })} keyboardType="number-pad" />
        {mode === 'service' && (
          <Field label="עד כמה שעות לפני התור לקוחות יכולים לבטל או להזיז בעצמם" value={String(r.cutoff ?? 0)} onChangeText={(v) => set({ cutoff: Math.min(72, num(v)) })} keyboardType="number-pad"
            hint={(r.cutoff ?? 0) > 0 ? `הלקוחות רואים את זה כשהם קובעים. פחות מ-${r.cutoff} שעות לפני תור שאישרת, הם מתבקשים לכתוב לך. בקשה שעוד לא אישרת אפשר תמיד לבטל.` : '0 = עד התור עצמו. עד 72 שעות.'} />
        )}
        {mode === 'service' && (
          <>
            <Field label="מקדמה לתור בשקלים (לא חובה)" value={deposit} onChangeText={setDeposit} keyboardType="decimal-pad" placeholder="0"
              hint={depositAg === undefined ? 'צריך סכום עד 1,000 ₪, לדוגמה 50.' : depositAg ? 'מי שקובע תור רואה את הסכום ואת הקישור לתשלום, ויכול לסמן ששילם. את סימון ״התקבלה״ עושים רק אחרי שבדקת באפליקציה של התשלום.' : 'בלי סכום, לא מבקשים מקדמה.'} />
            {(!!depositAg || !!r.pay) && (
              <Field label="קישור לתשלום המקדמה (ביט, פייבוקס או אחר)" value={r.pay ?? ''} onChangeText={(pay) => set({ pay: pay.trim() })} maxLength={300} autoCapitalize="none" keyboardType="url" placeholder="https://…" style={{ textAlign: 'left', writingDirection: 'ltr' }}
                hint={badPay ? 'צריך קישור מלא שמתחיל ב-https://' : noPay ? 'בלי קישור לא מבקשים מקדמה.' : 'הקישור שלך עצמו. ONE לא רואה את התשלום ולא מחזירה כסף: החזר, אם יש, לפי המדיניות שלך.'} />
            )}
          </>
        )}
        <Small>התשלום הוא מול העסק. ONE לא גובה ולא שומרת כרטיסים.</Small>
      </Panel>
      {mode === 'service' && <Team team={team} setTeam={setTeam} rules={r} items={items} />}
      {mode === 'service' && (
        <Panel style={{ gap: 10 }}>
          <H size={18}>הצהרת בריאות</H>
          <Tick on={askHealth} onChange={setAskHealth} label="לבקש הצהרת בריאות לפני תור" />
          {askHealth && (
            <>
              <Small>הלקוחות עונים כן או לא על כל שאלה, ואם כן אפשר לפרט. הם חותמים בשם ומאשרים שהפרטים נכונים. את התשובות רואה רק העסק, והן נמחקות אחרי שנתיים.</Small>
              <Field label="השאלות, אחת בכל שורה" value={questions} onChangeText={setQuestions} multiline style={{ minHeight: 140, textAlignVertical: 'top' }}
                hint={q.length > 15 ? 'עד 15 שאלות.' : q.some((l) => l.length > 200) ? 'שאלה אחת ארוכה מ-200 תווים.' : q.length === 0 ? 'צריך לפחות שאלה אחת.' : undefined} />
              {!questions.trim() && <Action kind="side" label="להתחיל משאלות לדוגמה" onPress={() => setQuestions(HEALTH_STARTER.join('\n'))} style={{ alignSelf: 'flex-start' }} />}
              <Small>השאלות הן שלך. ONE לא נותנת ייעוץ רפואי או משפטי, וכדאי לוודא שהן מתאימות לטיפולים שלך.</Small>
              <Small color={B.ink}>לאילו שירותים:</Small>
              {items.filter((x) => x.kind === 'service' && x.state !== 'off').map((s) => {
                const only = r.health?.items ?? [];
                const on = only.length === 0 || only.includes(s.id);
                const all = items.filter((x) => x.kind === 'service' && x.state !== 'off').map((x) => x.id);
                const next = on ? (only.length ? only : all).filter((x) => x !== s.id) : [...only, s.id];
                return <Tick key={s.id} on={on} onChange={() => set({ health: { q: [], days: r.health?.days ?? 365, ...r.health, items: next.length === all.length ? [] : next } })} label={s.name} />;
              })}
              <Small color={B.ink}>כל כמה זמן לבקש שוב מאותו לקוח:</Small>
              <Choice value={String(r.health?.days ?? 365)} onChange={(v) => set({ health: { q: [], items: [], ...r.health, days: Number(v) } })}
                options={[{ v: '365', label: 'פעם בשנה' }, { v: '182', label: 'פעם בחצי שנה' }, { v: '90', label: 'פעם ב-3 חודשים' }, { v: '30', label: 'פעם בחודש' }]} />
            </>
          )}
        </Panel>
      )}
      <Panel style={{ gap: 10 }}>
        <H size={18}>שוברי מתנה</H>
        <Tick on={giftOn} onChange={(on) => set({ gifts: { amounts: [], ...r.gifts, on } })} label="אפשר לקנות שובר מתנה בעמוד" />
        {giftOn && (
          <>
            <Field label="סכומים לבחירה, בשקלים" value={sums} onChangeText={setSums} placeholder="150, 250, 400" keyboardType="numbers-and-punctuation"
              hint={amounts === null ? 'כל סכום בין 10 ל-10,000 ₪, מופרדים בפסיקים.' : amounts.length === 0 ? 'צריך לפחות סכום אחד.' : amounts.length > 6 ? 'עד 6 סכומים.' : undefined} />
            <Small>אפשר גם לבחור שירות {mode === 'service' ? '' : 'או מוצר '}במחיר שלו. מי שקונה משאיר שם וטלפון ומשלם {r.pay ? 'בקישור התשלום שלך' : 'כמו שתסכמו (אין קישור תשלום)'}. השובר נפתח רק אחרי שבדקת שהתשלום הגיע ולחצת ״להפעיל״ בטאב היומן. בתוקף 5 שנים.</Small>
            {!payShown && (
              <Field label="קישור לתשלום (ביט, פייבוקס או אחר)" value={r.pay ?? ''} onChangeText={(pay) => set({ pay: pay.trim() })} maxLength={300} autoCapitalize="none" keyboardType="url" placeholder="https://…" style={{ textAlign: 'left', writingDirection: 'ltr' }}
                hint={badPay ? 'צריך קישור מלא שמתחיל ב-https://' : 'הקישור שלך עצמו. ONE לא רואה את התשלום.'} />
            )}
            <Small>שובר שנמכר אצלך בקופה מוסיפים בטאב היומן.</Small>
          </>
        )}
      </Panel>
      {/* the error shows here, next to the button: the form is long */}
      <Oops text={err} />
      <Action label={busy ? 'שומר…' : 'לשמור'} disabled={busy || badLink || badPay || badHealth || badGifts || depositAg === undefined || badTeam || parsed.some((x) => x === null) || agorot(fee) === undefined || agorot(min) === undefined} onPress={() => { void save(); }} />
      <Action kind="text" label="לכבות הזמנות ותורים ולהשאיר רק שיחה" disabled={busy} onPress={() => { void save(null); }} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}

/**
 * The team: names customers choose from, and for each one the hours and services that differ.
 * Everybody keeps the chair they were given, so the appointments already on it stay theirs.
 */
function Team({ team, setTeam, rules, items }: { team: Person[]; setTeam: (t: Person[]) => void; rules: ShopRules; items: ShopItem[] }) {
  const services = items.filter((x) => x.kind === 'service' && x.state !== 'off');
  const put = (i: number, x: Partial<Person>) => setTeam(team.map((t, n) => (n === i ? { ...t, ...x } : t)));
  const blank = (seat: number): Person => ({ seat, name: '', not: [], own: false, hours: DAYS.map((_, d) => writeHours(rules.hours[d])) });
  const free = () => Array.from({ length: 10 }, (_, i) => i + 1).find((s) => !team.some((t) => t.seat === s));
  if (team.length === 0) {
    return (
      <Panel style={{ gap: 10 }}>
        <H size={18}>צוות</H>
        <Small>אם יש כמה אנשים שנותנים את השירות, אפשר לכתוב את השמות. הלקוחות יבחרו אצל מי, או ״לא משנה״, ולכל אחד יכולות להיות שעות ושירותים משלו.</Small>
        <Action kind="side" label="לכתוב שמות של הצוות" onPress={() => setTeam(Array.from({ length: Math.max(1, rules.seats) }, (_, i) => blank(i + 1)))} style={{ alignSelf: 'flex-start' }} />
      </Panel>
    );
  }
  return (
    <Panel style={{ gap: 12 }}>
      <H size={18}>צוות</H>
      <Small>הלקוחות רואים את השמות ובוחרים אצל מי, או ״לא משנה״. תורים שכבר ביומן נשארים במקום שלהם (הראשון ברשימה מקבל את מה שהיה בכיסא 1, וכן הלאה). אפשר להעביר תור לאיש צוות אחר מהיומן.</Small>
      {team.map((t, i) => (
        <View key={t.seat} style={{ gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: B.line, paddingTop: i ? 10 : 0 }}>
          <Field label="שם" value={t.name} onChangeText={(name) => put(i, { name })} maxLength={40} placeholder="דנה" hint={t.name.trim() ? undefined : 'חסר שם'} />
          <Tick on={t.own} onChange={(own) => put(i, { own })} label="שעות שונות משעות העסק" />
          {t.own && DAYS.map((d, n) => (
            <Field key={d} label={`יום ${d}`} value={t.hours[n]} onChangeText={(v) => put(i, { hours: t.hours.map((h, k) => (k === n ? v : h)) })} placeholder="חופש" hint={readHours(t.hours[n]) === null ? 'לא הבנתי. לדוגמה: 9:00-14:00' : undefined} />
          ))}
          {services.length > 1 && (
            <View style={{ gap: 4 }}>
              <Small color={B.ink}>השירותים של {t.name.trim() || 'איש הצוות הזה'}:</Small>
              {services.map((s) => <Tick key={s.id} on={!t.not.includes(s.id)} onChange={(on) => put(i, { not: on ? t.not.filter((x) => x !== s.id) : [...t.not, s.id] })} label={s.name} />)}
              <Small>שירות חדש שמוסיפים מסומן אצל כולם.</Small>
            </View>
          )}
          <Action kind="text" label="להסיר מהצוות" onPress={() => setTeam(team.filter((_, n) => n !== i))} style={{ alignSelf: 'flex-start' }} />
        </View>
      ))}
      {!!free() && <Action kind="side" label="להוסיף איש צוות" onPress={() => setTeam([...team, blank(free() as number)])} style={{ alignSelf: 'flex-start' }} />}
      <Small>כל אחד יכול לקבל קישור ליומן עם התורים שלו בלבד, בטאב יומן.</Small>
    </Panel>
  );
}

function Import({ mode, me, run, busy, onDone }: { mode: ShopMode; me: ManagedRep; run: (j: () => Promise<unknown>) => Promise<void>; busy: boolean; onDone: () => void }) {
  const [text, setText] = useState('');
  const [list, setList] = useState<Found[] | null>(null);
  if (list) {
    return <Check list={list} setList={setList} busy={busy} onBack={() => setList(null)} onSave={(on) => { void run(async () => { await shop({ action: 'items', slug: me.slug, key: me.key, items: on }); onDone(); }); }} />;
  }
  return (
    <Panel style={{ gap: 12 }}>
      <H size={18}>{mode === 'service' ? 'להביא מחירון קיים' : 'להביא תפריט קיים'}</H>
      <Small>מצלמים את {mode === 'service' ? 'המחירון' : 'התפריט'} שלך מכל מקום שהוא כבר נמצא בו, או מדביקים טקסט. כל צילום נקרא פעמיים, ומחיר נכנס רק אם שתי הקריאות זהות.</Small>
      <Action label={busy ? 'קורא…' : 'לצרף צילום'} disabled={busy} onPress={() => { void run(async () => { const images = await pickShot(); if (images) { const r = await call<{ items: Draft[] }>('studio', { action: 'menu', slug: me.slug, key: me.key, images }); setList(found(r.items)); } }); }} style={{ alignSelf: 'flex-start' }} />
      <Field label="או טקסט" value={text} onChangeText={setText} multiline maxLength={12000} style={{ minHeight: 160 }} placeholder={mode === 'service' ? 'תספורת 90\nזקן 50' : 'פיצה מרגריטה 59 ₪'} />
      <Action kind="side" label={busy ? 'קורא…' : 'להפוך לרשימה'} disabled={busy || text.trim().length < 6} onPress={() => { void run(async () => { const r = await shop<{ items: Draft[] }>({ action: 'parse', slug: me.slug, key: me.key, text }); setList(found(r.items)); }); }} />
    </Panel>
  );
}

/** What was read from a photo or a text, before anything is saved. */
export function Check({ list, setList, busy, onSave, onBack }: { list: Found[]; setList: (l: Found[]) => void; busy: boolean; onSave: (on: Found[]) => void; onBack: () => void }) {
  const face = useFace('400');
  const on = list.filter((x) => x.take);
  const timed = list.some((x) => x.minutes !== null);
  const put = (i: number, p: Partial<Found>) => setList(list.map((y, n) => (n === i ? { ...y, ...p } : y)));
  return (
    <View style={{ gap: 10 }}>
      <H size={18}>{list.length === 1 ? 'נמצא פריט אחד' : `נמצאו ${list.length} פריטים`}. לבדוק מחירים.</H>
      {list.some((x) => x.about) && <Small>גם התיאורים הועתקו. אם כתובים בהם רכיבים או אלרגנים, כדאי לקרוא אותם פעם אחת לפני שלקוחות רואים.</Small>}
      {timed && <Small color={B.ink}>כמה דקות כל שירות? זה קובע את התורים הפנויים. מה שלא היה כתוב סומן ב-30, וצריך לתקן אותו.</Small>}
      {list.map((x, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><Tick on={x.take} onChange={(take) => put(i, { take })} label={[x.name, x.price === null ? 'חסר מחיר, יישמר מוסתר' : money(x.price), x.price !== null && x.state === 'off' ? 'השם לא ברור, יישמר מוסתר' : '', x.section].filter(Boolean).join(' · ')} /></View>
          {timed && (
            <TextInput accessibilityLabel={`דקות ל${x.name}`} value={x.minutes ? String(x.minutes) : ''} onChangeText={(v) => put(i, { minutes: Number(v.replace(/D/g, '')) || 0 })} keyboardType="number-pad" maxLength={3}
              style={[{ width: 64, minHeight: 46, borderWidth: 1, borderColor: (x.minutes ?? 0) < 5 ? B.red : B.line, borderRadius: 12, backgroundColor: B.paper, textAlign: 'center', fontSize: 17, color: B.ink }, face]} />
          )}
        </View>
      ))}
      <Action label={busy ? 'שומר…' : `להוסיף ${on.length}`} disabled={busy || on.length === 0 || on.some((x) => x.minutes !== null && x.minutes < 5)} onPress={() => onSave(on)} />
      <Action kind="text" label="חזרה" onPress={onBack} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}
