/** Minute — a business with a price list: a few details, a photo of the list, and it answers, books and sells. The talk that asks for them is Create. */
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { call, rep, repLink, siteOrigin, type RepProfile } from '../../services/rep';
import { net } from '../../services/net';
import { readHours, shop, SHOP_RULES, STARTERS, type ShopItem, type ShopMode } from '../../services/shop';
import type { ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { found, type Found } from './Catalog';
import { Handover } from './Console';
import { Action, B, CopyAction, Face, H, Oops, Panel, Small } from './kit';

export type Kind = 'barber' | 'beauty' | 'care' | 'lessons' | 'fix' | 'food' | 'cafe' | 'clothes' | 'gifts';
export const KINDS: Record<Kind, { label: string; mode: ShopMode; category: string; accent: string; start: string }> = {
  barber: { label: 'מספרה', mode: 'service', category: 'beauty', accent: '#1F4E8C', start: 'ספרות' },
  beauty: { label: 'יופי', mode: 'service', category: 'beauty', accent: '#7A3E9D', start: 'יופי' },
  care: { label: 'טיפולים', mode: 'service', category: 'health', accent: '#0B6B4F', start: 'טיפול' },
  lessons: { label: 'שיעורים', mode: 'service', category: 'learn', accent: '#1F4E8C', start: 'שיעורים' },
  fix: { label: 'רכב ותיקונים', mode: 'service', category: 'home', accent: '#2B2F36', start: 'רכב ובית' },
  food: { label: 'אוכל', mode: 'shop', category: 'food', accent: '#B03A48', start: 'פיצרייה' },
  cafe: { label: 'בית קפה', mode: 'shop', category: 'food', accent: '#9A5B13', start: 'בית קפה' },
  clothes: { label: 'בגדים', mode: 'shop', category: 'other', accent: '#2B2F36', start: 'בגדים' },
  gifts: { label: 'פרחים ומתנות', mode: 'shop', category: 'other', accent: '#0B6B4F', start: 'מתנות ופרחים' },
};
export const KIND_LIST = (Object.keys(KINDS) as Kind[]).map((v) => ({ v, label: KINDS[v].label }));
export const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

export type Who = 'mine' | 'demo';
export interface Made { me: ManagedRep; profile: RepProfile }
export interface Launch { who: Who; sure: boolean; name: string; kind: Kind; address: string; phone: string; hours: string[]; shots: string[][] }

/** It already answers, so the pictures come while the person looks around. */
export async function drawPictures(me: ManagedRep) {
  try {
    for (let i = 0; i < 4; i++) {
      const r = await call<{ done: number; left: number }>('studio', { action: 'fill', slug: me.slug, key: me.key });
      if (r.left === 0 || r.done === 0) break;
    }
  } catch { /* the console has a button for it */ }
}

/**
 * Makes the representative (once: pass back what was made to continue after an error), opens its shop, and
 * reads the price list. Returns what was read for checking, or null when sample names were put in instead.
 * Only what was typed is used. Nothing is guessed, so there is nothing to correct.
 */
export async function launch(x: Launch, made: Made | null, step: (s: string) => void, add: (m: ManagedRep) => void): Promise<{ made: Made; list: Found[] | null }> {
  const k = KINDS[x.kind];
  const times = x.hours.map(readHours);
  const open = times.some((t) => t && t.length > 0);
  let m = made;
  if (!m) {
    step('פותח את הנציג…');
    const text = [['ראשון עד חמישי', x.hours[0]], ['שישי', x.hours[1]], ['שבת', x.hours[2]]].map(([d, h]) => `${d}: ${h.trim() || 'סגור'}`).join('. ');
    const facts = [...(open ? [{ id: 'hours', topic: 'שעות פתיחה', text: `${text}.`, tier: 'open' }] : []), ...(x.address.trim() ? [{ id: 'address', topic: 'כתובת', text: `הכתובת היא ${x.address.trim()}.`, tier: 'open' }] : [])];
    const r = await rep<{ key: string; profile: RepProfile }>({
      action: 'create', kind: 'business', status: x.who === 'demo' ? 'demo' : 'live', authorized: x.who === 'mine' && x.sure, name: x.name.trim(), tagline: '', accent: k.accent,
      phone: x.who === 'mine' ? x.phone.trim() || null : null, facts,
      greeting: `שלום, כאן הנציג הדיגיטלי של ${x.name.trim()}. אפשר לשאול על מחירים, או ${k.mode === 'service' ? 'לקבוע תור' : 'להזמין'} כאן.`,
      suggestions: [k.mode === 'service' ? 'לקבוע תור' : 'להזמין', ...(open ? ['מתי פתוחים?'] : []), ...(x.address.trim() ? ['מה הכתובת?'] : [])],
    });
    m = { me: { slug: r.profile.slug, key: r.key, name: r.profile.name }, profile: r.profile };
    add(m.me);
  }
  const { me } = m;
  step('מסדר את השעות והתורים…');
  const day = (i: number) => times[i === 6 ? 2 : i === 5 ? 1 : 0] ?? [];
  await shop({ action: 'setup', slug: me.slug, key: me.key, mode: k.mode, shop: { ...SHOP_RULES, address: x.address.trim(), hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, day(i)])) } });
  await net({ action: 'presence', slug: me.slug, key: me.key, listed: false, category: k.category, area: '' }).catch(() => undefined);
  if (x.shots.length > 0) {
    const all: Found[] = [];
    for (const [i, images] of x.shots.entries()) {
      step(x.shots.length > 1 ? `קורא תמונה ${i + 1} מתוך ${x.shots.length}, פעמיים…` : 'קורא את המחירון, פעמיים…');
      const r = await call<{ items: Omit<ShopItem, 'id'>[] }>('studio', { action: 'menu', slug: me.slug, key: me.key, images });
      for (const y of found(r.items)) if (!all.some((z) => z.name === y.name)) all.push(y);
    }
    return { made: m, list: all };
  }
  // no photo: names to start from, hidden until each has a price
  const start = STARTERS[k.mode].find((s) => s.label === k.start);
  if (start) await shop({ action: 'items', slug: me.slug, key: me.key, items: start.items.map(([section, n, minutes]) => ({ section, name: n, minutes, price: null, state: 'off' })) });
  return { made: m, list: null };
}

