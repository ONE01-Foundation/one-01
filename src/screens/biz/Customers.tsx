/** Customers — everybody who left a phone in the last year, one line each, worked out from the orders themselves. Punch cards live here too. */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { prettyPhone, type RepProfile } from '../../services/rep';
import { agorot, dateOf, dayLabel, money, shop, timeOf, type ShopCard, type ShopCustomer, type ShopItem, type ShopMode } from '../../services/shop';
import type { ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, B, Choice, CopyAction, Field, H, Oops, Panel, Small, Tick } from './kit';

/** "3.11", "3.11.25" for another year; this week by its day's name. */
const day = (iso: string) => {
  const d = dateOf(iso);
  if (Math.abs(Date.now() - Date.parse(iso)) < 6 * 864e5) return dayLabel(d);
  const [y, m, n] = d.split('-').map(Number);
  return `${n}.${m}${y === new Date().getFullYear() ? '' : `.${String(y).slice(2)}`}`;
};
const STATUS = (h: ShopCustomer['history'][number]): string => {
  const started = Date.parse(h.at) <= Date.now();
  if (h.status === 'confirmed') return h.kind === 'booking' ? (started ? 'התקיים' : 'נקבע') : 'אושרה';
  return { new: 'מחכה לאישור', done: h.kind === 'booking' ? 'התקיים' : 'הושלמה', noshow: 'לא הגיעו', cancelled: 'בוטל', declined: 'נדחה' }[h.status as string] ?? h.status;
};
const digits = (v: string) => v.replace(/\D/g, '');
const months = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return dateOf(d); };
/** What is still owed on the open cards: visits paid for and not used yet, at the price the owner wrote. */
const owed = (cards: ShopCard[]) => {
  const open = cards.filter((c) => !c.closed_at && !c.ended);
  return { n: open.length, visits: open.reduce((s, c) => s + c.total - c.used, 0), sum: Math.round(open.reduce((s, c) => s + (c.price * (c.total - c.used)) / c.total, 0)) };
};

