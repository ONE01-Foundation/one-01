/** Network — alerts, plan and the owner's place in the ONE network. */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { alertState, CATEGORIES, net, turnAlertsOff, turnAlertsOn, type AlertState, type NetOwner, type NetWant } from '../../services/net';
import type { RepProfile } from '../../services/rep';
import type { ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, ago, B, Choice, Field, H, Oops, Panel, Small, Tick } from './kit';

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useOwnerNet(me: ManagedRep) {
  const [data, setData] = useState<NetOwner | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setData(await net<NetOwner>({ action: 'owner', slug: me.slug, key: me.key })); setErr(null); } catch (e) { setErr(said(e)); }
  }, [me.slug, me.key]);
  useEffect(() => { void load(); }, [load]);
  return { data, err, load };
}

/** `who` is spread into the request: { slug, key } for an owner, { op } for the operator. */
export function Alerts({ who, count, compact, onChange, title = 'לקבל התראה כשלקוח מחכה', about = 'כשהנציג לא יודע תשובה, כשמישהו רוצה להתקדם, וכשיש רצון חדש בתחום שלך ברשת. בלי תוכן השיחה.' }: {
  who: Record<string, unknown>; count?: number; compact?: boolean; onChange?: () => void; title?: string; about?: string;
}) {
  const [st, setSt] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { void alertState().then(setSt).catch(() => setSt('none')); }, []);
  // the browser may be subscribed for another representative but not for this one
  const on = st === 'on' && count !== 0;
  const flip = async (turnOn: boolean) => {
    setBusy(true); setErr(null);
    try {
      if (turnOn) setSt(await turnAlertsOn(who)); else { await turnAlertsOff(who); setSt('off'); }
      haptic.success(); onChange?.();
    } catch (e) { setErr(said(e)); }
    setBusy(false);
  };
  if (st === null || (compact && (on || st === 'none' || st === 'denied'))) return null;
  return (
    <Panel style={{ gap: 8 }}>
      <H size={17}>{on ? 'ההתראות פועלות' : title}</H>
      {st === 'app' ? <Small>התראות עובדות דרך הדפדפן. בטלפון: לפתוח את app.one01.io/biz, להתחבר עם קוד הניהול, ולהפעיל שם.</Small>
        : st === 'install' ? <Small>באייפון: כפתור השיתוף, "הוספה למסך הבית", ואז לפתוח משם ולהפעיל כאן.</Small>
          : st === 'denied' ? <Small>הדפדפן חוסם התראות מהאתר הזה. אפשר לשנות את זה בהגדרות האתר בדפדפן.</Small>
            : st === 'none' ? <Small>הדפדפן הזה לא תומך בהתראות.</Small>
              : <Small>{about}</Small>}
      <Oops text={err} />
      {(st === 'off' || (st === 'on' && !on)) && <Action label={busy ? 'מפעיל…' : 'להפעיל התראות'} disabled={busy} onPress={() => { void flip(true); }} style={{ alignSelf: 'flex-start' }} />}
      {on && <Action kind="text" label="לכבות במכשיר הזה" disabled={busy} onPress={() => { void flip(false); }} style={{ alignSelf: 'flex-start' }} />}
    </Panel>
  );
}

export function Plan({ p, me, data, load }: { p: RepProfile; me: ManagedRep; data: NetOwner | null; load: () => Promise<void> }) {
  const [note, setNote] = useState('');
  const [months, setMonths] = useState<'1' | '3' | '12'>('1');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const until = new Date(p.plan_until);
  const over = until.getTime() < Date.now();
  const pending = data?.payments.find((x) => x.status === 'pending');
  const paid = data?.payments.some((x) => x.status === 'approved');
  const ask = async () => {
    setBusy(true); setErr(null);
    try { await net({ action: 'plan', slug: me.slug, key: me.key, months: Number(months), note }); haptic.success(); setNote(''); await load(); } catch (e) { setErr(said(e)); }
    setBusy(false);
  };
  return (
    <Panel style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <H size={17}>{paid ? 'המנוי' : over ? 'הניסיון הסתיים' : 'ניסיון ללא עלות'}</H>
        <Small color={over ? B.red : B.soft}>{over ? `הסתיים ב-${until.toLocaleDateString('he-IL')}. הנציג לא עונה, והמידע שמור.` : `פעיל עד ${until.toLocaleDateString('he-IL')}.`}</Small>
      </View>
      {pending ? (
        <Small>{pending.months === 1 ? 'בקשה לחודש' : `בקשה ל-${pending.months} חודשים`} נשלחה {ago(pending.created_at)} ומחכה לאישור.</Small>
      ) : p.status !== 'demo' && data && (
        <>
          {!!data.price && <T w="500" style={{ color: B.ink }}>{data.price}</T>}
          <Choice value={months} onChange={setMonths} options={[{ v: '1', label: 'חודש' }, { v: '3', label: '3 חודשים' }, { v: '12', label: 'שנה' }]} />
          {!!data.pay_url && <Action label="לעבור לתשלום" onPress={() => { void Linking.openURL(data.pay_url ?? ''); }} />}
          <Field label={data.pay_url ? 'שם המשלם, כדי לזהות את התשלום' : 'איך לחזור אליך לגבי התשלום'} value={note} onChangeText={setNote} maxLength={200} hint="לא לכתוב כאן פרטי כרטיס." />
          <Oops text={err} />
          <Action kind={data.pay_url ? 'side' : 'main'} label={busy ? 'שולח…' : data.pay_url ? 'שילמתי, לאשר את המנוי' : 'לבקש מנוי'} disabled={busy || !note.trim()} onPress={() => { void ask(); }} />
        </>
      )}
    </Panel>
  );
}

