/** Admin — the operator's board: approve plans, set the price and payment link, review reported wants, see every representative. */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { CATEGORIES, net, type NetAdmin } from '../../services/net';
import { repLink, type RepProfile } from '../../services/rep';
import { useBizStore } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Pill } from './Console';
import { Art } from './Art';
import { Action, ago, B, Field, H, Oops, Panel, Small } from './kit';
import { Alerts } from './Network';
import { WebPages } from './WebPages';

export function Admin({ op, onBack }: { op: string; onBack: () => void }) {
  const setOperator = useBizStore((s) => s.setOperator);
  const [d, setD] = useState<NetAdmin | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setD(await net<NetAdmin>({ action: 'admin', op })); setErr(null); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [op]);
  useEffect(() => { void load(); }, [load]);
  const go = async (body: Record<string, unknown>) => {
    try { await net({ ...body, op }); haptic.success(); await load(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const name = (id: number) => d?.reps.find((r) => r.id === id)?.name ?? '';
  const live = d?.reps.filter((r) => r.status === 'live') ?? [];
  const talks = d?.reps.reduce((n, r) => n + r.week, 0) ?? 0;

  return (
    <View style={{ gap: 16 }}>
      <Action kind="text" label="חזרה" onPress={onBack} style={{ alignSelf: 'flex-start' }} />
      <View>
        <H size={26}>ניהול ONE</H>
        {d && <Small>{d.reps.length === 1 ? 'נציג אחד' : `${d.reps.length} נציגים`}, {live.length === 1 ? 'אחד רשמי' : `${live.length} רשמיים`}. {talks === 1 ? 'שיחה אחת' : `${talks} שיחות`} בשבוע האחרון.</Small>}
      </View>
      <Oops text={err} />
      {!d && !err && <Small>טוען…</Small>}
      {d && (
        <>
          {d.payments.length > 0 && <H size={19}>מחכים לאישור תשלום</H>}
          {d.payments.map((x) => (
            <Panel key={x.id} style={{ gap: 8, borderWidth: 1, borderColor: '#EBCF8E' }}>
              <T w="500" style={{ color: B.ink }}>{name(x.profile_id)}, {x.months === 1 ? 'חודש' : `${x.months} חודשים`}</T>
              <Small>{x.note} · {ago(x.created_at)}</Small>
              <Small>לאשר רק אחרי שהתשלום נראה אצלך.</Small>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Action label={`לאשר, עוד ${x.months * 30} יום`} onPress={() => { void go({ action: 'approve', id: x.id, ok: true }); }} />
                <Action kind="side" label="לדחות" onPress={() => { void go({ action: 'approve', id: x.id, ok: false }); }} />
              </View>
            </Panel>
          ))}
          {d.review.length > 0 && <H size={19}>רצונות שדווחו</H>}
          {d.review.map((w) => (
            <Panel key={w.id} style={{ gap: 8 }}>
              <T style={{ color: B.ink }}>{w.text}</T>
              <Small>{w.reports} דיווחים</Small>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Action kind="side" label="להחזיר לפיד" onPress={() => { void go({ action: 'judge', id: w.id, keep: true }); }} />
                <Action kind="danger" label="להסיר" onPress={() => { void go({ action: 'judge', id: w.id, keep: false }); }} />
              </View>
            </Panel>
          ))}
          <WebPages op={op} />
          <Art op={op} />
          <Money key={`${d.plan.price}${d.plan.pay_url}`} d={d} go={go} />
          <Alerts who={{ op }} title="לקבל התראות ניהול" about="כשבעל עסק מבקש מנוי, מדווח ששילם, או מבקש לקחת דף שנבנה מהרשת." />
          <H size={19}>כל הנציגים</H>
          {d.reps.map((r) => (
            <Panel key={r.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T w="500" style={{ color: B.ink, flex: 1 }}>{r.name}</T>
                <Pill p={r as unknown as RepProfile} />
              </View>
              <Small>{[CATEGORIES.find(([k]) => k === r.category)?.[1], r.listed ? 'ברשת' : '', r.week === 1 ? 'שיחה אחת השבוע' : `${r.week} שיחות השבוע`, `עד ${new Date(r.plan_until).toLocaleDateString('he-IL')}`].filter(Boolean).join(' · ')}</Small>
              <Action kind="text" label="לפתוח את דף הלקוחות" onPress={() => { void Linking.openURL(repLink(r.slug)); }} style={{ alignSelf: 'flex-start' }} />
            </Panel>
          ))}
          <Action kind="text" label="לנתק את הניהול מהמכשיר הזה" onPress={() => { setOperator(null); onBack(); }} style={{ alignSelf: 'flex-start' }} />
        </>
      )}
    </View>
  );
}

function Money({ d, go }: { d: NetAdmin; go: (b: Record<string, unknown>) => Promise<void> }) {
  const [price, setPrice] = useState(d.plan.price ?? '');
  const [url, setUrl] = useState(d.plan.pay_url ?? '');
  const same = price === (d.plan.price ?? '') && url === (d.plan.pay_url ?? '');
  return (
    <Panel style={{ gap: 12 }}>
      <H size={19}>מחיר ותשלום</H>
      <Field label="המחיר, כמו שלקוחות יראו אותו" value={price} onChangeText={setPrice} maxLength={60} placeholder="149 ₪ לחודש" />
      <Field label="קישור לתשלום" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" maxLength={500} placeholder="https://" hint="קישור מספק הסליקה שלך. בלי קישור, בעלי עסקים יכולים רק לבקש מנוי." />
      <Action label={same ? 'הכול שמור' : 'לשמור'} disabled={same} onPress={() => { void go({ action: 'settings', price, pay_url: url.trim() }); }} />
    </Panel>
  );
}
