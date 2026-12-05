/** Orders — what customers asked for: approve, the days ahead, reminders, time off. */
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Share, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { prettyPhone, repLink, siteOrigin, type RepProfile } from '../../services/rep';
import { agorot, dateOf, dayLabel, money, onDay, shop, staffName, timeOf, type ShopAsk, type ShopBoard, type ShopBooked, type ShopCard, type ShopDue, type ShopGap, type ShopGift, type ShopGiftLine, type ShopHealth, type ShopMissed, type ShopMonth, type ShopMonthRow, type ShopOrder, type ShopPartner, type ShopPassed, type ShopRules, type ShopShows, type ShopWait, type ShopWeekly } from '../../services/shop';
import type { ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, ago, B, Choice, CopyAction, Field, H, Oops, Panel, Small } from './kit';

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
const at = (iso: string) => `${dayLabel(dateOf(iso))} ב-${timeOf(iso)}`;
/** With a team: the person the appointment is with. */
const withWhom = (rules: ShopRules, o: { kind?: string; seat: number }) => ((o.kind ?? 'booking') === 'booking' ? staffName(rules, o.seat) : null);
const atWho = (name: string | null) => (name ? `, אצל ${name}` : '');
/** Said only when the customer moved it; an owner's own move isn't news to the owner. */
const movedBy = (o: ShopOrder) => (!o.moved_at || !o.moved_from ? ''
  : o.starts_at && Date.parse(o.moved_from) === Date.parse(o.starts_at) ? `החליפו איש צוות דרך הקישור, ${ago(o.moved_at)}.` : `הועבר מ${at(o.moved_from)} דרך הקישור, ${ago(o.moved_at)}.`);

/** What this business already knows about a phone, in words the owner reported. */
const before = (s: { visits: number; noshow: number }) => {
  const n = s.visits + s.noshow;
  return `${n === 1 ? 'תור אחד קודם' : `${n} תורים קודמים`} מהמספר הזה${s.noshow === 0 ? '.' : `, ${s.noshow === 1 ? (n === 1 ? 'ובו' : 'באחד מהם') : `ב-${s.noshow} מהם`} סימנת ״לא הגיעו״.`}`;
};
const weeks = (days: number) => { const w = Math.max(1, Math.round(days / 7)); return w === 1 ? 'שבוע' : w === 2 ? 'שבועיים' : `${w} שבועות`; };

/** One request that waits for a yes or a no. */
export function Request({ o, me, p, load, from, seen, who, mine, gifts }: { o: ShopOrder; me: ManagedRep; p: RepProfile; load: () => Promise<void>; from?: string; seen?: { visits: number; noshow: number }; who?: string | null; mine?: string; gifts?: ShopGift[] }) {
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
        <T w="500" style={{ color: B.amber, fontSize: 14 }}>{o.class_id ? 'הרשמה לשיעור קבוצתי' : o.kind === 'booking' ? 'בקשה לתור' : o.how === 'delivery' ? 'הזמנה למשלוח' : 'הזמנה לאיסוף'}</T>
        <T style={{ color: B.soft, fontSize: 14 }}>{ago(o.created_at)}</T>
      </View>
      <H size={19}>{when(o)}{atWho(who ?? null)}</H>
      {!!movedBy(o) && <Small color={B.amber}>{movedBy(o)}</Small>}
      <T style={{ color: B.ink }}>{what(o)}, {sum(o)}</T>
      <Small>{[o.name, prettyPhone(o.phone), o.address].filter(Boolean).join(' · ')}</Small>
      {!!from && <Small color={B.green}>נשלח אליך מ{from}. אצלם לא היה מקום.</Small>}
      {!!seen && <Small color={seen.noshow > 0 ? B.amber : B.green}>{before(seen)}</Small>}
      {!!o.note && <Small color={B.ink}>״{o.note}״</Small>}
      {!!mine && <Small color={B.ink}>ההערה שלך: {mine}</Small>}
      <Deposit o={o} mark={(got) => { void shop({ action: 'deposit', slug: me.slug, key: me.key, id: o.id, got }).then(load, () => undefined); }} />
      <HealthLine o={o} p={p} me={me} load={load} />
      <GiftOn o={o} gifts={gifts ?? []} act={async (body) => { await shop({ ...body, slug: me.slug, key: me.key }).catch(() => undefined); await load(); }} />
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

const tell = (w: ShopWait, text: string) => { void Linking.openURL(`https://wa.me/${w.phone}?text=${encodeURIComponent(text)}`); };

/** The deposit of an appointment, as far as anybody here knows: ONE never sees the payment itself. */
function Deposit({ o, mark }: { o: ShopOrder; mark: (got: boolean) => void }) {
  if (!o.deposit) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
      <Small color={o.deposit_at ? B.green : o.deposit_said_at ? B.amber : B.soft}>
        מקדמה {money(o.deposit)}: {o.deposit_at ? `סימנת שהתקבלה, ${ago(o.deposit_at)}.` : o.deposit_said_at ? `בקישור סימנו ששולמה, ${ago(o.deposit_said_at)}. כדאי לבדוק באפליקציית התשלום.` : 'עוד לא סומן תשלום.'}
      </Small>
      <Action kind="text" label={o.deposit_at ? 'לבטל את הסימון' : 'המקדמה התקבלה'} onPress={() => mark(!o.deposit_at)} />
    </View>
  );
}

const hours = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  const hh = h === 0 ? '' : h === 1 ? 'שעה' : `${h} שעות`;
  return h && m ? `${hh} ו-${m} דקות` : hh || `${m} דקות`;
};
const span = (a: string, b: string) => `${Number(a.slice(8, 10))}.${Number(a.slice(5, 7))}-${Number(b.slice(8, 10))}.${Number(b.slice(5, 7))}`;
/** Last week in what took place, and this week in what is booked and the room left. Only counts, no guesses. */
function WeekReport({ w, service }: { w: ShopWeekly; service: boolean }) {
  const { last, now } = w;
  if (last.n === 0 && last.noshow === 0 && now.n === 0) return null;
  const unit = (n: number) => (service ? (n === 1 ? 'תור אחד' : `${n} תורים`) : (n === 1 ? 'הזמנה אחת' : `${n} הזמנות`));
  return (
    <Panel style={{ gap: 6 }}>
      <H size={19}>השבוע במספרים</H>
      <T style={{ color: B.ink }}>
        שבוע שעבר ({span(last.from, last.to)}): {last.n === 0 ? 'לא היה מה שהתקיים.' : `${unit(last.n)}, ${money(last.sum)}${last.open ? ' ועוד מה שבתיאום' : ''}.`}
        {last.fresh > 0 ? ` ${last.fresh === 1 ? 'לקוח חדש אחד' : `${last.fresh} לקוחות חדשים`} (בלי ביקור קודם בשנה האחרונה).` : ''}
        {last.noshow > 0 ? ` ${last.noshow === 1 ? 'פעם אחת' : `${last.noshow} פעמים`} סימנת ״לא הגיעו״.` : ''}
      </T>
      {service && (
        <T style={{ color: B.ink }}>
          השבוע ({span(now.from, now.to)}): {now.n === 0 ? 'אין עוד תורים קדימה.' : `${unit(now.n)} קדימה, ${money(now.sum)}${now.open ? ' ועוד מה שבתיאום' : ''}.`}
          {now.free !== null && now.free > 0 ? ` זמן פנוי בשעות הפתיחה עד סוף השבוע: ${hours(now.free)}.` : now.free === 0 ? ' כל השעות עד סוף השבוע תפוסות.' : ''}
        </T>
      )}
      <Small>נספר מה שסימנת ״הסתיים״, וגם תור מאושר שהזמן שלו עבר ולא סומן אחרת. הסכומים לפי המחירון.{service && now.free !== null ? ' השעות הפנויות הן של כל הצוות יחד.' : ''}</Small>
    </Panel>
  );
}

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

/** Appointments that already started: one tap says whether they came. */
function Passed({ list, mark }: { list: ShopPassed[]; mark: (id: number, status: 'done' | 'noshow') => void }) {
  const shown = list.slice(0, 6);
  return (
    <Panel style={{ gap: 8 }}>
      <H size={18}>הגיעו?</H>
      <Small>תורים שכבר התחילו. תור שלא יסומן ייספר כתור שהתקיים.</Small>
      {shown.map((o) => (
        <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <View style={{ flex: 1 }}>
            <T w="500" style={{ color: B.ink }}>{timeOf(o.starts_at)} {o.name}</T>
            <Small>{dayLabel(dateOf(o.starts_at))}, {o.what}</Small>
          </View>
          <Action kind="side" label="הגיעו" onPress={() => mark(o.id, 'done')} />
          <Action kind="text" label="לא הגיעו" onPress={() => mark(o.id, 'noshow')} />
        </View>
      ))}
      {list.length > shown.length && <Small>ועוד {list.length - shown.length}.</Small>}
    </Panel>
  );
}

/** Appointments nobody came to, only as the owner marked them. */
function Shows({ s }: { s: ShopShows }) {
  if (s.missed === 0) return null;
  const both = s.reminded.n >= 10 && s.not.n >= 10; // fewer than that says nothing
  return (
    <Panel style={{ gap: 4 }}>
      <H size={20}>{s.missed === 1 ? 'תור אחד' : `${s.missed} תורים`} בלי הגעה ב-30 הימים האחרונים, {money(s.missed_sum)}</H>
      <T style={{ color: B.ink }}>מתוך {s.n} תורים שכבר עברו. נספר רק מה שסימנת ״לא הגיעו״.</T>
      {both && <Small>עם תזכורת: {s.reminded.missed} מתוך {s.reminded.n} לא הגיעו. בלי תזכורת: {s.not.missed} מתוך {s.not.n}.</Small>}
    </Panel>
  );
}