export function NetworkTab({ p, me, data, err, load }: { p: RepProfile; me: ManagedRep; data: NetOwner | null; err: string | null; load: () => Promise<void> }) {
  if (!data) return err ? <Oops text={err} /> : <Small>טוען…</Small>;
  return (
    <View style={{ gap: 14 }}>
      <Presence key={`${data.listed}${data.category}`} p={p} me={me} data={data} load={load} />
      {data.listed && (
        <View style={{ gap: 12 }}>
          <H size={20}>מה אנשים רוצים בתחום שלך</H>
          {data.wants.length === 0 && <Small>עוד אין רצונות בתחום. כשיהיו, תגיע התראה.</Small>}
          {data.wants.map((w) => <Offer key={w.id} w={w} me={me} mine={data.offers.find((o) => o.want_id === w.id)?.body} load={load} />)}
        </View>
      )}
    </View>
  );
}

function Presence({ p, me, data, load }: { p: RepProfile; me: ManagedRep; data: NetOwner; load: () => Promise<void> }) {
  const [category, setCategory] = useState(data.category);
  const [area, setArea] = useState(data.area);
  const [on, setOn] = useState(data.listed);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const same = category === data.category && area === data.area && on === data.listed;
  const save = async () => {
    setBusy(true); setErr(null);
    try { await net({ action: 'presence', slug: me.slug, key: me.key, category, area, listed: on }); haptic.success(); await load(); } catch (e) { setErr(said(e)); }
    setBusy(false);
  };
  return (
    <Panel style={{ gap: 12 }}>
      <H size={18}>להופיע ברשת</H>
      <Small>מי ששואל שאלה בתחום שלך יקבל תשובה גם מהנציג שלך. השם, השורה שמתחתיו והאזור יהיו גלויים לכולם.</Small>
      {p.status !== 'live' ? <Small color={B.amber}>הרשת פתוחה לנציגים רשמיים. אפשר להפוך לרשמי בטאב "שיתוף".</Small> : (
        <>
          <Choice value={category} onChange={setCategory} options={CATEGORIES.map(([v, label]) => ({ v: v as string, label }))} />
          <Field label="אזור" value={area} onChangeText={setArea} maxLength={40} placeholder="חיפה והקריות" />
          <Tick on={on} onChange={setOn} label="להציג את הנציג ברשת" />
          <Oops text={err} />
          <Action label={busy ? 'שומר…' : same ? 'הכול שמור' : 'לשמור'} disabled={busy || same} onPress={() => { void save(); }} />
        </>
      )}
    </Panel>
  );
}

function Offer({ w, me, mine, load }: { w: NetWant; me: ManagedRep; mine?: string; load: () => Promise<void> }) {
  const [v, setV] = useState(mine ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setBusy(true); setErr(null);
    try { await net({ action: 'offer', slug: me.slug, key: me.key, id: w.id, text: v }); haptic.success(); await load(); } catch (e) { setErr(said(e)); }
    setBusy(false);
  };
  return (
    <Panel style={{ gap: 10 }}>
      <T w="500" style={{ color: B.ink, fontSize: 18, lineHeight: 26 }}>{w.text}</T>
      <Small>{[w.voices === 1 ? 'אחד רוצה את זה' : `${w.voices} רוצים את זה`, w.area, ago(w.created_at)].filter(Boolean).join(' · ')}</Small>
      <Field label={mine ? 'ההצעה שלך, גלויה ברצון' : 'ההצעה שלך'} value={v} onChangeText={setV} multiline maxLength={400} hint="בלי טלפון וקישורים. מי שמתעניין עובר לדבר עם הנציג שלך." />
      <Oops text={err} />
      <Action kind={mine ? 'side' : 'main'} label={busy ? 'שולח…' : mine ? 'לעדכן' : 'להציע'} disabled={busy || v.trim().length < 2 || v === mine} onPress={() => { void send(); }} style={{ alignSelf: 'flex-start' }} />
    </Panel>
  );
}
