/** Customers — everybody who left a phone in the last year, one line each, worked out from the orders themselves. */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { prettyPhone, type RepProfile } from '../../services/rep';
import { dateOf, dayLabel, money, shop, timeOf, type ShopCustomer, type ShopMode } from '../../services/shop';
import type { ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, B, CopyAction, Field, H, Oops, Panel, Small } from './kit';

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

export function Customers({ p, me, mode }: { p: RepProfile; me: ManagedRep; mode: ShopMode }) {
  const [list, setList] = useState<ShopCustomer[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(50);
  const load = useCallback(async () => {
    try { setList((await shop<{ customers: ShopCustomer[] }>({ action: 'customers', slug: me.slug, key: me.key })).customers); setErr(null); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [me.slug, me.key]);
  useEffect(() => { void load(); }, [load]);

  if (!list) return err ? <Oops text={err} /> : <Small>טוען…</Small>;
  const unit = (n: number) => (mode === 'service' ? (n === 1 ? 'ביקור אחד' : `${n} ביקורים`) : n === 1 ? 'הזמנה אחת' : `${n} הזמנות`);
  const t = q.trim();
  const d = digits(t);
  const found = !t ? list : list.filter((c) => c.name.includes(t) || (d.length >= 3 && (c.phone.includes(d) || `0${c.phone.slice(3)}`.includes(d))));
  const sheet = ['שם\tטלפון\t' + (mode === 'service' ? 'ביקורים' : 'הזמנות') + '\tשולם\tאחרון\tהבא',
    ...list.map((c) => [c.name, prettyPhone(c.phone), c.visits, (c.spent / 100).toFixed(c.spent % 100 ? 2 : 0), c.last ? dateOf(c.last) : '', c.next ? `${dateOf(c.next)} ${timeOf(c.next)}` : ''].join('\t'))].join('\n');

  return (
    <View style={{ gap: 12 }}>
      <Panel style={{ gap: 8 }}>
        <H size={18}>{list.length === 1 ? 'לקוח אחד' : `${list.length} לקוחות`} ב-12 החודשים האחרונים</H>
        <Small>כל מי שהשאיר טלפון ב{mode === 'service' ? 'תור' : 'הזמנה'}, כולל מה שקבעת בעצמך. נספר רק מה שהתקיים, ו״לא הגיעו״ רק כשסימנת. הרשימה נבנית מההזמנות עצמן ולא נשלחת לאף אחד.</Small>
        {list.length > 0 && <CopyAction value={sheet} label="להעתיק את הרשימה (לאקסל)" style={{ alignSelf: 'flex-start' }} />}
      </Panel>
      {list.length === 0 && <Panel><Small color={B.ink}>עוד אין כאן אף אחד. {mode === 'service' ? 'תור' : 'הזמנה'} ראשון עם טלפון יופיע כאן.</Small></Panel>}
      {list.length > 8 && <Field label="לחפש שם או טלפון" value={q} onChangeText={(v) => { setQ(v); setMore(50); }} maxLength={40} />}
      {!!t && found.length === 0 && <Small>לא נמצא.</Small>}
      {found.slice(0, more).map((c) => {
        const on = open === c.phone;
        return (
          <Panel key={c.phone} style={{ gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? null : c.phone)} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <T w="500" style={{ color: B.ink, flex: 1 }}>{c.name}</T>
                <T style={{ color: B.soft, fontSize: 15 }}>{prettyPhone(c.phone)}</T>
              </View>
              <Small>{[c.visits ? unit(c.visits) : mode === 'service' ? 'עוד לא היה ביקור' : 'עוד לא הושלמה הזמנה', c.spent ? money(c.spent) : '', c.last ? `אחרון ${day(c.last)}` : ''].filter(Boolean).join(' · ')}</Small>
              {!!c.next && <Small color={B.green}>התור הבא: {dayLabel(dateOf(c.next))} ב-{timeOf(c.next)}</Small>}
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