export function Done({ made: { me, profile: p }, photo, drawing, onOpen }: { made: { me: ManagedRep; profile: RepProfile }; photo: boolean; drawing: boolean; onOpen: (slug: string) => void }) {
  const link = repLink(p.slug);
  const [err, setErr] = useState<string | null>(null);
  const go = async <R,>(body: Record<string, unknown>): Promise<R | null> => {
    try { return await rep<R>({ ...body, slug: me.slug, key: me.key }); } catch (e) { setErr(said(e)); return null; }
  };
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
        <Face color={p.accent} size={72} />
        <H size={26}>הנציג של {p.name} עונה</H>
      </View>
      {drawing && <Small color={B.green}>הנציג כבר עובד. תמונות להמחשה מתווספות ברקע, בערך חצי דקה.</Small>}
      {!photo && <Panel style={{ borderWidth: 1, borderColor: '#EBCF8E' }}><T w="500" style={{ color: B.amber, fontSize: 16 }}>הוספתי שמות לדוגמה בלי מחירים. הם מוסתרים עד שכותבים מחיר.</T></Panel>}
      <Panel style={{ gap: 10 }}>
        <T w="500" selectable style={{ color: B.green, fontSize: 16 }}>{link}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action label="לראות כמו לקוח" onPress={() => { void Linking.openURL(link); }} />
          <CopyAction value={link} label="להעתיק קישור" />
          {p.status === 'live' && <Action kind="side" label="כרטיס QR לדלפק" onPress={() => { void Linking.openURL(`${siteOrigin()}/card/?${p.slug}`); }} />}
        </View>
      </Panel>
      <Oops text={err} />
      {p.status === 'demo' && <Handover p={p} go={go} />}
      <Panel style={{ gap: 10 }}>
        <H size={17}>קוד הניהול</H>
        <Small>מי שמחזיק בקוד מנהל את הנציג. הוא נשמר במכשיר הזה. כדאי לשמור עותק, כי אי אפשר לשחזר אותו.</Small>
        <CopyAction value={`${me.slug}.${me.key}`} label="להעתיק את קוד הניהול" style={{ alignSelf: 'flex-start' }} />
      </Panel>
      <Action label={photo ? 'לקונסולה' : 'לכתוב מחירים'} onPress={() => onOpen(me.slug)} />
    </View>
  );
}