export function Customers({ p, me, mode, items }: { p: RepProfile; me: ManagedRep; mode: ShopMode; items: ShopItem[] }) {
  const [list, setList] = useState<ShopCustomer[] | null>(null);
  const [cards, setCards] = useState<ShopCard[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(50);
  const [fresh, setFresh] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await shop<{ customers: ShopCustomer[]; cards?: ShopCard[]; notes?: Record<string, string> }>({ action: 'customers', slug: me.slug, key: me.key });
      setList(r.customers); setCards(r.cards ?? []); setNotes(r.notes ?? {}); setErr(null);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [me.slug, me.key]);
  useEffect(() => { void load(); }, [load]);
  const act = async (body: Record<string, unknown>) => {
    try { await shop({ ...body, slug: me.slug, key: me.key }); haptic.success(); setErr(null); } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    await load();
  };

  if (!list) return err ? <Oops text={err} /> : <Small>טוען…</Small>;
  const services = items.filter((i) => i.kind === 'service' && i.state !== 'off');
  // somebody who bought a card and never booked through here still has a line
  const all: ShopCustomer[] = [...list, ...cards.filter((c) => !c.closed_at && !list.some((x) => x.phone === c.phone)).map((c) => ({
    phone: c.phone, name: c.name, visits: 0, spent: 0, noshow: 0, cancelled: 0, last: null, next: null, again: false, since: c.created_at, history: [],
  }))];
  const unit = (n: number) => (mode === 'service' ? (n === 1 ? 'ביקור אחד' : `${n} ביקורים`) : n === 1 ? 'הזמנה אחת' : `${n} הזמנות`);
  const t = q.trim();
  const d = digits(t);
  const found = !t ? all : all.filter((c) => c.name.includes(t) || (d.length >= 3 && (c.phone.includes(d) || `0${c.phone.slice(3)}`.includes(d))));
  const sheet = ['שם\tטלפון\t' + (mode === 'service' ? 'ביקורים' : 'הזמנות') + '\tשולם\tאחרון\tהבא',
    ...all.map((c) => [c.name, prettyPhone(c.phone), c.visits, (c.spent / 100).toFixed(c.spent % 100 ? 2 : 0), c.last ? dateOf(c.last) : '', c.next ? `${dateOf(c.next)} ${timeOf(c.next)}` : ''].join('\t'))].join('\n');
  const o = owed(cards);

  return (
    <View style={{ gap: 12 }}>
      <Panel style={{ gap: 8 }}>
        <H size={18}>{all.length === 1 ? 'לקוח אחד' : `${all.length} לקוחות`} ב-12 החודשים האחרונים</H>
        <Small>כל מי שהשאיר טלפון ב{mode === 'service' ? 'תור' : 'הזמנה'}, כולל מה שקבעת בעצמך. נספר רק מה שהתקיים, ו״לא הגיעו״ רק כשסימנת. הרשימה נבנית מההזמנות עצמן ולא נשלחת לאף אחד.</Small>
        {o.n > 0 && <Small color={B.ink}>{o.n === 1 ? 'כרטיסייה פתוחה אחת' : `${o.n} כרטיסיות פתוחות`}: עוד {o.visits === 1 ? 'ביקור אחד' : `${o.visits} ביקורים`} ששולמו מראש{o.sum ? `, בשווי ${money(o.sum)} לפי המחיר שרשמת` : ''}.</Small>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {all.length > 0 && <CopyAction value={sheet} label="להעתיק את הרשימה (לאקסל)" />}
          {mode === 'service' && services.length > 0 && !fresh && <Action kind="text" label="כרטיסייה ללקוח חדש" onPress={() => setFresh(true)} />}
        </View>
      </Panel>
      <Oops text={err} />
      {fresh && <Panel><CardForm services={services} onCancel={() => setFresh(false)} onSave={async (b) => { await act({ action: 'card', ...b }); setFresh(false); }} /></Panel>}
      {all.length === 0 && <Panel><Small color={B.ink}>עוד אין כאן אף אחד. {mode === 'service' ? 'תור' : 'הזמנה'} ראשון עם טלפון יופיע כאן.</Small></Panel>}
      {all.length > 8 && <Field label="לחפש שם או טלפון" value={q} onChangeText={(v) => { setQ(v); setMore(50); }} maxLength={40} />}
      {!!t && found.length === 0 && <Small>לא נמצא.</Small>}
      {found.slice(0, more).map((c) => {
        const on = open === c.phone;
        const card = cards.find((x) => x.phone === c.phone && !x.closed_at);
        const old = cards.filter((x) => x.phone === c.phone && x.closed_at);
        return (
          <Panel key={c.phone} style={{ gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? null : c.phone)} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <T w="500" style={{ color: B.ink, flex: 1 }}>{c.name}</T>
                <T style={{ color: B.soft, fontSize: 15 }}>{prettyPhone(c.phone)}</T>
              </View>
              <Small>{[c.visits ? unit(c.visits) : mode === 'service' ? 'עוד לא היה ביקור' : 'עוד לא הושלמה הזמנה', c.spent ? money(c.spent) : '', c.last ? `אחרון ${day(c.last)}` : ''].filter(Boolean).join(' · ')}</Small>
              {!!c.next && <Small color={B.green}>התור הבא: {dayLabel(dateOf(c.next))} ב-{timeOf(c.next)}</Small>}
              {!!card && <Small color={card.ended ? B.amber : B.green}>כרטיסייה: {card.used} מתוך {card.total}{card.ended ? ', נגמרה' : ''}</Small>}
              {!!notes[c.phone] && !on && <Small color={B.ink}>ההערה שלך: {notes[c.phone].length > 70 ? `${notes[c.phone].slice(0, 70)}…` : notes[c.phone]}</Small>}
              {(c.noshow > 0 || c.cancelled > 0) && <Small color={B.amber}>{[c.noshow ? (c.noshow === 1 ? 'פעם אחת לא הגיעו' : `${c.noshow} פעמים לא הגיעו`) : '', c.cancelled ? (c.cancelled === 1 ? 'ביטול אחד' : `${c.cancelled} ביטולים`) : ''].filter(Boolean).join(' · ')}</Small>}
            </Pressable>
            {on && (
              <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
                {c.history.map((h) => (
                  <View key={h.id} style={{ flexDirection: 'row', gap: 10 }}>
                    <T style={{ color: B.soft, fontSize: 15, minWidth: 58 }}>{day(h.at)}</T>
                    <T style={{ color: B.ink, fontSize: 15, flex: 1 }}>{h.what}</T>
                    <T style={{ color: h.status === 'noshow' || h.status === 'cancelled' ? B.amber : B.soft, fontSize: 15 }}>{STATUS(h)}{h.total && ['done', 'confirmed'].includes(h.status) ? `, ${money(h.total)}` : ''}</T>
                  </View>
                ))}
                {c.history.length >= 6 && <Small>מוצגים {c.history.length} האחרונים.</Small>}
                {c.again && <Small>ביקשו לשמוע ממך כשמגיע הזמן לתור הבא.</Small>}
                <Small>לקוח מאז {day(c.since)}.</Small>
                <Note key={notes[c.phone] ?? ''} text={notes[c.phone] ?? ''} save={(note) => act({ action: 'note', phone: c.phone, note })} />
                {mode === 'service' && <CardBox c={c} card={card} old={old} services={services} act={act} />}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Action kind="side" label="וואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${c.phone}?text=${encodeURIComponent(`היי ${c.name}, כאן ${p.name}.`)}`); }} />
                  <Action kind="text" label="להתקשר" onPress={() => { void Linking.openURL(`tel:+${c.phone}`); }} />
                </View>
              </View>
            )}
          </Panel>
        );
      })}
      {found.length > more && <Action kind="text" label={`להציג עוד ${Math.min(50, found.length - more)}`} onPress={() => setMore(more + 50)} style={{ alignSelf: 'flex-start' }} />}
    </View>
  );
}

/** The owner's own line about a customer. Only the business sees it; it shows next to their appointments. */
function Note({ text, save }: { text: string; save: (note: string) => Promise<void> }) {
  const [v, setV] = useState(text);
  const [busy, setBusy] = useState(false);
  const changed = v.trim() !== text;
  return (
    <View style={{ gap: 6 }}>
      <Field label="הערה פנימית (רק לעסק)" value={v} onChangeText={setV} maxLength={300} multiline placeholder="מעדיפה צבע בהיר · מגיע תמיד עם הילד" hint="הלקוח לא רואה אותה. היא מופיעה ליד התורים שלו. כדאי לא לכתוב כאן מידע רפואי." />
      {changed && <Action kind="side" label={busy ? 'שומר…' : v.trim() ? 'לשמור הערה' : 'למחוק את ההערה'} disabled={busy} onPress={() => { setBusy(true); void save(v.trim()).finally(() => setBusy(false)); }} style={{ alignSelf: 'flex-start' }} />}
    </View>
  );
}

/** One customer's punch card: what it used, corrections, closing; or selling one. */
function CardBox({ c, card, old, services, act }: { c: ShopCustomer; card?: ShopCard; old: ShopCard[]; services: ShopItem[]; act: (b: Record<string, unknown>) => Promise<void> }) {
  const [selling, setSelling] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (b: Record<string, unknown>) => { setBusy(true); await act(b); setBusy(false); setSure(false); };
  return (
    <View style={{ gap: 6, backgroundColor: B.ground, borderRadius: 12, padding: 10 }}>
      {card && !selling ? (
        <>
          <T w="500" style={{ color: B.ink }}>כרטיסייה: {card.what}</T>
          <Small color={card.ended ? B.amber : B.ink}>נוצלו {card.used} מתוך {card.total}{card.over ? `, ועוד ${card.over === 1 ? 'ביקור אחד' : `${card.over} ביקורים`} אחרי שנגמרה` : ''}{card.ended && card.used < card.total ? '. התוקף עבר' : ''}.</Small>
          <Small>נפתחה {day(card.created_at)}{card.until ? `, בתוקף עד ${day(card.until)}` : ''}{card.price ? `, שולם ${money(card.price)}` : ''}. נספרים ביקורים שהתקיימו{card.manual > 0 ? `, ועוד ${card.manual === 1 ? 'ביקור אחד' : `${card.manual} ביקורים`} שהוספת ידנית` : card.manual < 0 ? `, פחות ${card.manual === -1 ? 'ביקור אחד' : `${-card.manual} ביקורים`} שהורדת ידנית` : ''}.</Small>
          {sure ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action kind="danger" label="לסגור את הכרטיסייה" disabled={busy} onPress={() => { void run({ action: 'uncard', id: card.id }); }} />
              <Action kind="text" label="לא" onPress={() => setSure(false)} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action kind="side" label="+1 ביקור שלא ביומן" disabled={busy} onPress={() => { void run({ action: 'punch', id: card.id, delta: 1 }); }} />
              <Action kind="text" label="−1" disabled={busy || card.used === 0} onPress={() => { void run({ action: 'punch', id: card.id, delta: -1 }); }} />
              <Action kind="text" label="כרטיסייה חדשה" onPress={() => setSelling(true)} />
              <Action kind="text" label="לסגור" onPress={() => setSure(true)} />
            </View>
          )}
        </>
      ) : selling || !card ? (
        selling
          ? <CardForm services={services} who={c} onCancel={() => setSelling(false)} onSave={async (b) => { await act({ action: 'card', ...b }); setSelling(false); }} replaces={!!card} />
          : services.length > 0 ? <Action kind="text" label="לפתוח כרטיסייה" onPress={() => setSelling(true)} style={{ alignSelf: 'flex-start' }} /> : null
      ) : null}
      {old.length > 0 && <Small>קודמות: {old.map((x) => `${x.what} ${x.used}/${x.total} (${day(x.created_at)})`).join(' · ')}</Small>}
    </View>
  );
}