/** Customers who asked, when they booked, to hear when it's time again. */
function Due({ list, stats, invite, drop }: { list: ShopDue[]; stats?: ShopBoard['invites']; invite: (d: ShopDue) => void; drop: (d: ShopDue) => void }) {
  const [sure, setSure] = useState<number | null>(null);
  if (list.length === 0 && !stats?.sent) return null;
  return (
    <Panel style={{ gap: 8 }}>
      <H size={18}>הגיע הזמן שלהם</H>
      <Small>לקוחות שביקשו, כשקבעו, לשמוע ממך כשמגיע הזמן לתור הבא. אחרי תור ראשון הם מופיעים כאן אחרי 4 שבועות, ואחרי כמה תורים לפי הקצב שלהם.</Small>
      {list.map((d) => (
        <View key={d.id} style={{ gap: 6, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <T w="500" style={{ color: B.ink }}>{d.name}</T>
          <Small>{d.what}, לפני {weeks(d.days)}{d.visits > 1 ? `. בדרך כלל כל ${weeks(d.gap)}` : ''}</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action kind="side" label="להזמין בוואטסאפ" onPress={() => invite(d)} />
            <Action kind="text" label={sure === d.id ? 'בטוח? להוציא' : 'להוציא מהרשימה'} onPress={() => { if (sure !== d.id) setSure(d.id); else drop(d); }} />
          </View>
        </View>
      ))}
      {list.length === 0 && <Small color={B.ink}>הרשימה ריקה כרגע.</Small>}
      {!!stats?.sent && <Small>ב-90 הימים האחרונים {stats.sent === 1 ? 'נפתחה הזמנה אחת' : `נפתחו ${stats.sent} הזמנות`} בוואטסאפ. {stats.back === 0 ? `עוד לא נקבע ${stats.sent === 1 ? 'אחריה' : 'אחריהן'} תור.` : `${stats.sent === 1 ? 'אחריה' : stats.back === 1 ? 'אחרי אחת מהן' : `אחרי ${stats.back} מהן`} נקבע תור, ${money(stats.sum)}.`}</Small>}
    </Panel>
  );
}

/**
 * After the visit: everybody served is offered once, in the same words. There is no "skip": asking only
 * the pleased ones is against Google's rules, so whoever isn't asked just leaves the list after a week.
 */
function Reviews({ r, link, where, ask }: { r: NonNullable<ShopBoard['reviews']>; link: string; where: string; ask: (x: ShopAsk) => void }) {
  if (r.ask.length === 0 && !r.sent) return null;
  const shown = r.ask.slice(0, 8);
  return (
    <Panel style={{ gap: 8 }}>
      <H size={18}>לבקש ביקורת בגוגל</H>
      <Small>מי שקיבל שירות בשבוע האחרון ועוד לא נשאל. כל לקוח פעם אחת, כולם באותו נוסח: גוגל אוסרת לבקש רק ממי שהיה מרוצה. מי שלא נשאל יורד מהרשימה אחרי שבוע.</Small>
      {!link && r.ask.length > 0 && <Small color={B.ink}>קודם צריך את הקישור של העסק לכתיבת ביקורת בגוגל. מוסיפים אותו ב{where} ← שעות וכללים.</Small>}
      {!!link && shown.map((x) => (
        <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <View style={{ flex: 1 }}>
            <T w="500" style={{ color: B.ink }}>{x.name}</T>
            <Small>{x.what}, {dayLabel(dateOf(x.at))}</Small>
          </View>
          <Action kind="side" label="לבקש בוואטסאפ" onPress={() => ask(x)} />
        </View>
      ))}
      {!!link && r.ask.length > shown.length && <Small>ועוד {r.ask.length - shown.length}.</Small>}
      {!!r.sent && <Small>ב-30 הימים האחרונים {r.sent === 1 ? 'נפתחה בקשה אחת' : `נפתחו ${r.sent} בקשות`} בוואטסאפ. כמה ביקורות נכתבו, רואים רק בגוגל.</Small>}
    </Panel>
  );
}

/** Punch cards that ran out or passed their last day, still open: tell the customer, then close it. */
function Ended({ list, p, close }: { list: ShopCard[]; p: RepProfile; close: (c: ShopCard) => void }) {
  if (list.length === 0) return null;
  return (
    <Panel style={{ gap: 8 }}>
      <H size={18}>כרטיסיות שנגמרו</H>
      <Small>נספרים ביקורים שהתקיימו מאז שנפתחה. ביקור נוסף על אותו שירות כבר לא עליה.</Small>
      {list.map((c) => (
        <View key={c.id} style={{ gap: 6, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <T w="500" style={{ color: B.ink }}>{c.name}</T>
          <Small>{c.what}: נוצלו {c.used} מתוך {c.total}{c.over ? `, ועוד ${c.over === 1 ? 'ביקור אחד' : `${c.over} ביקורים`} אחרי שנגמרה` : ''}{c.until && c.used < c.total ? `. התוקף עבר ב-${day(c.until)}` : ''}.</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action kind="side" label="לעדכן בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${c.phone}?text=${encodeURIComponent(`היי ${c.name}, כאן ${p.name}. לעדכונך, הכרטיסייה (${c.what}, ${c.total} פעמים) ${c.used >= c.total ? 'נוצלה עד הסוף' : 'הגיעה לסוף התוקף'}.`)}`); }} />
            <Action kind="text" label="לסגור אותה" onPress={() => close(c)} />
          </View>
        </View>
      ))}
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
  const [cuts, setCuts] = useState(0);
  const [shifted, setShifted] = useState<ShopOrder | null>(null);
  const [person, setPerson] = useState(0); // 0 = everybody's days
  const team = board.shop.staff ?? [];
  const fresh = waiting(board);
  const fits = board.waits.filter((w) => (w.free ?? []).length > 0);
  // an appointment that started moves to "did they come?"; other things stay an hour after their time
  const ahead = board.next.filter((o) => o.status === 'confirmed' && o.starts_at && (o.kind === 'booking' ? Date.parse(o.starts_at) > Date.now() : Date.parse(o.ends_at ?? o.starts_at) > Date.now() - 36e5))
    .filter((o) => !person || o.kind === 'order' || o.seat === person);
  const passed = board.passed ?? [];
  const due = board.due ?? [];
  const now = board.recent.filter((o) => o.kind === 'order' && o.status === 'confirmed' && !o.starts_at);
  const days = [...new Set(ahead.map((o) => dateOf(o.starts_at as string)))];
  const tomorrow = dateOf(new Date(Date.now() + 864e5));
  const past = board.recent.filter((o) => ['done', 'declined', 'cancelled', 'noshow'].includes(o.status)).slice(0, 12);
  const act = async (body: Record<string, unknown>) => { await shop({ ...body, slug: me.slug, key: me.key }).catch(() => undefined); haptic.success(); await load(); };
  const soon = ahead.filter((o) => o.kind === 'booking' && o.phone && dateOf(o.starts_at as string) === tomorrow);
  const remind = (o: ShopOrder) => {
    wa(o, `היי ${o.name}, תזכורת מ${p.name}: ${what(o)}, ${when(o)}${atWho(withWhom(board.shop, o))}${board.shop.address ? `, ${board.shop.address}` : ''}.${o.here ? `\n${o.class_id ? 'לאשר הגעה או לבטל' : 'לאשר הגעה, להחליף שעה או לבטל'}: ${repLink(p.slug)}&here=${o.here}` : '\nאם משהו השתנה, אפשר לכתוב לי כאן.'}`);
    void act({ action: 'reminded', id: o.id });
  };
  const [dropped, setDropped] = useState<DropInfo | null>(null);
  const offer = (g: ShopGap, d: ShopDue) => {
    const whom = staffName(board.shop, g.seat);
    void Linking.openURL(`https://wa.me/${d.phone}?text=${encodeURIComponent(`היי ${d.name}, כאן ${p.name}. התפנה מקום ${onDay(g.date)} בין ${g.from} ל-${g.to}${whom ? ` אצל ${whom}` : ''}. עברו ${weeks(d.days)} מהתור האחרון (${d.what}). אם מתאים: ${repLink(p.slug)}&go=${d.ids.join(',')}&day=${g.date}&time=${g.from}${whom ? `&seat=${g.seat}` : ''}\nביקשת שנזכיר לך. אם לא צריך יותר, אפשר לכתוב לי.`)}`);
    void act({ action: 'invited', id: d.id });
  };
  const cancel = (o: ShopOrder, all: boolean, tell: boolean) => {
    if (tell) wa(o, `היי ${o.name}, כאן ${p.name}. התור ${when(o)} בוטל. אפשר לקבוע שעה אחרת כאן: ${repLink(p.slug)}`);
    setCuts((n) => n + 1); setShifted(null);
    void act({ action: 'unbook', id: o.id, all });
  };
  const shift = (o: ShopOrder) => (x: { date: string; time?: string; seat?: number }) => shop<{ times?: string[]; order?: ShopOrder }>({ action: 'shift', slug: me.slug, key: me.key, id: o.id, ...x });
  // the message goes from its own button: a window opened after waiting for the server is often blocked
  const moved = (o: ShopOrder, to: ShopOrder) => { setShifted({ ...to, here: o.here }); setCuts((n) => n + 1); void load(); };
  const invite = (d: ShopDue) => {
    void Linking.openURL(`https://wa.me/${d.phone}?text=${encodeURIComponent(`היי ${d.name}, כאן ${p.name}. עברו ${weeks(d.days)} מהתור האחרון (${d.what}). אם מתאים לקבוע שוב: ${repLink(p.slug)}${d.ids.length ? `&go=${d.ids.join(',')}` : ''}\nביקשת שנזכיר לך. אם לא צריך יותר, אפשר לכתוב לי.`)}`);
    void act({ action: 'invited', id: d.id });
  };
  const review = (x: ShopAsk) => {
    void Linking.openURL(`https://wa.me/${x.phone}?text=${encodeURIComponent(`היי ${x.name}, כאן ${p.name}. תודה שבחרת בנו. אם יש לך דקה, ביקורת קצרה בגוגל עוזרת לנו מאוד: ${board.shop.review}`)}`);
    void act({ action: 'review', id: x.id });
  };
  return (
    <View style={{ gap: 12 }}>
      {!!board.weekly && <WeekReport w={board.weekly} service={board.mode === 'service'} />}
      <Week w={board.week} />
      <Missed m={board.missed} />
      {!!board.shows && <Shows s={board.shows} />}
      {partnerAsks(board).map((x) => <PartnerAsk key={`p${x.id}`} x={x} me={me} load={load} />)}
      {fits.length > 0 && (
        <Panel style={{ gap: 10, borderWidth: 1, borderColor: B.green }}>
          <H size={18}>התפנה מקום למי שמחכה</H>
          <Small>רק שעות שהתפנו אחרי שנכנסו לרשימה, שמתאימות לשירות{team.length > 0 ? ' ולאיש הצוות שביקשו' : ''}. מי שקובע ראשון בקישור תופס.</Small>
          {fits.map((w) => {
            const free = w.free ?? [];
            const whom = w.seat ? staffName(board.shop, w.seat) : null;
            return (
              <View key={w.id} style={{ gap: 6 }}>
                <T style={{ color: B.ink }}>{w.name}, {w.what}{whom ? `, אצל ${whom}` : ''}: {dayLabel(w.date)} ב-{free.join(', ')}</T>
                <Action kind="side" label="להציע בוואטסאפ" style={{ alignSelf: 'flex-start' }} onPress={() => tell(w, `היי ${w.name}, כאן ${p.name}. התפנה מקום ${onDay(w.date)}${whom ? ` אצל ${whom}` : ''}, ל${w.what}: ${free.length === 1 ? `ב-${free[0]}` : `בשעות ${free.join(', ')}`}. מי שקובע ראשון תופס: ${repLink(p.slug)}&go=${w.ids}&day=${w.date}&time=${free[0]}${w.seat ? `&seat=${w.seat}` : ''}`)} />
              </View>
            );
          })}
        </Panel>
      )}
      {!!shifted?.starts_at && (
        <Panel style={{ gap: 8, borderWidth: 1, borderColor: B.green }}>
          <H size={18}>הועבר: {shifted.name}, {when(shifted)}{atWho(withWhom(board.shop, shifted))}</H>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {!!shifted.phone && <Action kind="side" label="לכתוב ללקוח בוואטסאפ על השינוי" onPress={() => wa(shifted, `היי ${shifted.name}, כאן ${p.name}. התור שלך הועבר: ${what(shifted)}, ${when(shifted)}${atWho(withWhom(board.shop, shifted))}${board.shop.address ? `, ${board.shop.address}` : ''}.${shifted.here ? `\nלאשר הגעה, להחליף שעה או לבטל: ${repLink(p.slug)}&here=${shifted.here}` : ''}`)} />}
            <Action kind="text" label="סגירה" onPress={() => setShifted(null)} />
          </View>
        </Panel>
      )}
      {!!dropped && <Dropped x={dropped} p={p} close={() => setDropped(null)} />}
      {board.mode === 'service' && <Gaps list={board.gaps ?? []} due={due} rules={board.shop} p={p} offer={offer} />}
      {board.mode === 'service' && <AddBooking p={p} me={me} items={board.items} team={team} cuts={cuts} address={board.shop.address} load={load} />}
      {board.mode === 'service' && <NewClass p={p} me={me} items={board.items} team={team} address={board.shop.address} load={load} />}
      {fresh.length === 0 && ahead.length === 0 && now.length === 0 && passed.length === 0 && <Panel><H size={18}>אין בקשות כרגע</H><Small>כשלקוח ישלח, זה יופיע כאן ותגיע התראה אם הפעלת אותה.</Small></Panel>}
      {fresh.map((o) => <Request key={o.id} o={{ ...o, here: board.next.find((x) => x.id === o.id)?.here }} me={me} p={p} load={load} from={sentBy(board, o)} seen={o.phone ? board.seen?.[o.phone] : undefined} who={withWhom(board.shop, o)} mine={o.phone ? board.notes?.[o.phone] : undefined} gifts={board.gifts} />)}
      <GiftAsks list={(board.gifts ?? []).filter((g) => g.status === 'asked')} p={p} me={me} act={act} load={load} />
      {passed.length > 0 && <Passed list={passed} mark={(id, status) => { void act({ action: 'decide', id, status }); }} />}
      {soon.length > 0 && <Tomorrow list={soon} remind={remind} />}
      <Due list={due} stats={board.invites} invite={invite} drop={(d) => { void act({ action: 'invited', id: d.id, stop: true }); }} />
      {!!board.reviews && <Reviews r={board.reviews} link={board.shop.review ?? ''} where={board.mode === 'service' ? 'שירותים' : 'פריטים'} ask={review} />}
      <Ended list={(board.cards ?? []).filter((c) => c.ended)} p={p} close={(c) => { void act({ action: 'uncard', id: c.id }); }} />
      {now.length > 0 && <H size={18}>בהכנה</H>}
      {now.map((o) => <Row key={o.id} o={o} onDone={() => { void act({ action: 'decide', id: o.id, status: 'done', reply: o.reply }); }} />)}
      {team.length > 1 && (days.length > 0 || person > 0) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[{ seat: 0, name: 'כולם' }, ...team].map((t) => <Action key={t.seat} kind={t.seat === person ? 'main' : 'side'} label={t.name} onPress={() => setPerson(t.seat)} style={{ paddingHorizontal: 12 }} />)}
        </View>
      )}
      {person > 0 && days.length === 0 && <Small>אין תורים קדימה אצל {staffName(board.shop, person)}.</Small>}
      {days.map((d) => (
        <View key={d} style={{ gap: 8 }}>
          <H size={18}>{dayLabel(d)}</H>
          {/* the people in a class are shown inside their session, not one by one */}
          {ahead.filter((o) => dateOf(o.starts_at as string) === d && !o.class_id).map((o) => (o.kind === 'class'
            ? <ClassCard key={o.id} o={o} people={board.next.filter((x) => x.class_id === o.id)} p={p} me={me} board={board} who={person ? null : staffName(board.shop, o.seat)} act={act} load={load} onDropped={setDropped} />
            : o.kind === 'block'
            ? (
              <Panel key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: B.ground, borderWidth: 1, borderColor: B.line, paddingVertical: 8 }}>
                <T style={{ flex: 1, color: B.soft }}>{timeOf(o.starts_at as string) === '00:00' && timeOf(o.ends_at as string) === '00:00' ? 'כל היום' : `${timeOf(o.starts_at as string)}-${timeOf(o.ends_at as string)}`} {o.note || 'חסום'}{team.length > 0 && !person ? `, ${staffName(board.shop, o.seat) ?? ''}` : ''}</T>
                <Action kind="text" label="לפתוח" onPress={() => { void act({ action: 'unblock', id: o.id }); }} />
              </Panel>
            )
            : <Row key={o.id} o={o} card={o.kind === 'booking' ? cardFor(board.cards, o) : undefined} onDone={o.kind === 'booking' ? undefined : () => { void act({ action: 'decide', id: o.id, status: 'done', reply: o.reply }); }}
                onRemind={soon.includes(o) ? () => remind(o) : undefined} onCancel={o.kind === 'booking' ? (all, tell) => cancel(o, all, tell) : undefined}
                shift={o.kind === 'booking' ? shift(o) : undefined} onMoved={(to) => moved(o, to)} who={person ? null : withWhom(board.shop, o)} team={team} mine={o.phone ? board.notes?.[o.phone] : undefined}
                onDeposit={(got) => { void act({ action: 'deposit', id: o.id, got }); }}
                more={<><HealthLine o={o} p={p} me={me} load={load} /><GiftOn o={o} gifts={board.gifts ?? []} act={act} /></>} />))}
        </View>
      ))}
      {board.waits.length > 0 && (
        <Panel style={{ gap: 8 }}>
          <H size={17}>מחכים שיתפנה</H>
          {board.waits.map((w) => (
            <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T style={{ flex: 1, color: B.ink }}>{dayLabel(w.date)}: {w.name}, {w.what}{w.seat && staffName(board.shop, w.seat) ? `, אצל ${staffName(board.shop, w.seat)}` : ''}</T>
              <Action kind="text" label="וואטסאפ" onPress={() => tell(w, `היי ${w.name}, כאן ${p.name}, לגבי ${w.what} ${onDay(w.date)}.`)} />
              <Action kind="text" label="להסיר" onPress={() => { void act({ action: 'unwait', id: w.id }); }} />
            </View>
          ))}
        </Panel>
      )}
      {board.mode === 'service' && p.status === 'live' && <Partners p={p} me={me} list={board.partners} load={load} />}
      {board.mode === 'service' && <Block me={me} team={team} load={load} />}
      {board.mode === 'service' && (
        <Panel style={{ gap: 8 }}>
          <H size={17}>לראות ביומן שלך</H>
          <Small>קישור שמוסיפים ל-Google Calendar ("יומנים אחרים", "מכתובת URL") או ליומן של אפל. התורים מופיעים שם לבד, ולפעמים מתעדכנים באיחור של כמה שעות.</Small>
          <CopyAction value={board.cal} label="להעתיק קישור ליומן" style={{ alignSelf: 'flex-start' }} />
          <Small>מי שיש לו את הקישור רואה את התורים, כולל שמות וטלפונים.</Small>
          {(board.cals ?? []).length > 0 && <Small color={B.ink}>לכל איש צוות יש קישור משלו, רק עם התורים שלו:</Small>}
          {(board.cals ?? []).map((c) => <CopyAction key={c.seat} value={c.url} label={`להעתיק את היומן של ${c.name}`} style={{ alignSelf: 'flex-start' }} />)}
        </Panel>
      )}
      <Gifts board={board} p={p} me={me} act={act} load={load} />
      <MonthExport me={me} service={board.mode === 'service'} />
      {past.length > 0 && <H size={17}>לפני כן</H>}
      {past.map((o) => <Small key={o.id}>{{ done: 'הסתיים', declined: 'נדחה', cancelled: o.cancelled_by === 'business' ? 'ביטלת' : 'בוטל', noshow: 'לא הגיעו', new: '', confirmed: '' }[o.status]}: {o.name}, {what(o)}, {o.starts_at ? when(o) : ago(o.created_at)}</Small>)}
    </View>
  );
}

type Shift = (x: { date: string; time?: string; seat?: number }) => Promise<{ times?: string[]; order?: ShopOrder }>;
type Team = NonNullable<ShopRules['staff']>;
/** With a team: whose. `all` adds a first choice for "anybody" (or "everybody"). */
function People({ team, seat, set, all }: { team: Team; seat: number; set: (s: number) => void; all?: string }) {
  if (team.length < 2 && !all) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {[...(all ? [{ seat: 0, name: all }] : []), ...team].map((t) => <Action key={t.seat} kind={t.seat === seat ? 'main' : 'side'} label={t.name} onPress={() => set(t.seat)} style={{ paddingHorizontal: 12 }} />)}
    </View>
  );
}
/** The customer's open punch card, when this appointment is one of its services. */
export const cardFor = (cards: ShopCard[] | undefined, o: { phone: string | null; lines: { id?: number }[] }) =>
  (o.phone ? cards?.find((c) => c.phone === o.phone && o.lines.some((l) => !!l.id && c.items.includes(l.id))) : undefined);
