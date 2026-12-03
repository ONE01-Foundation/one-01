/** Orders — what customers asked for: approve, the days ahead, reminders, time off. */
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { prettyPhone, repLink, siteOrigin, type RepProfile } from '../../services/rep';
import { dateOf, dayLabel, money, onDay, shop, timeOf, type ShopBoard, type ShopMissed, type ShopOrder, type ShopPartner, type ShopWait } from '../../services/shop';
import type { ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, ago, B, CopyAction, Field, H, Oops, Panel, Small } from './kit';

export function useShop(me: ManagedRep) {
  const [board, setBoard] = useState<ShopBoard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setBoard(await shop<ShopBoard>({ action: 'board', slug: me.slug, key: me.key })); setErr(null); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [me.slug, me.key]);
  useEffect(() => {
    void load();
    const i = setInterval(() => { if (AppState.currentState !== 'background') void load(); }, 20000);
    return () => clearInterval(i);
  }, [load]);
  return { board, err, load };
}
export const waiting = (b: ShopBoard | null) => b?.recent.filter((o) => o.status === 'new') ?? [];

const what = (o: ShopOrder) => o.lines.map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${l.name}${l.picks.length ? ` (${l.picks.join(', ')})` : ''}`).join(', ');
const when = (o: ShopOrder) => (o.starts_at ? `${dayLabel(dateOf(o.starts_at))} ב-${timeOf(o.starts_at)}` : 'כמה שיותר מהר');
const sum = (o: ShopOrder) => `${money(o.total)}${o.open_total ? ' ועוד בתיאום' : ''}`;
const wa = (o: ShopOrder, text: string) => { void Linking.openURL(`https://wa.me/${o.phone}?text=${encodeURIComponent(text)}`); };