/** Selling a card: which services, how many visits, what was paid, until when. Paid at the business, not here. */
function CardForm({ services, who, onSave, onCancel, replaces }: { services: ShopItem[]; who?: { name: string; phone: string }; onSave: (b: Record<string, unknown>) => Promise<void>; onCancel: () => void; replaces?: boolean }) {
  const [name, setName] = useState(who?.name ?? '');
  const [phone, setPhone] = useState(who ? prettyPhone(who.phone) : '');
  const [pick, setPick] = useState<number[]>(services.length === 1 ? [services[0].id] : []);
  const [count, setCount] = useState('10');
  const [paid, setPaid] = useState('');
  const [until, setUntil] = useState<'0' | '3' | '6' | '12'>('0');
  const [busy, setBusy] = useState(false);
  const n = Number(digits(count));
  const price = agorot(paid);
  const ok = name.trim() && digits(phone).length >= 9 && pick.length > 0 && n >= 1 && n <= 100 && price !== undefined;
  return (
    <View style={{ gap: 10 }}>
      <T w="500" style={{ color: B.ink }}>{replaces ? 'כרטיסייה חדשה (הנוכחית תיסגר)' : 'כרטיסייה חדשה'}</T>
      {!who && (
        <>
          <Field label="שם" value={name} onChangeText={setName} maxLength={60} />
          <Field label="טלפון" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="050-1234567" />
        </>
      )}
      <Small>על אילו שירותים:</Small>
      {services.map((s) => <Tick key={s.id} on={pick.includes(s.id)} onChange={(v) => setPick(v ? [...pick, s.id] : pick.filter((x) => x !== s.id))} label={s.name} />)}
      <Field label="כמה ביקורים" value={count} onChangeText={setCount} keyboardType="number-pad" maxLength={3} />
      <Field label="כמה שולם, בשקלים (לא חובה)" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" maxLength={10} hint={price === undefined ? 'לא הבנתי את הסכום' : 'התשלום הוא מול העסק. ONE לא גובה.'} />
      <Small>בתוקף:</Small>
      <Choice value={until} onChange={setUntil} options={[{ v: '0', label: 'בלי הגבלה' }, { v: '3', label: '3 חודשים' }, { v: '6', label: '6 חודשים' }, { v: '12', label: 'שנה' }]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label={busy ? 'שומר…' : 'לפתוח'} disabled={busy || !ok} onPress={() => {
          setBusy(true);
          void onSave({ name: name.trim(), phone, items: pick, total: n, price: price ?? 0, until: until === '0' ? null : months(Number(until)) }).finally(() => setBusy(false));
        }} />
        <Action kind="text" label="ביטול" onPress={onCancel} />
      </View>
    </View>
  );
}