/** "בכרטיסייה: נוצלו 4 מתוך 10", or that it ran out, so the owner knows whether to charge. */
export const cardLine = (c: ShopCard) => (c.ended
  ? `הכרטיסייה נגמרה (${c.used} מתוך ${c.total}${c.until && c.used < c.total ? `, התוקף עבר ב-${day(c.until)}` : ''}). הביקור הזה לא עליה.`
  : `בכרטיסייה: נוצלו ${c.used} מתוך ${c.total}.`);
const day = (date: string) => { const [, m, d] = date.split('-').map(Number); return `${d}.${m}`; };

function Row({ o, card, onDone, onRemind, onCancel, shift, onMoved, who, team = [], mine, onDeposit, more }: { o: ShopOrder; card?: ShopCard; onDeposit?: (got: boolean) => void; onDone?: () => void; onRemind?: () => void; onCancel?: (all: boolean, tell: boolean) => void; shift?: Shift; onMoved?: (to: ShopOrder) => void; who?: string | null; team?: Team; mine?: string; more?: React.ReactNode }) {
  const [sure, setSure] = useState(false);
  const [moving, setMoving] = useState(false);
  return (
    <Panel style={{ gap: 4, paddingVertical: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!!o.starts_at && <T w="600" style={{ color: B.green }}>{timeOf(o.starts_at)}</T>}
        <T w="500" style={{ flex: 1, color: B.ink }}>{o.name}</T>
        <T style={{ color: B.ink }}>{sum(o)}</T>
      </View>
      <Small>{[who ? `אצל ${who}` : '', what(o), o.how === 'delivery' ? `משלוח: ${o.address}` : o.how === 'pickup' ? 'איסוף' : '', o.series ? 'תור קבוע' : '', o.note].filter(Boolean).join(' · ')}</Small>
      {!!movedBy(o) && <Small color={B.amber}>{movedBy(o)}</Small>}
      {!!mine && <Small color={B.ink}>ההערה שלך: {mine}</Small>}
      {!!card && <Small color={card.ended ? B.amber : B.green}>{cardLine(card)}</Small>}
      {!!onDeposit && <Deposit o={o} mark={onDeposit} />}
      {more}
      {o.coming_at ? <Small color={B.green}>אישרו הגעה {ago(o.coming_at)}</Small> : !!o.reminded_at && <Small>תזכורת נפתחה בוואטסאפ {ago(o.reminded_at)}</Small>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
        {!!o.phone && <Action kind="text" label={prettyPhone(o.phone)} onPress={() => { void Linking.openURL(`tel:+${o.phone}`); }} />}
        {onRemind && <Action kind="text" label={o.reminded_at ? 'לשלוח שוב' : 'לשלוח תזכורת'} onPress={onRemind} />}
        {onDone && <Action kind="text" label="הסתיים" onPress={onDone} />}
        {shift && !moving && !sure && <Action kind="text" label="להזיז" onPress={() => setMoving(true)} />}
        {onCancel && !sure && !moving && <Action kind="text" label="לבטל" onPress={() => setSure(true)} />}
      </View>
      {shift && moving && <MoveBox o={o} shift={shift} team={team} close={() => setMoving(false)} done={(to) => { setMoving(false); onMoved?.(to); }} />}
      {onCancel && sure && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action kind="danger" label="לבטל את התור" onPress={() => { setSure(false); onCancel(false, false); }} />
          {!!o.phone && <Action kind="side" label="לבטל ולכתוב בוואטסאפ" onPress={() => { setSure(false); onCancel(false, true); }} />}
          {!!o.series && <Action kind="side" label="לבטל גם את הקבועים הבאים" onPress={() => { setSure(false); onCancel(true, false); }} />}
          <Action kind="text" label="לא" onPress={() => setSure(false)} />
        </View>
      )}
    </Panel>
  );
}

/** Another time for an appointment, or another person at the same time: the free times of a day, or any hour the owner writes. */
function MoveBox({ o, shift, team, close, done }: { o: ShopOrder; shift: Shift; team: Team; close: () => void; done: (to: ShopOrder) => void }) {
  const days = Array.from({ length: 14 }, (_, i) => dateOf(new Date(Date.now() + i * 864e5)));
  const was = o.starts_at as string;
  const [day, setDay] = useState(Math.max(0, days.indexOf(dateOf(was))));
  const [seat, setSeat] = useState(o.seat);
  const [times, setTimes] = useState<string[] | null>(null);
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const staffed = team.length > 0;
  useEffect(() => {
    let live = true;
    setTimes(null);
    shift({ date: days[day], seat: staffed ? seat : undefined }) // its own hour is "another time" only with another person
      .then((r) => { if (live) setTimes((r.times ?? []).filter((t) => seat !== o.seat || !(days[day] === dateOf(was) && t === timeOf(was)))); })
      .catch(() => { if (live) setTimes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, seat]);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await shift({ date: days[day], time: time.trim().padStart(5, '0'), seat: staffed ? seat : undefined });
      haptic.success();
      if (r.order) done(r.order);
    } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };
  return (
    <View style={{ gap: 8, marginTop: 6 }}>
      <Small color={B.ink}>להעביר ל:</Small>
      {staffed && <People team={team} seat={seat} set={(s) => { setSeat(s); setTime(''); }} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {days.map((d, i) => <Action key={d} kind={i === day ? 'main' : 'side'} label={dayLabel(d)} onPress={() => { setDay(i); setTime(''); }} style={{ paddingHorizontal: 12 }} />)}
      </View>
      {times === null ? <Small>בודק שעות פנויות…</Small> : times.length === 0
        ? <Small>אין ביום הזה שעה פנויה בשעות הפתיחה. אפשר לכתוב שעה אחרת.</Small>
        : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {times.map((t) => <Action key={t} kind={t === time ? 'main' : 'side'} label={t} onPress={() => setTime(t)} style={{ paddingHorizontal: 10, minWidth: 64 }} />)}
          </View>
        )}
      <Field label="שעה" value={time} onChangeText={setTime} placeholder="16:30" maxLength={5} keyboardType="numbers-and-punctuation" />
      <Oops text={err} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label={busy ? 'מעביר…' : time ? `להעביר ל-${time.trim()}` : 'להעביר'} disabled={busy || !/^\d{1,2}:\d{2}$/.test(time.trim())} onPress={() => { void save(); }} />
        <Action kind="text" label="לא" onPress={close} />
      </View>
    </View>
  );
}

const short = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;
const EVERY: [number, string][] = [[0, 'פעם אחת'], [1, 'כל שבוע'], [2, 'כל שבועיים'], [3, 'כל 3 שבועות'], [4, 'כל 4 שבועות'], [6, 'כל 6 שבועות']];

/** An appointment made by phone or in person: into the same calendar, so nothing is booked twice. */
function AddBooking({ p, me, items, team, cuts, address, load }: { p: RepProfile; me: ManagedRep; items: ShopBoard['items']; team: Team; cuts: number; address: string; load: () => Promise<void> }) {
  const services = items.filter((x) => x.kind === 'service' && x.state === 'on' && !x.cap); // a class has sessions of its own
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<number[]>([]);
  const [chosen, setSeat] = useState(0); // 0 = whoever does it and is free
  const able = team.filter((t) => !ids.some((id) => t.not.includes(id)));
  const seat = able.some((t) => t.seat === chosen) ? chosen : 0;
  const [day, setDay] = useState(0);
  const [times, setTimes] = useState<string[] | null>(null);
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [every, setEvery] = useState(0);
  const [count, setCount] = useState('6');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ made: NonNullable<ShopBooked['made']>; skipped: NonNullable<ShopBooked['skipped']>; name: string; phone: string; what: string } | null>(null);
  const days = Array.from({ length: 14 }, (_, i) => dateOf(new Date(Date.now() + i * 864e5)));
  const key = ids.join(',');
  useEffect(() => { // the free times of that day for these services; the owner may still write any other time
    if (!on || !key) { setTimes(null); return undefined; }
    let live = true;
    setTimes(null);
    shop<ShopBooked>({ action: 'book', slug: me.slug, key: me.key, lines: key.split(',').map((id) => ({ id: Number(id) })), date: days[day], seat: seat || undefined })
      .then((r) => { if (live) setTimes(r.times ?? []); }).catch(() => { if (live) setTimes([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, key, day, seat, me.slug, me.key]);
  useEffect(() => { setDone(null); }, [cuts]); // after a cancel the confirmation would list dates that are gone
  if (!on) {
    return (
      <View style={{ gap: 12 }}>
        {done && done.made.length > 0 && <Booked x={done} p={p} team={team} address={address} close={() => setDone(null)} />}
        <Action kind="side" label="תור שנקבע בטלפון" onPress={() => { setOn(true); setDone(null); }} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  const what = services.filter((s) => ids.includes(s.id)).map((s) => s.name).join(' + ');
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await shop<ShopBooked>({ action: 'book', slug: me.slug, key: me.key, lines: ids.map((id) => ({ id })), date: days[day], time: time.trim().padStart(5, '0'), name, phone, every, count: Number(count) || 1, seat: seat || undefined });
      haptic.success();
      await load();
      setDone({ made: r.made ?? [], skipped: r.skipped ?? [], name: name.trim(), phone: phone.replace(/\D/g, ''), what });
      setOn(false); setName(''); setPhone(''); setTime(''); setEvery(0);
    } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <Panel style={{ gap: 10 }}>
      <H size={18}>תור שנקבע בטלפון</H>
      <Small>נכנס ליומן כמו כל תור, כך שאף אחד לא יקבע על אותה שעה, ומקבל תזכורת אם יש טלפון.</Small>
      {services.length === 0 ? <Small color={B.amber}>קודם צריך שירות אחד לפחות בטאב שירותים.</Small> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {services.map((s) => <Action key={s.id} kind={ids.includes(s.id) ? 'main' : 'side'} label={s.name} onPress={() => setIds(ids.includes(s.id) ? ids.filter((x) => x !== s.id) : [...ids, s.id])} style={{ paddingHorizontal: 12 }} />)}
        </View>
      )}
      {team.length > 1 && ids.length > 0 && (able.length === 0
        ? <Small color={B.amber}>אף אחד בצוות לא מסומן על כל השירותים האלה ביחד. אפשר לקבוע בכל זאת, או לסמן בהגדרות הצוות.</Small>
        : <People team={able} seat={seat} set={setSeat} all="לא משנה" />)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {days.map((d, i) => <Action key={d} kind={i === day ? 'main' : 'side'} label={dayLabel(d)} onPress={() => setDay(i)} style={{ paddingHorizontal: 12 }} />)}
      </View>
      {ids.length > 0 && (times === null ? <Small>בודק שעות פנויות…</Small> : times.length === 0
        ? <Small>אין ביום הזה שעה פנויה בשעות הפתיחה. אפשר לכתוב שעה אחרת.</Small>
        : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {times.map((t) => <Action key={t} kind={t === time ? 'main' : 'side'} label={t} onPress={() => setTime(t)} style={{ paddingHorizontal: 10, minWidth: 64 }} />)}
          </View>
        ))}
      <Field label="שעה" value={time} onChangeText={setTime} placeholder="16:30" maxLength={5} keyboardType="numbers-and-punctuation" />
      <Field label="שם" value={name} onChangeText={setName} maxLength={60} />
      <Field label="טלפון (לא חובה, אבל בלעדיו אין תזכורת)" value={phone} onChangeText={setPhone} maxLength={20} keyboardType="phone-pad" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EVERY.map(([n, l]) => <Action key={n} kind={n === every ? 'main' : 'side'} label={l} onPress={() => setEvery(n)} style={{ paddingHorizontal: 12 }} />)}
      </View>
      {every > 0 && <Field label="כמה פעמים (עד 12)" value={count} onChangeText={setCount} maxLength={2} keyboardType="number-pad" />}
      <Oops text={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Action label={busy ? 'שומר…' : 'לקבוע'} disabled={busy || ids.length === 0 || !/^\d{1,2}:\d{2}$/.test(time.trim()) || name.trim().length < 2} onPress={() => { void save(); }} />
        <Action kind="side" label="סגירה" onPress={() => setOn(false)} />
      </View>
    </Panel>
  );
}

/** What was just booked, and the confirmation to send. */
function Booked({ x, p, team, address, close }: { x: { made: NonNullable<ShopBooked['made']>; skipped: NonNullable<ShopBooked['skipped']>; name: string; phone: string; what: string }; p: RepProfile; team: Team; address: string; close: () => void }) {
  const first = x.made[0];
  const at = `${dayLabel(dateOf(first.starts_at))} ב-${timeOf(first.starts_at)}${atWho(team.find((t) => t.seat === first.seat)?.name ?? null)}`;
  const text = `היי ${x.name}, כאן ${p.name}. נקבע לך תור: ${x.what}, ${at}${address ? `, ${address}` : ''}.${x.made.length > 1 ? `\nוגם: ${x.made.slice(1).map((m) => short(dateOf(m.starts_at))).join(', ')}, באותה שעה.` : ''}\nלאשר הגעה, להחליף שעה או לבטל: ${repLink(p.slug)}&here=${first.here}`;
  return (
    <Panel style={{ gap: 8, borderWidth: 1, borderColor: B.green }}>
      <H size={18}>{x.made.length === 1 ? `נקבע: ${x.name}, ${at}` : `נקבעו ${x.made.length} תורים ל${x.name}`}</H>
      {x.made.length > 1 && <Small color={B.ink}>{x.made.map((m) => short(dateOf(m.starts_at))).join(', ')}, ב-{timeOf(first.starts_at)}</Small>}
      {x.skipped.length > 0 && <Small color={B.amber}>לא נקבע: {x.skipped.map((s) => `${short(s.date)} (${s.why === 'taken' ? 'תפוס' : 'תאריך לא אפשרי'})`).join(', ')}</Small>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {x.phone.length >= 9 && <Action kind="side" label="לשלוח אישור בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${x.phone.startsWith('0') ? `972${x.phone.slice(1)}` : x.phone}?text=${encodeURIComponent(text)}`); }} />}
        <Action kind="text" label="סגירה" onPress={close} />
      </View>
    </Panel>
  );
}

/** "24.12" or "24.12.27" as a date; without a year, the next time that day comes. */
const readDate = (v: string): string | null => {
  const m = v.trim().match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2}|\d{4}))?$/);
  if (!m) return null;
  const today = dateOf(new Date());
  const make = (y: number) => `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const ok = (d: string) => Number.isFinite(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
  const year = Number(today.slice(0, 4));
  const d = m[3] ? make(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : make(make(year) < today ? year + 1 : year);
  return ok(d) ? d : null;
};

function Block({ me, team, load }: { me: ManagedRep; team: Team; load: () => Promise<void> }) {
  const [on, setOn] = useState(false);
  const [kind, setKind] = useState<'hours' | 'days'>('hours');
  const [seat, setSeat] = useState(0); // 0 = everybody
  const [day, setDay] = useState(0);
  const [from, setFrom] = useState('13:00');
  const [to, setTo] = useState('14:00');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState<{ made: number; busy: string[] } | null>(null);
  if (!on) return <Action kind="side" label="לחסום שעות או ימים" onPress={() => { setOn(true); setLeft(null); }} style={{ alignSelf: 'flex-start' }} />;
  const days = Array.from({ length: 8 }, (_, i) => dateOf(new Date(Date.now() + i * 864e5)));
  const [a, z] = [readDate(first), readDate(last || first)];
  const span = a && z ? Math.round((Date.parse(z) - Date.parse(a)) / 864e5) + 1 : 0;
  const badSpan = kind === 'days' && !!first && (!a || !z || span < 1 || span > 31);
  const save = async () => {
    setErr(null);
    try {
      if (kind === 'hours') {
        await shop({ action: 'block', slug: me.slug, key: me.key, date: days[day], from: from.padStart(5, '0'), to: to.padStart(5, '0'), note, seat: seat || undefined });
        haptic.success(); setOn(false);
      } else {
        // whole days; a day that already has an appointment stays open, and is named
        const r = await shop<{ made: number; busy: string[] }>({ action: 'block', slug: me.slug, key: me.key, date: a, until: z, note, seat: seat || undefined });
        haptic.success(); setLeft(r);
      }
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Panel style={{ gap: 10 }}>
      <H size={17}>לחסום שעות או ימים</H>
      <Choice value={kind} onChange={(v) => { setKind(v); setLeft(null); }} options={[{ v: 'hours', label: 'שעות ביום אחד' }, { v: 'days', label: 'ימים שלמים (חופשה)' }]} />
      {team.length > 1 && <People team={team} seat={seat} set={setSeat} all="כולם" />}
      {kind === 'hours' ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {days.map((d, i) => <Action key={d} kind={i === day ? 'main' : 'side'} label={dayLabel(d)} onPress={() => setDay(i)} style={{ paddingHorizontal: 12 }} />)}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="משעה" value={from} onChangeText={setFrom} /></View>
            <View style={{ flex: 1 }}><Field label="עד שעה" value={to} onChangeText={setTo} /></View>
          </View>
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="מתאריך" value={first} onChangeText={(v) => { setFirst(v); setLeft(null); }} placeholder="24.12" keyboardType="numbers-and-punctuation" /></View>
            <View style={{ flex: 1 }}><Field label="עד תאריך (כולל)" value={last} onChangeText={(v) => { setLast(v); setLeft(null); }} placeholder={first || '31.12'} keyboardType="numbers-and-punctuation" /></View>
          </View>
          <Small color={badSpan ? B.amber : B.soft}>{badSpan ? 'לכתוב תאריך כמו 24.12. עד 31 ימים בכל פעם.' : a && z && span > 0 ? `${span === 1 ? 'יום אחד' : `${span} ימים`}: ${short(a)}${span > 1 ? `-${short(z)}` : ''}. אף אחד לא יוכל לקבוע בהם${seat ? ` אצל ${team.find((t) => t.seat === seat)?.name ?? ''}` : ''}.` : 'תורים שכבר נקבעו נשארים. יום שיש בו תור לא נחסם, ויופיע כאן ברשימה.'}</Small>
        </>
      )}
      <Field label="למה (רק בשבילך)" value={note} onChangeText={setNote} maxLength={100} placeholder={kind === 'days' ? 'חופשה' : undefined} />
      {!!left && (
        <Small color={left.busy.length ? B.amber : B.green}>
          {left.made > 0 ? 'נחסם. ' : ''}{left.busy.length ? `בימים האלה כבר יש משהו ביומן (תור או חסימה), ולכן הם לא נחסמו: ${left.busy.map(short).join(', ')}. אפשר להזיז את התורים ולחסום אותם שוב.` : 'כל הימים נחסמו.'}
        </Small>
      )}
      <Oops text={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Action label="לחסום" disabled={kind === 'days' && (!a || badSpan)} onPress={() => { void save(); }} />
        <Action kind="side" label="סגירה" onPress={() => setOn(false)} />
      </View>
    </Panel>
  );
}

/* ───────── group classes ───────── */

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));
type Act = (body: Record<string, unknown>) => Promise<void>;
interface DropInfo { what: string; n: number; people: { id: number; name: string; phone: string | null; starts_at: string }[] }

/** A class was cancelled: the people who had a place, a message to each. */
function Dropped({ x, p, close }: { x: DropInfo; p: RepProfile; close: () => void }) {
  const [sent, setSent] = useState<number[]>([]);
  const reach = x.people.filter((m) => m.phone);
  return (
    <Panel style={{ gap: 8, borderWidth: 1, borderColor: '#EBCF8E' }}>
      <H size={18}>{x.n === 1 ? `בוטל: ${x.what}` : `בוטלו ${x.n} מפגשים: ${x.what}`}</H>
      <Small color={B.ink}>{x.people.length === 0 ? 'לא היו רשומים.' : `${x.people.length === 1 ? 'הרשמה אחת בוטלה' : `${x.people.length} הרשמות בוטלו`}. כדאי לכתוב לכל אחד:`}</Small>
      {reach.map((m) => (
        <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 6 }}>
          <T style={{ flex: 1, color: sent.includes(m.id) ? B.soft : B.ink }}>{m.name}, {at(m.starts_at)}</T>
          <Action kind="side" label={sent.includes(m.id) ? 'לפתוח שוב' : 'לכתוב בוואטסאפ'} onPress={() => {
            setSent([...sent, m.id]);
            void Linking.openURL(`https://wa.me/${m.phone}?text=${encodeURIComponent(`היי ${m.name}, כאן ${p.name}. מצטערים, ${x.what} ${at(m.starts_at)} בוטל. אפשר להירשם למפגש אחר כאן: ${repLink(p.slug)}`)}`);
          }} />
        </View>
      ))}
      {x.people.length > reach.length && <Small>{x.people.length - reach.length === 1 ? 'לאחד מהם' : `ל-${x.people.length - reach.length} מהם`} אין טלפון.</Small>}
      <Action kind="text" label="סגירה" onPress={close} style={{ alignSelf: 'flex-start' }} />
    </Panel>
  );
}