/** One request that waits for a yes or a no. */
export function Request({ o, me, p, load, from }: { o: ShopOrder; me: ManagedRep; p: RepProfile; load: () => Promise<void>; from?: string }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const decide = async (status: 'confirmed' | 'declined') => {
    setBusy(true); setErr(null);
    try { await shop({ action: 'decide', slug: me.slug, key: me.key, id: o.id, status, reply }); haptic.success(); await load(); } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <Panel style={{ gap: 8, borderWidth: 1, borderColor: '#EBCF8E' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T w="500" style={{ color: B.amber, fontSize: 14 }}>{o.kind === 'booking' ? 'בקשה לתור' : o.how === 'delivery' ? 'הזמנה למשלוח' : 'הזמנה לאיסוף'}</T>
        <T style={{ color: B.soft, fontSize: 14 }}>{ago(o.created_at)}</T>
      </View>
      <H size={19}>{when(o)}</H>
      <T style={{ color: B.ink }}>{what(o)}, {sum(o)}</T>
      <Small>{[o.name, prettyPhone(o.phone), o.address].filter(Boolean).join(' · ')}</Small>
      {!!from && <Small color={B.green}>נשלח אליך מ{from}. אצלם לא היה מקום.</Small>}
      {!!o.note && <Small color={B.ink}>״{o.note}״</Small>}
      {!!o.phone && <Small>בקשה מספר {o.id}. אם הגיעה בוואטסאפ הודעה עם המספר הזה מ-{prettyPhone(o.phone)}, הטלפון באמת של מי שביקש.</Small>}
      <Field label="הודעה ללקוח (לא חובה)" value={reply} onChangeText={setReply} maxLength={300} placeholder={o.kind === 'booking' ? 'נתראה' : 'מוכן בעוד 30 דקות'} />
      <Oops text={err} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label={busy ? 'שולח…' : 'לאשר'} disabled={busy} onPress={() => { void decide('confirmed'); }} />
        <Action kind="side" label="לדחות" disabled={busy} onPress={() => { void decide('declined'); }} />
        {!!o.phone && <Action kind="text" label="וואטסאפ" onPress={() => wa(o, `היי ${o.name}, כאן ${p.name}, לגבי ${what(o)}.`)} />}
      </View>
    </Panel>
  );
}

/** Hours that were cancelled and are still free, with whoever waits for that day. */
const opened = (b: ShopBoard): { o: ShopOrder; who: ShopWait[] }[] => b.recent
  .filter((o) => o.kind === 'booking' && o.status === 'cancelled' && o.starts_at && o.ends_at && Date.parse(o.starts_at) > Date.now())
  .filter((o) => !b.next.some((x) => x.seat === o.seat && x.starts_at && x.ends_at && Date.parse(x.starts_at) < Date.parse(o.ends_at as string) && Date.parse(x.ends_at) > Date.parse(o.starts_at as string)))
  .map((o) => ({ o, who: b.waits.filter((w) => w.date === dateOf(o.starts_at as string)) })).filter((x) => x.who.length > 0);

const tell = (w: ShopWait, text: string) => { void Linking.openURL(`https://wa.me/${w.phone}?text=${encodeURIComponent(text)}`); };

function Week({ w }: { w: ShopBoard['week'] }) {
  if (w.n === 0) return null;
  return (
    <Panel style={{ gap: 4, backgroundColor: B.greenWash }}>
      <H size={20}>{w.n === 1 ? 'בקשה אחת' : `${w.n} בקשות`} בשבעת הימים האחרונים, {money(w.sum)}</H>
      {w.closed > 0 && <T style={{ color: B.ink }}>{w.n === 1 ? 'היא הגיעה כשהעסק היה סגור.' : `${w.closed === 1 ? 'אחת מהן הגיעה' : `${w.closed} מהן הגיעו`} כשהעסק היה סגור, ${money(w.closed_sum)}.`}</T>}
    </Panel>
  );
}

/** The name of the partner a request came from. */
export const sentBy = (b: ShopBoard, o: ShopOrder) => (o.via ? b.partners.find((x) => x.other === o.via)?.name : undefined);
export const partnerAsks = (b: ShopBoard | null) => b?.partners.filter((x) => x.status === 'asked' && !x.mine) ?? [];

const DOW = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const PART = { day: '', am: ' בבוקר', noon: ' בצהריים', pm: ' אחרי 16:00' };
function Missed({ m }: { m: ShopMissed }) {
  if (m.n === 0) return null;
  return (
    <Panel style={{ gap: 6 }}>
      <H size={20}>{m.n === 1 ? 'פעם אחת ביקשו שעה שלא הייתה' : `${m.n} פעמים ביקשו שעה שלא הייתה`}</H>
      {m.groups.map((g) => (
        <T key={`${g.dow}${g.part}${g.kind}`} style={{ color: B.ink }}>יום {DOW[g.dow]}{PART[g.part]}: {g.n === 1 ? 'פעם אחת' : `${g.n} פעמים`}, {g.kind === 'closed' ? 'והיה סגור' : 'והיה מלא'}</T>
      ))}
      <Small>ב-30 הימים האחרונים. אם כולם היו קובעים: {money(m.sum).replace(' ', '\u00a0')}.{m.sent > 0 ? ` ${m.sent === 1 ? 'אחת מהן נקבעה' : `${m.sent} מהן נקבעו`} אצל שותף שלך.` : ''} מי שניסה כמה שעות באותו יום נספר פעם אחת, ומי שקבע אצלך בסוף לא נספר.</Small>
    </Panel>
  );
}

/** Tomorrow's appointments: one reminder after another, and who said they'll come. */
function Tomorrow({ list, remind }: { list: ShopOrder[]; remind: (o: ShopOrder) => void }) {
  const next = list.find((o) => !o.reminded_at);
  const out = list.filter((o) => o.reminded_at).length;
  const coming = list.filter((o) => o.coming_at).length;
  return (
    <Panel style={{ gap: 8, borderWidth: 1, borderColor: next ? '#EBCF8E' : B.line }}>
      <H size={19}>תזכורות למחר</H>
      <Small color={B.ink}>{list.length === 1 ? 'תור אחד' : `${list.length} תורים`}. נפתחו בוואטסאפ: {out}. אישרו הגעה: {coming}.</Small>
      {next
        ? <Action label={`לשלוח ל${next.name}, ${timeOf(next.starts_at as string)}`} onPress={() => remind(next)} style={{ alignSelf: 'flex-start' }} />
        : <Small>כל התזכורות נפתחו. אישורי הגעה מהקישור יופיעו כאן.</Small>}
      {!!next && out === 0 && <Small>כל לחיצה פותחת וואטסאפ עם התזכורת ללקוח הבא, כולל קישור לאישור הגעה או לביטול.</Small>}
    </Panel>
  );
}

/** Somebody asks to be partners. */
export function PartnerAsk({ x, me, load }: { x: ShopPartner; me: ManagedRep; load: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const say = async (ok: boolean) => { setBusy(true); await shop({ action: 'partnered', slug: me.slug, key: me.key, id: x.id, ok }).catch(() => undefined); haptic.success(); await load(); setBusy(false); };
  return (
    <Panel style={{ gap: 8, borderWidth: 1, borderColor: '#EBCF8E' }}>
      <T w="500" style={{ color: B.amber, fontSize: 14 }}>הצעת שותפות</T>
      <H size={19}>{x.name}</H>
      <Small color={B.ink}>כשאין להם מקום, הם ישלחו אליך לקוחות. כשאין לך, יוצע ללקוחות שלך מקום אצלם. אפשר לסיים בכל רגע.</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label="להסכים" disabled={busy} onPress={() => { void say(true); }} />
        <Action kind="side" label="לא עכשיו" disabled={busy} onPress={() => { void say(false); }} />
        <Action kind="text" label="לראות אותם" onPress={() => { void Linking.openURL(repLink(x.slug)); }} />
      </View>
    </Panel>
  );
}

function Partners({ p, me, list, load }: { p: RepProfile; me: ManagedRep; list: ShopPartner[]; load: () => Promise<void> }) {
  const [to, setTo] = useState('');
  const [end, setEnd] = useState<number | null>(null); // a second tap, because only both sides together can start again
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (body: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { await shop({ ...body, slug: me.slug, key: me.key }); haptic.success(); setTo(''); await load(); } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <Panel style={{ gap: 10 }}>
      <H size={18}>שותפים: כשאצלך מלא</H>
      <Small>במקום ״אין מקום״, הלקוח רואה את אותו שירות אצל עסק שבחרת, עם שעה פנויה. וגם להפך. נספרים רק לקוחות שבאמת קבעו.</Small>
      {list.filter((x) => x.status === 'on' || x.mine).map((x) => (
        <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <View style={{ flex: 1 }}>
            <T w="500" style={{ color: B.ink }}>{x.name}</T>
            <Small>{x.status === 'asked' ? 'מחכה לתשובה שלהם' : `שלחת ${x.sent}, קיבלת ${x.got}`}</Small>
          </View>
          <Action kind="text" label={x.status === 'asked' ? 'לבטל' : end === x.id ? 'בטוח? לסיים' : 'לסיים'} disabled={busy} onPress={() => { if (x.status === 'on' && end !== x.id) setEnd(x.id); else void run({ action: 'partnered', id: x.id, ok: false }); }} />
        </View>
      ))}
      <Field label="הקישור של העסק השני" value={to} onChangeText={setTo} autoCapitalize="none" autoCorrect={false} maxLength={300} placeholder="להדביק כאן" />
      <Oops text={err} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label={busy ? 'שולח…' : 'להציע שותפות'} disabled={busy || to.trim().length < 3} onPress={() => { void run({ action: 'partner', to: to.trim() }); }} />
        <Action kind="side" label="עוד אין להם נציג" onPress={() => { void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`היי, כאן ${p.name}. כשאצלי מלא, אני רוצה לשלוח אליך לקוחות, וגם להפך. זה עובד דרך הנציגים שלנו, ולהקים אחד לוקח דקה: ${siteOrigin()}/biz\nאחרי זה צריך רק לשלוח לי את הקישור שלך.`)}`); }} />
      </View>
    </Panel>
  );
}

export function Orders({ p, me, board, load }: { p: RepProfile; me: ManagedRep; board: ShopBoard; load: () => Promise<void> }) {
  const fresh = waiting(board);
  const ahead = board.next.filter((o) => o.status === 'confirmed' && o.starts_at && Date.parse(o.ends_at ?? o.starts_at) > Date.now() - 36e5);
  const now = board.recent.filter((o) => o.kind === 'order' && o.status === 'confirmed' && !o.starts_at);
  const days = [...new Set(ahead.map((o) => dateOf(o.starts_at as string)))];
  const tomorrow = dateOf(new Date(Date.now() + 864e5));
  const past = board.recent.filter((o) => ['done', 'declined', 'cancelled'].includes(o.status)).slice(0, 12);
  const act = async (body: Record<string, unknown>) => { await shop({ ...body, slug: me.slug, key: me.key }).catch(() => undefined); haptic.success(); await load(); };
  const soon = ahead.filter((o) => o.kind === 'booking' && o.phone && dateOf(o.starts_at as string) === tomorrow);
  const remind = (o: ShopOrder) => {
    wa(o, `היי ${o.name}, תזכורת מ${p.name}: ${what(o)}, ${when(o)}${board.shop.address ? `, ${board.shop.address}` : ''}.${o.here ? `\nלאשר הגעה או לבטל: ${repLink(p.slug)}&here=${o.here}` : '\nאם משהו השתנה, אפשר לכתוב לי כאן.'}`);
    void act({ action: 'reminded', id: o.id });
  };
  return (
    <View style={{ gap: 12 }}>
      <Week w={board.week} />
      <Missed m={board.missed} />
      {partnerAsks(board).map((x) => <PartnerAsk key={`p${x.id}`} x={x} me={me} load={load} />)}
      {opened(board).map(({ o, who }) => (
        <Panel key={`f${o.id}`} style={{ gap: 8, borderWidth: 1, borderColor: B.green }}>
          <H size={18}>התפנתה שעה: {when(o)}</H>
          <Small>{who.length === 1 ? 'לקוח אחד מחכה' : `${who.length} לקוחות מחכים`} ליום הזה. מי שנכנס לקישור ראשון תופס.</Small>
          {who.map((w) => (
            <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T style={{ flex: 1, color: B.ink }}>{w.name}, {w.what}, {w.minutes} דק׳</T>
              <Action kind="side" label="להציע בוואטסאפ" onPress={() => tell(w, `היי ${w.name}, כאן ${p.name}. התפנתה שעה ${when(o)}, ל${w.what}. מי שקובע ראשון תופס: ${repLink(p.slug)}&go=${w.ids}&day=${w.date}&time=${timeOf(o.starts_at as string)}`)} />
            </View>
          ))}
        </Panel>
      ))}
      {fresh.length === 0 && ahead.length === 0 && now.length === 0 && <Panel><H size={18}>אין בקשות כרגע</H><Small>כשלקוח ישלח, זה יופיע כאן ותגיע התראה אם הפעלת אותה.</Small></Panel>}
      {fresh.map((o) => <Request key={o.id} o={o} me={me} p={p} load={load} from={sentBy(board, o)} />)}
      {soon.length > 0 && <Tomorrow list={soon} remind={remind} />}
      {now.length > 0 && <H size={18}>בהכנה</H>}
      {now.map((o) => <Row key={o.id} o={o} onDone={() => { void act({ action: 'decide', id: o.id, status: 'done', reply: o.reply }); }} />)}
      {days.map((d) => (
        <View key={d} style={{ gap: 8 }}>
          <H size={18}>{dayLabel(d)}</H>
          {ahead.filter((o) => dateOf(o.starts_at as string) === d).map((o) => (o.kind === 'block'
            ? (
              <Panel key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: B.ground, borderWidth: 1, borderColor: B.line, paddingVertical: 8 }}>
                <T style={{ flex: 1, color: B.soft }}>{timeOf(o.starts_at as string)}-{timeOf(o.ends_at as string)} {o.note || 'חסום'}</T>
                <Action kind="text" label="לפתוח" onPress={() => { void act({ action: 'unblock', id: o.id }); }} />
              </Panel>
            )
            : <Row key={o.id} o={o} onDone={() => { void act({ action: 'decide', id: o.id, status: 'done', reply: o.reply }); }}
                onRemind={soon.includes(o) ? () => remind(o) : undefined} />))}
        </View>
      ))}
      {board.waits.length > 0 && (
        <Panel style={{ gap: 8 }}>
          <H size={17}>מחכים שיתפנה</H>
          {board.waits.map((w) => (
            <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T style={{ flex: 1, color: B.ink }}>{dayLabel(w.date)}: {w.name}, {w.what}</T>
              <Action kind="text" label="וואטסאפ" onPress={() => tell(w, `היי ${w.name}, כאן ${p.name}, לגבי ${w.what} ${onDay(w.date)}.`)} />
              <Action kind="text" label="להסיר" onPress={() => { void act({ action: 'unwait', id: w.id }); }} />
            </View>
          ))}
        </Panel>
      )}
      {board.mode === 'service' && p.status === 'live' && <Partners p={p} me={me} list={board.partners} load={load} />}
      {board.mode === 'service' && <Block me={me} load={load} />}
      {board.mode === 'service' && (
        <Panel style={{ gap: 8 }}>
          <H size={17}>לראות ביומן שלך</H>
          <Small>קישור שמוסיפים ל-Google Calendar ("יומנים אחרים", "מכתובת URL") או ליומן של אפל. התורים מופיעים שם לבד, ולפעמים מתעדכנים באיחור של כמה שעות.</Small>
          <CopyAction value={board.cal} label="להעתיק קישור ליומן" style={{ alignSelf: 'flex-start' }} />
          <Small>מי שיש לו את הקישור רואה את התורים, כולל שמות וטלפונים.</Small>
        </Panel>
      )}
      {past.length > 0 && <H size={17}>לפני כן</H>}
      {past.map((o) => <Small key={o.id}>{{ done: 'הסתיים', declined: 'נדחה', cancelled: 'בוטל', new: '', confirmed: '' }[o.status]}: {o.name}, {what(o)}, {o.starts_at ? when(o) : ago(o.created_at)}</Small>)}
    </View>
  );
}

function Row({ o, onDone, onRemind }: { o: ShopOrder; onDone: () => void; onRemind?: () => void }) {
  return (
    <Panel style={{ gap: 4, paddingVertical: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!!o.starts_at && <T w="600" style={{ color: B.green }}>{timeOf(o.starts_at)}</T>}
        <T w="500" style={{ flex: 1, color: B.ink }}>{o.name}</T>
        <T style={{ color: B.ink }}>{sum(o)}</T>
      </View>
      <Small>{[what(o), o.how === 'delivery' ? `משלוח: ${o.address}` : o.how === 'pickup' ? 'איסוף' : '', o.note].filter(Boolean).join(' · ')}</Small>
      {o.coming_at ? <Small color={B.green}>אישרו הגעה {ago(o.coming_at)}</Small> : !!o.reminded_at && <Small>תזכורת נפתחה בוואטסאפ {ago(o.reminded_at)}</Small>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
        {!!o.phone && <Action kind="text" label={prettyPhone(o.phone)} onPress={() => { void Linking.openURL(`tel:+${o.phone}`); }} />}
        {onRemind && <Action kind="text" label={o.reminded_at ? 'לשלוח שוב' : 'לשלוח תזכורת'} onPress={onRemind} />}
        <Action kind="text" label="הסתיים" onPress={onDone} />
      </View>
    </Panel>
  );
}

function Block({ me, load }: { me: ManagedRep; load: () => Promise<void> }) {
  const [on, setOn] = useState(false);
  const [day, setDay] = useState(0);
  const [from, setFrom] = useState('13:00');
  const [to, setTo] = useState('14:00');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!on) return <Action kind="side" label="לחסום שעות" onPress={() => setOn(true)} style={{ alignSelf: 'flex-start' }} />;
  const days = Array.from({ length: 8 }, (_, i) => dateOf(new Date(Date.now() + i * 864e5)));
  const save = async () => {
    setErr(null);
    try { await shop({ action: 'block', slug: me.slug, key: me.key, date: days[day], from: from.padStart(5, '0'), to: to.padStart(5, '0'), note }); haptic.success(); setOn(false); await load(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Panel style={{ gap: 10 }}>
      <H size={17}>לחסום שעות</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {days.map((d, i) => <Action key={d} kind={i === day ? 'main' : 'side'} label={dayLabel(d)} onPress={() => setDay(i)} style={{ paddingHorizontal: 12 }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="משעה" value={from} onChangeText={setFrom} /></View>
        <View style={{ flex: 1 }}><Field label="עד שעה" value={to} onChangeText={setTo} /></View>
      </View>
      <Field label="למה (רק בשבילך)" value={note} onChangeText={setNote} maxLength={100} />
      <Oops text={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}><Action label="לחסום" onPress={() => { void save(); }} /><Action kind="side" label="סגירה" onPress={() => setOn(false)} /></View>
    </Panel>
  );
}