/** A session of a group class: who has a place, how many are left, and what the owner can do with it. */
function ClassCard({ o, people, p, me, board, who, act, load, onDropped }: { o: ShopOrder; people: ShopOrder[]; p: RepProfile; me: ManagedRep; board: ShopBoard; who: string | null; act: Act; load: () => Promise<void>; onDropped: (x: DropInfo) => void }) {
  const [open, setOpen] = useState<'add' | 'cap' | 'drop' | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [places, setPlaces] = useState(String(o.cap ?? ''));
  const [added, setAdded] = useState<{ name: string; phone: string | null; here: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cap = o.cap ?? 0;
  const left = Math.max(0, cap - people.length);
  const teacher = atWho(staffName(board.shop, o.seat));
  const where = board.shop.address ? `, ${board.shop.address}` : '';
  const run = async (job: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await job(); haptic.success(); setOpen(null); await load(); } catch (e) { haptic.warning(); setErr(said(e)); }
    setBusy(false);
  };
  const enroll = () => run(async () => {
    const r = await shop<{ order: ShopOrder; here: string }>({ action: 'enroll', slug: me.slug, key: me.key, id: o.id, name: name.trim(), phone: phone.trim() });
    setAdded({ name: r.order.name, phone: r.order.phone, here: r.here }); setName(''); setPhone('');
  });
  const drop = (all: boolean) => run(async () => {
    const r = await shop<{ n: number; people: DropInfo['people'] }>({ action: 'unclass', slug: me.slug, key: me.key, id: o.id, all });
    onDropped({ what: what(o), n: r.n, people: r.people });
  });
  const share = `${what(o)} אצל ${p.name}: ${when(o)}${teacher}${where}. ${left === 1 ? 'נשאר מקום אחד' : `נשארו ${left} מקומות`}, ${money(o.total)}${o.open_total ? ' ועוד בתיאום' : ''}. להרשמה: ${repLink(p.slug)}&class=${o.id}`;
  return (
    <Panel style={{ gap: 6, paddingVertical: 12, borderWidth: 1, borderColor: B.line }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <T w="600" style={{ color: B.green }}>{timeOf(o.starts_at as string)}</T>
        <T w="500" style={{ flex: 1, color: B.ink }}>שיעור: {what(o)}</T>
        <T style={{ color: left === 0 ? B.amber : B.ink }}>{people.length} מתוך {cap}</T>
      </View>
      <Small>{[who ? `אצל ${who}` : '', `${money(o.total)}${o.open_total ? ' ועוד בתיאום' : ''} לאדם`, left === 0 ? 'מלא' : left === 1 ? 'נשאר מקום אחד' : `נשארו ${left} מקומות`, o.series ? 'שיעור קבוע' : '', o.note].filter(Boolean).join(' · ')}</Small>
      {people.map((x) => <Member key={x.id} x={x} o={o} p={p} card={cardFor(board.cards, x)} mine={x.phone ? board.notes?.[x.phone] : undefined} act={act}
        more={<><HealthLine o={x} p={p} me={me} load={load} /><GiftOn o={x} gifts={board.gifts ?? []} act={act} /></>} />)}
      {people.length === 0 && <Small>עוד אין רשומים.</Small>}
      {!!added && (
        <View style={{ gap: 6 }}>
          <Small color={B.green}>{added.name} ברשימה.</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {!!added.phone && <Action kind="side" label="לשלוח אישור בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${added.phone}?text=${encodeURIComponent(`היי ${added.name}, כאן ${p.name}. נרשמת ל${what(o)}, ${when(o)}${teacher}${where}.\nלאשר הגעה או לבטל: ${repLink(p.slug)}&here=${added.here}`)}`); }} />}
            <Action kind="text" label="סגירה" onPress={() => setAdded(null)} />
          </View>
        </View>
      )}
      {open === 'add' && (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Field label="שם" value={name} onChangeText={setName} maxLength={60} />
          <Field label="טלפון (לא חובה, אבל בלעדיו אין תזכורת)" value={phone} onChangeText={setPhone} maxLength={20} keyboardType="phone-pad" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Action label={busy ? 'רושם…' : 'לרשום'} disabled={busy || name.trim().length < 2} onPress={() => { void enroll(); }} />
            <Action kind="text" label="לא" onPress={() => setOpen(null)} />
          </View>
        </View>
      )}
      {open === 'cap' && (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Field label="כמה מקומות במפגש הזה" value={places} onChangeText={setPlaces} keyboardType="number-pad" maxLength={3} hint={`רשומים עכשיו: ${people.length}. אי אפשר פחות מזה.`} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Action label="לשמור" disabled={busy || !(Number(places) >= Math.max(1, people.length) && Number(places) <= 200)} onPress={() => { void run(async () => { await shop({ action: 'recap', slug: me.slug, key: me.key, id: o.id, cap: Number(places) }); }); }} />
            <Action kind="text" label="לא" onPress={() => setOpen(null)} />
          </View>
        </View>
      )}
      {open === 'drop' && (
        <View style={{ gap: 6, marginTop: 4 }}>
          <Small color={B.ink}>{people.length ? `${people.length === 1 ? 'ההרשמה תבוטל' : `כל ${people.length} ההרשמות יבוטלו`}, ואחר כך תופיע למעלה רשימה עם הודעה לכל אחד.` : 'אין רשומים, אז אין למי להודיע.'}</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action kind="danger" label="לבטל את השיעור" disabled={busy} onPress={() => { void drop(false); }} />
            {!!o.series && <Action kind="side" label="לבטל גם את המפגשים הבאים" disabled={busy} onPress={() => { void drop(true); }} />}
            <Action kind="text" label="לא" onPress={() => setOpen(null)} />
          </View>
        </View>
      )}
      <Oops text={err} />
      {!open && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
          {left > 0 && <Action kind="text" label="לרשום מישהו" onPress={() => { setOpen('add'); setAdded(null); }} />}
          {left > 0 && <Action kind="text" label="לשתף בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(share)}`); }} />}
          <Action kind="text" label="מקומות" onPress={() => { setPlaces(String(cap)); setOpen('cap'); }} />
          <Action kind="text" label="לבטל את השיעור" onPress={() => setOpen('drop')} />
        </View>
      )}
    </Panel>
  );
}

/** One person with a place in a session. */
function Member({ x, o, p, card, mine, act, more }: { x: ShopOrder; o: ShopOrder; p: RepProfile; card?: ShopCard; mine?: string; act: Act; more?: React.ReactNode }) {
  const [sure, setSure] = useState(false);
  return (
    <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <T style={{ flex: 1, color: B.ink }}>{x.name}{x.status === 'new' ? ', מחכה לאישור שלך' : ''}</T>
        {!!x.phone && <Action kind="text" label={prettyPhone(x.phone)} onPress={() => { void Linking.openURL(`tel:+${x.phone}`); }} />}
        {!sure && <Action kind="text" label="לבטל" onPress={() => setSure(true)} />}
      </View>
      {x.coming_at ? <Small color={B.green}>אישרו הגעה {ago(x.coming_at)}</Small> : !!x.reminded_at && <Small>תזכורת נפתחה בוואטסאפ {ago(x.reminded_at)}</Small>}
      {!!x.note && <Small color={B.ink}>״{x.note}״</Small>}
      {!!mine && <Small color={B.ink}>ההערה שלך: {mine}</Small>}
      {!!card && <Small color={card.ended ? B.amber : B.green}>{cardLine(card)}</Small>}
      <Deposit o={x} mark={(got) => { void act({ action: 'deposit', id: x.id, got }); }} />
      {more}
      {sure && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action kind="danger" label="לבטל את המקום" onPress={() => { setSure(false); void act({ action: 'unbook', id: x.id }); }} />
          {!!x.phone && <Action kind="side" label="לבטל ולכתוב בוואטסאפ" onPress={() => { setSure(false); wa(x, `היי ${x.name}, כאן ${p.name}. המקום שלך ב${what(o)}, ${when(o)}, בוטל.`); void act({ action: 'unbook', id: x.id }); }} />}
          <Action kind="text" label="לא" onPress={() => setSure(false)} />
        </View>
      )}
    </View>
  );
}

/** Sessions of a group class: once, or every week or few. Each holds the hour of whoever gives it. */
function NewClass({ p, me, items, team, address, load }: { p: RepProfile; me: ManagedRep; items: ShopBoard['items']; team: Team; address: string; load: () => Promise<void> }) {
  const classes = items.filter((x) => x.kind === 'service' && x.state === 'on' && !!x.cap);
  const [on, setOn] = useState(false);
  const [pick, setPick] = useState(0);
  const [chosen, setSeat] = useState(0); // 0 = whoever gives it and is free
  const [day, setDay] = useState(0);
  const [time, setTime] = useState('');
  const [places, setPlaces] = useState('');
  const [every, setEvery] = useState(0);
  const [count, setCount] = useState('8');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ made: { id: number; starts_at: string; seat: number }[]; skipped: NonNullable<ShopBooked['skipped']>; what: string; cap: number; price: string; every: number } | null>(null);
  if (classes.length === 0) return null;
  const it = classes.find((x) => x.id === pick) ?? (classes.length === 1 ? classes[0] : undefined);
  const able = team.filter((t) => !it || !t.not.includes(it.id));
  const seat = able.some((t) => t.seat === chosen) ? chosen : 0;
  const days = Array.from({ length: 14 }, (_, i) => dateOf(new Date(Date.now() + i * 864e5)));
  const cap = Number(places.replace(/\D/g, '')) || it?.cap || 0;
  const save = async () => {
    if (!it) return;
    setBusy(true); setErr(null);
    try {
      const r = await shop<{ made: { id: number; starts_at: string; seat: number }[]; skipped: NonNullable<ShopBooked['skipped']> }>({
        action: 'class', slug: me.slug, key: me.key, item: it.id, date: days[day], time: time.trim().padStart(5, '0'), seat: seat || undefined, cap, every, count: every ? Number(count) || 1 : 1,
      });
      haptic.success();
      await load();
      setDone({ made: r.made, skipped: r.skipped, what: it.name, cap, price: it.price === null ? 'המחיר בתיאום' : `${money(it.price)} לאדם`, every });
      setOn(false); setTime(''); setPlaces('');
    } catch (e) { haptic.warning(); setErr(said(e)); }
    setBusy(false);
  };
  if (!on) {
    const first = done?.made[0];
    const whom = first ? atWho(team.find((t) => t.seat === first.seat)?.name ?? null) : '';
    const often = EVERY.find(([n]) => n === done?.every)?.[1] ?? '';
    return (
      <View style={{ gap: 12 }}>
        {!!done && !!first && (
          <Panel style={{ gap: 8, borderWidth: 1, borderColor: B.green }}>
            <H size={18}>{done.made.length === 1 ? `נפתח: ${done.what}, ${at(first.starts_at)}${whom}` : `נפתחו ${done.made.length} מפגשים: ${done.what}`}</H>
            {done.made.length > 1 && <Small color={B.ink}>{done.made.map((m) => short(dateOf(m.starts_at))).join(', ')}, ב-{timeOf(first.starts_at)}{whom}</Small>}
            {done.skipped.length > 0 && <Small color={B.amber}>לא נפתח: {done.skipped.map((s) => `${short(s.date)} (${s.why === 'taken' ? 'השעה תפוסה' : 'תאריך לא אפשרי'})`).join(', ')}</Small>}
            <Small>לקוחות רואים את המפגשים בקטלוג ונרשמים בעצמם. אפשר גם לשלוח להם קישור.</Small>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action kind="side" label="לשתף בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${done.what} אצל ${p.name}: ${done.made.length > 1 ? `${often}, החל מ` : ''}${at(first.starts_at)}${whom}${address ? `, ${address}` : ''}. ${done.cap} מקומות, ${done.price}. להרשמה: ${repLink(p.slug)}&class=${first.id}`)}`); }} />
              <Action kind="text" label="סגירה" onPress={() => setDone(null)} />
            </View>
          </Panel>
        )}
        <Action kind="side" label="שיעור קבוצתי חדש" onPress={() => { setOn(true); setDone(null); }} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  return (
    <Panel style={{ gap: 10 }}>
      <H size={18}>שיעור קבוצתי חדש</H>
      <Small>המפגש תופס את השעה של מי שמעביר אותו, כך שלא ייקבע עליה תור אחר. לקוחות רואים כמה מקומות נשארו ונרשמים בעצמם.</Small>
      {classes.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {classes.map((c) => <Action key={c.id} kind={it?.id === c.id ? 'main' : 'side'} label={c.name} onPress={() => setPick(c.id)} style={{ paddingHorizontal: 12 }} />)}
        </View>
      )}
      {team.length > 1 && !!it && (able.length === 0
        ? <Small color={B.amber}>אף אחד בצוות לא מסומן על השיעור הזה. אפשר לפתוח בכל זאת, או לסמן בהגדרות הצוות.</Small>
        : <People team={able} seat={seat} set={setSeat} all="מי שפנוי" />)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {days.map((d, i) => <Action key={d} kind={i === day ? 'main' : 'side'} label={dayLabel(d)} onPress={() => setDay(i)} style={{ paddingHorizontal: 12 }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="שעה" value={time} onChangeText={setTime} placeholder="18:00" maxLength={5} keyboardType="numbers-and-punctuation" /></View>
        <View style={{ flex: 1 }}><Field label="מקומות" value={places} onChangeText={setPlaces} placeholder={String(it?.cap ?? '')} maxLength={3} keyboardType="number-pad" /></View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EVERY.map(([n, l]) => <Action key={n} kind={n === every ? 'main' : 'side'} label={l} onPress={() => setEvery(n)} style={{ paddingHorizontal: 12 }} />)}
      </View>
      {every > 0 && <Field label="כמה מפגשים (עד 26)" value={count} onChangeText={setCount} maxLength={2} keyboardType="number-pad" />}
      <Oops text={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Action label={busy ? 'פותח…' : 'לפתוח'} disabled={busy || !it || !/^\d{1,2}:\d{2}$/.test(time.trim()) || cap < 1 || cap > 200} onPress={() => { void save(); }} />
        <Action kind="side" label="סגירה" onPress={() => setOn(false)} />
      </View>
    </Panel>
  );
}

/* ───────── free time, and the month ───────── */

/** Free time today and tomorrow that could still be filled, and who of the people waiting to hear from the business fits in it. */
function Gaps({ list, due, rules, p, offer }: { list: ShopGap[]; due: ShopDue[]; rules: ShopRules; p: RepProfile; offer: (g: ShopGap, d: ShopDue) => void }) {
  const [all, setAll] = useState(false);
  const named = (rules.staff ?? []).length > 0;
  // numbered chairs with no names: the same free hour on two chairs is one line
  const same = (a: ShopGap, b: ShopGap) => a.date === b.date && a.from === b.from && a.to === b.to;
  const rows = named ? list : list.filter((g, i) => list.findIndex((x) => same(x, g)) === i).map((g) => ({ ...g, who: [...new Set(list.filter((x) => same(x, g)).flatMap((x) => x.who))] }));
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, 4);
  const text = `היי, כאן ${p.name}. התפנו שעות: ${rows.map((g) => `${dayLabel(g.date)} ${g.from}-${g.to}${named ? ` (${staffName(rules, g.seat) ?? ''})` : ''}`).join(', ')}. לקביעה: ${repLink(p.slug)}`;
  return (
    <Panel style={{ gap: 8 }}>
      <H size={18}>זמן פנוי היום ומחר</H>
      <Small>שעות פתיחה שעוד אין בהן כלום{named ? ', לכל איש צוות' : ''}, ארוכות מספיק לשירות הכי קצר שלך.{rows.some((g) => g.who.length) ? ' מתחת לשעה: לקוחות שביקשו לשמוע כשמגיע הזמן, והשירות הרגיל שלהם נכנס בה.' : ''}</Small>
      {shown.map((g) => (
        <View key={`${g.date}${g.seat}${g.from}`} style={{ gap: 6, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <T w="500" style={{ color: B.ink }}>{dayLabel(g.date)}, {g.from}-{g.to}{named ? `, ${staffName(rules, g.seat) ?? ''}` : ''}</T>
          {g.who.map((id) => due.find((d) => d.id === id)).filter((d): d is ShopDue => !!d).map((d) => (
            <Action key={d.id} kind="side" label={`להציע ל${d.name} (${d.what})`} onPress={() => offer(g, d)} style={{ alignSelf: 'flex-start' }} />
          ))}
        </View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
        {rows.length > shown.length && <Action kind="text" label={`עוד ${rows.length - shown.length}`} onPress={() => setAll(true)} />}
        <Action kind="text" label="לפרסם את השעות בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`); }} />
      </View>
    </Panel>
  );
}

const cell = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const dmy = (d: string) => d.split('-').reverse().join('/');

/* ── a health declaration ── */

/**
 * The business asks for a declaration before this appointment: missing (ask for it with the reminder link), or there
 * (read it; delete it if the customer asks). The answers are fetched only when the owner opens them.
 */
function HealthLine({ o, p, me, load }: { o: ShopOrder; p: RepProfile; me: ManagedRep; load: () => Promise<void> }) {
  const [list, setList] = useState<ShopHealth[] | null>(null);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!o.health) return null;
  const read = async () => {
    setErr(null);
    try { setList((await shop<{ list: ShopHealth[] }>({ action: 'health', slug: me.slug, key: me.key, phone: o.phone })).list); } catch (e) { setErr(said(e)); }
  };
  const drop = async (id: number) => {
    setErr(null);
    try { await shop({ action: 'unhealth', slug: me.slug, key: me.key, id }); haptic.success(); setList(null); setSure(false); await load(); } catch (e) { setErr(said(e)); }
  };
  const h = list?.[0];
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <Small color={o.health === 'ok' ? B.green : B.amber}>
          {o.health === 'need' ? 'חסרה הצהרת בריאות.' : o.health === 'flag' ? `בהצהרת הבריאות${o.health_at ? ` (${ago(o.health_at)})` : ''} יש תשובה ״כן״ או פרטים. כדאי לקרוא לפני התור.` : `הצהרת בריאות מולאה${o.health_at ? ` ${ago(o.health_at)}` : ''}, כל התשובות ״לא״.`}
        </Small>
        {o.health === 'need' && !!o.phone && !!o.here && (
          <Action kind="text" label="לבקש בוואטסאפ" onPress={() => wa(o, `היי ${o.name}, כאן ${p.name}. לפני ${what(o)} ${when(o)} צריך למלא הצהרת בריאות קצרה, זה לוקח דקה: ${repLink(p.slug)}&here=${o.here}`)} />
        )}
        {o.health !== 'need' && <Action kind="text" label={list ? 'לסגור' : 'לקרוא'} onPress={() => { if (list) setList(null); else void read(); }} />}
      </View>
      {!!h && (
        <View style={{ gap: 3, backgroundColor: B.ground, borderRadius: 10, padding: 10 }}>
          <Small color={B.ink}>נחתם בשם {h.name}, {ago(h.created_at)}.</Small>
          {h.answers.map((a, i) => <Small key={i} color={a.yes ? B.amber : B.ink}>{a.q} {a.yes ? `כן${a.more ? `: ${a.more}` : ''}` : 'לא'}</Small>)}
          {!!h.more && <Small color={B.amber}>עוד: {h.more}</Small>}
          {!sure ? <Action kind="text" label="למחוק (אם הלקוח ביקש)" onPress={() => setSure(true)} style={{ alignSelf: 'flex-start' }} /> : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action kind="danger" label="למחוק לצמיתות" onPress={() => { void drop(h.id); }} />
              <Action kind="text" label="לא" onPress={() => setSure(false)} />
            </View>
          )}
        </View>
      )}
      <Oops text={err} />
    </View>
  );
}

/* ── gift vouchers ── */

const giftWhat = (g: Pick<ShopGift, 'what' | 'amount'>) => (g.what ? `${g.what}${g.amount ? ` (${money(g.amount)})` : ''}` : g.amount ? `${money(g.amount)}` : '');
const expired = (g: ShopGift) => g.status === 'active' && g.until < dateOf(new Date());
const giftLink = (p: RepProfile, code: string) => `${repLink(p.slug)}&gift=${code}`;

/** On an appointment booked with a voucher: which one, and the mark that it was used. */
function GiftOn({ o, gifts, act }: { o: ShopOrder; gifts: ShopGift[]; act: Act }) {
  if (!o.gift_id) return null;
  const g = gifts.find((x) => x.id === o.gift_id);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
      <Small color={g && (expired(g) || g.status === 'void') ? B.amber : B.green}>
        עם שובר מתנה{g ? ` ${g.code}, ${giftWhat(g)}` : ''}{!g ? '.' : g.status === 'used' ? `. סימנת שנוצל${g.used_at ? ` ${ago(g.used_at)}` : ''}.` : expired(g) ? `. התוקף עבר ב-${dmy(g.until)}.` : g.status === 'void' ? '. השובר בוטל.' : '.'}
      </Small>
      {g?.status === 'active' && !expired(g) && <Action kind="text" label="לסמן שנוצל" onPress={() => { void act({ action: 'giftuse', id: g.id }); }} />}
      {g?.status === 'used' && <Action kind="text" label="לבטל את הסימון" onPress={() => { void act({ action: 'giftuse', id: g.id, used: false }); }} />}
    </View>
  );
}

/** A voucher that just became good: the link to send, to the buyer or to whoever gets it. */
function GiftReady({ g, p, close }: { g: ShopGift; p: RepProfile; close: () => void }) {
  const link = giftLink(p, g.code);
  return (
    <View style={{ gap: 6, borderWidth: 1, borderColor: B.green, borderRadius: 12, padding: 10 }}>
      <Small color={B.green}>השובר פעיל, קוד {g.code}, בתוקף עד {dmy(g.until)}.</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {!!g.buyer_phone && <Action kind="side" label="לשלוח לקונה בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${g.buyer_phone}?text=${encodeURIComponent(`היי ${g.buyer_name}, כאן ${p.name}. ${g.by_owner ? 'הנה' : 'התשלום התקבל, והנה'} שובר המתנה${g.to_name ? ` ל${g.to_name}` : ''}: ${link}\nאפשר להעביר את הקישור הלאה. בתוקף עד ${dmy(g.until)}.`)}`); }} />}
        <Action kind="side" label="לשתף בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`שובר מתנה ב${p.name}${g.to_name ? ` ל${g.to_name}` : ''}${g.from_name ? `, מ${g.from_name}` : ''}: ${link}`)}`); }} />
        <CopyAction value={link} label="להעתיק קישור" />
        <Action kind="text" label="סגירה" onPress={close} />
      </View>
    </View>
  );
}

/** Vouchers asked for on the page: the owner checks the payment arrived in their own app, then turns it on. */
function GiftAsks({ list, p, me, act, load }: { list: ShopGift[]; p: RepProfile; me: ManagedRep; act: Act; load: () => Promise<void> }) {
  const [ready, setReady] = useState<ShopGift | null>(null);
  const [no, setNo] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  if (list.length === 0 && !ready) return null;
  const turnOn = async (g: ShopGift) => {
    setErr(null);
    try { setReady((await shop<{ gift: ShopGift }>({ action: 'giftok', slug: me.slug, key: me.key, id: g.id })).gift); haptic.success(); await load(); } catch (e) { haptic.warning(); setErr(said(e)); }
  };
  return (
    <Panel style={{ gap: 10, borderWidth: 1, borderColor: '#EBCF8E' }}>
      <H size={18}>בקשות לשובר מתנה</H>
      {!!ready && <GiftReady g={ready} p={p} close={() => setReady(null)} />}
      {list.map((g) => (
        <View key={g.id} style={{ gap: 4, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <T style={{ color: B.ink }}>{giftWhat(g)}{g.to_name ? ` ל${g.to_name}` : ''}{g.from_name ? `, מ${g.from_name}` : ''}</T>
          <Small>{[g.buyer_name, prettyPhone(g.buyer_phone), ago(g.created_at)].filter(Boolean).join(' · ')}</Small>
          <Small color={g.paid_said_at ? B.amber : B.soft}>{g.paid_said_at ? `סימנו ששילמו, ${ago(g.paid_said_at)}. כדאי לבדוק באפליקציית התשלום לפני שמפעילים.` : 'עוד לא סימנו תשלום.'}</Small>
          {no !== g.id ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action label="התשלום הגיע, להפעיל" onPress={() => { void turnOn(g); }} />
              {!!g.buyer_phone && <Action kind="text" label="וואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${g.buyer_phone}?text=${encodeURIComponent(`היי ${g.buyer_name}, כאן ${p.name}, לגבי שובר המתנה${g.to_name ? ` ל${g.to_name}` : ''}.`)}`); }} />}
              <Action kind="text" label="לא למכור" onPress={() => setNo(g.id)} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action kind="danger" label="לבטל את הבקשה" onPress={() => { setNo(0); void act({ action: 'giftvoid', id: g.id }); }} />
              <Action kind="text" label="לא" onPress={() => setNo(0)} />
            </View>
          )}
        </View>
      ))}
      <Oops text={err} />
      <Small>ONE לא רואה את התשלום. אם כבר שולם ולא מוכרים, ההחזר הוא בינך לבין הקונה.</Small>
    </Panel>
  );
}

/** Vouchers that are good or were used lately, a search by code or name, and one sold at the counter. */
function Gifts({ board, p, me, act, load }: { board: ShopBoard; p: RepProfile; me: ManagedRep; act: Act; load: () => Promise<void> }) {
  const list = (board.gifts ?? []).filter((g) => g.status !== 'asked');
  const priced = board.items.filter((x) => x.state === 'on' && x.price !== null && !x.cap);
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  const [selling, setSelling] = useState(false);
  const [item, setItem] = useState(0); // 0 = a sum
  const [sum, setSum] = useState('');
  const [to, setTo] = useState('');
  const [from, setFrom] = useState('');
  const [greeting, setGreeting] = useState('');
  const [buyer, setBuyer] = useState('');
  const [phone, setPhone] = useState('');
  const [ready, setReady] = useState<ShopGift | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ag = agorot(sum);
  const okSum = item > 0 || (!!ag && ag >= 1000 && ag <= 1000000);
  const sell = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await shop<{ gift: ShopGift }>({ action: 'sellgift', slug: me.slug, key: me.key, ...(item ? { item } : { amount: ag }), to: to.trim(), from: from.trim(), greeting: greeting.trim(), name: buyer.trim(), phone: phone.trim() });
      setReady(r.gift); setSelling(false); setSum(''); setTo(''); setFrom(''); setGreeting(''); setBuyer(''); setPhone(''); setItem(0);
      haptic.success(); await load();
    } catch (e) { haptic.warning(); setErr(said(e)); }
    setBusy(false);
  };
  const q = find.trim().toLowerCase();
  const shown = list.filter((g) => !q || g.code.includes(q) || g.to_name.includes(find.trim()) || g.buyer_name.includes(find.trim()) || g.from_name.includes(find.trim()));
  return (
    <Panel style={{ gap: 10 }}>
      <H size={17}>שוברי מתנה</H>
      {!!ready && <GiftReady g={ready} p={p} close={() => setReady(null)} />}
      {list.length > 0 && (
        <>
          {list.length > 5 && <Field label="לחפש לפי קוד או שם" value={find} onChangeText={setFind} maxLength={40} autoCapitalize="none" />}
          {(all || q ? shown : shown.slice(0, 8)).map((g) => (
            <View key={g.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 6 }}>
              <T style={{ flex: 1, minWidth: 180, color: g.status === 'used' || expired(g) ? B.soft : B.ink }}>
                {g.code} · {giftWhat(g)}{g.to_name ? ` · ל${g.to_name}` : ''} · {g.status === 'used' ? `נוצל${g.used_at ? ` ${ago(g.used_at)}` : ''}` : expired(g) ? `התוקף עבר ב-${dmy(g.until)}` : `עד ${dmy(g.until)}`}
              </T>
              {g.status === 'active' && !expired(g) && <Action kind="text" label="נוצל" onPress={() => { void act({ action: 'giftuse', id: g.id }); }} />}
              {g.status === 'used' && <Action kind="text" label="לבטל את הסימון" onPress={() => { void act({ action: 'giftuse', id: g.id, used: false }); }} />}
              {g.status === 'active' && <CopyAction value={giftLink(p, g.code)} label="קישור" />}
            </View>
          ))}
          {!all && !q && shown.length > 8 && <Action kind="text" label={`להראות את כל ה-${shown.length}`} onPress={() => setAll(true)} style={{ alignSelf: 'flex-start' }} />}
          {!!q && shown.length === 0 && <Small>לא נמצא שובר כזה בין הפעילים ומה שנוצל בחודש האחרון.</Small>}
        </>
      )}
      {!selling ? (
        <>
          {list.length === 0 && <Small>{board.shop.gifts?.on ? 'כשמישהו יקנה שובר בעמוד, הבקשה תופיע כאן למעלה.' : 'אפשר למכור שובר כאן, ואפשר גם לאפשר קנייה בעמוד בטאב הקטלוג.'}</Small>}
          <Action kind="side" label="שובר שנמכר בקופה" onPress={() => { setSelling(true); setReady(null); }} style={{ alignSelf: 'flex-start' }} />
        </>
      ) : (
        <View style={{ gap: 8 }}>
          {priced.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[{ id: 0, name: 'סכום' }, ...priced.slice(0, 12)].map((x) => <Action key={x.id} kind={x.id === item ? 'main' : 'side'} label={x.name} onPress={() => setItem(x.id)} style={{ paddingHorizontal: 12 }} />)}
            </View>
          )}
          {item === 0 && <Field label="סכום בשקלים" value={sum} onChangeText={setSum} keyboardType="decimal-pad" placeholder="200" hint={sum && !okSum ? 'בין 10 ל-10,000 ₪.' : undefined} />}
          <Field label="למי (לא חובה)" value={to} onChangeText={setTo} maxLength={60} />
          <Field label="ממי (לא חובה)" value={from} onChangeText={setFrom} maxLength={60} />
          <Field label="ברכה (לא חובה)" value={greeting} onChangeText={setGreeting} maxLength={300} />
          <Field label="שם הקונה (לא חובה)" value={buyer} onChangeText={setBuyer} maxLength={60} />
          <Field label="טלפון הקונה (לא חובה, כדי לשלוח את הקישור בוואטסאפ)" value={phone} onChangeText={setPhone} maxLength={20} keyboardType="phone-pad" />
          <Small>השובר פעיל מיד ובתוקף 5 שנים. התשלום אצלך בקופה, ONE לא רואה אותו.</Small>
          <Oops text={err} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Action label={busy ? 'יוצר…' : 'ליצור שובר'} disabled={busy || !okSum} onPress={() => { void sell(); }} />
            <Action kind="text" label="לא" onPress={() => setSelling(false)} />
          </View>
        </View>
      )}
    </Panel>
  );
}
const monthName = (m: string) => new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-15T12:00:00Z`));
/** What took place in a month, as a file for the accountant. From the calendar and the price list, not receipts. */
function MonthExport({ me, service }: { me: ManagedRep; service: boolean }) {
  const thisMonth = dateOf(new Date()).slice(0, 7);
  const [y, m] = thisMonth.split('-').map(Number);
  const lastMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(lastMonth);
  const [got, setGot] = useState<ShopMonth | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const make = async () => {
    setBusy(true); setErr(null);
    try { setGot(await shop<ShopMonth>({ action: 'month', slug: me.slug, key: me.key, month })); } catch (e) { setErr(said(e)); }
    setBusy(false);
  };
  const r = got?.month === month ? got : null;
  const came = r ? r.rows.filter((x) => x.came) : [];
  const paid = came.filter((x) => !x.card && !x.gift); // a visit on a punch card or a gift voucher was paid when that was sold
  const onCard = came.filter((x) => !!x.card).length;
  const onGift = came.filter((x) => !x.card && !!x.gift).length;
  const sold = r?.gifts?.sold ?? [];
  const used = r?.gifts?.used ?? [];
  const noshow = r ? r.rows.length - came.length : 0;
  const unit = (n: number) => (service ? (n === 1 ? 'תור אחד' : `${n} תורים`) : (n === 1 ? 'הזמנה אחת' : `${n} הזמנות`));
  const file = () => {
    if (!r) return;
    const kind = (x: ShopMonthRow) => (x.class ? 'שיעור' : x.kind === 'booking' ? 'תור' : 'הזמנה');
    const lines: (string | number)[][] = [
      ['תאריך', 'שעה', 'סוג', 'לקוח', 'טלפון', 'מה', 'אצל', 'סכום לפי המחירון', 'חלק במחיר בתיאום', 'הגיעו', 'נקבע על ידי העסק', 'מקדמה שהתקבלה', 'על כרטיסייה', 'שובר מתנה'],
      ...r.rows.map((x) => [dmy(x.date), x.time, kind(x), x.name, x.phone ? prettyPhone(x.phone) : '', x.what, x.who ?? '', (x.total / 100).toFixed(2), x.open ? 'כן' : '', x.came ? 'כן' : 'לא', x.by_owner ? 'כן' : '', x.deposit ? (x.deposit / 100).toFixed(2) : '', x.card ?? '', x.gift ?? '']),
      ...(r.cards.length ? [[], ['כרטיסיות שנמכרו'], ['תאריך', 'לקוח', 'טלפון', 'מה', 'כמה פעמים', 'מחיר'], ...r.cards.map((c) => [dmy(c.date), c.name, prettyPhone(c.phone), c.what, c.total, (c.price / 100).toFixed(2)])] : []),
      ...[['שוברי מתנה שנמכרו (הופעלו)', sold], ['שוברי מתנה שנוצלו', used]].flatMap(([title, list]) => ((list as ShopGiftLine[]).length ? [[], [title as string], ['תאריך', 'קוד', 'על מה', 'סכום', 'למי', 'ממי', 'קונה', 'טלפון'],
        ...(list as ShopGiftLine[]).map((g) => [dmy(g.date), g.code, g.what || 'סכום', g.amount === null ? 'בתיאום' : (g.amount / 100).toFixed(2), g.to, g.from, g.buyer, g.phone ? prettyPhone(g.phone) : ''])] : [])),
    ];
    const csv = `﻿${lines.map((l) => l.map(cell).join(',')).join('\r\n')}\r\n`; // the mark tells Excel it's Hebrew
    const name = `${me.slug}-${r.month}.csv`;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else void Share.share({ title: name, message: csv });
  };
  return (
    <Panel style={{ gap: 8 }}>
      <H size={17}>החודש לרואה החשבון</H>
      <Small>כל מה שהתקיים בחודש, שורה לכל {service ? 'תור' : 'הזמנה'}, בקובץ שנפתח באקסל.</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[lastMonth, thisMonth].map((x) => <Action key={x} kind={x === month ? 'main' : 'side'} label={monthName(x)} onPress={() => setMonth(x)} style={{ paddingHorizontal: 12 }} />)}
      </View>
      {!!r && (
        <T style={{ color: B.ink }}>
          {came.length === 0 ? `בחודש הזה לא התקיים אף ${service ? 'תור' : 'הזמנה'}.` : `${came.length === 1 ? (service ? 'התקיים תור אחד' : 'התקיימה הזמנה אחת') : `התקיימו ${unit(came.length)}`}, ${money(paid.reduce((n, x) => n + x.total, 0))} לפי המחירון${paid.some((x) => x.open) ? ' ועוד מה שבתיאום' : ''}.`}
          {onCard > 0 ? ` ${onCard === 1 ? 'ביקור אחד היה' : `${onCard} ביקורים היו`} על כרטיסייה, ולא נכנסו לסכום.` : ''}
          {onGift > 0 ? ` ${onGift === 1 ? 'ביקור אחד שולם' : `${onGift} ביקורים שולמו`} בשובר מתנה, ולא נכנסו לסכום.` : ''}
          {sold.length > 0 ? ` ${sold.length === 1 ? 'הופעל שובר מתנה אחד' : `הופעלו ${sold.length} שוברי מתנה`}, ${money(sold.reduce((n, g) => n + (g.amount ?? 0), 0))}${sold.some((g) => g.amount === null) ? ' ועוד בתיאום' : ''}.` : ''}
          {used.length > 0 ? ` ${used.length === 1 ? 'שובר אחד סומן כמנוצל' : `${used.length} שוברים סומנו כמנוצלים`}.` : ''}
          {noshow > 0 ? ` ${noshow === 1 ? 'פעם אחת' : `${noshow} פעמים`} סימנת ״לא הגיעו״.` : ''}
          {r.cards.length > 0 ? ` ${r.cards.length === 1 ? 'נמכרה כרטיסייה אחת' : `נמכרו ${r.cards.length} כרטיסיות`}, ${money(r.cards.reduce((n, c) => n + c.price, 0))}.` : ''}
        </T>
      )}
      <Oops text={err} />
      {!r ? <Action label={busy ? 'מכין…' : 'להכין'} disabled={busy} onPress={() => { void make(); }} style={{ alignSelf: 'flex-start' }} />
        : r.rows.length + r.cards.length + sold.length + used.length > 0 && <Action label={Platform.OS === 'web' ? 'להוריד את הקובץ' : 'לשתף'} onPress={file} style={{ alignSelf: 'flex-start' }} />}
      <Small>לפי היומן והמחירון, לא קבלות: כמה שולם בפועל ואיך, יודע רק העסק.{service ? ' תור מאושר שהזמן שלו עבר ולא סומן אחרת נספר כתור שהתקיים.' : ''}</Small>
    </Panel>
  );
}
