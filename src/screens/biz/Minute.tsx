/** Minute — a business with a price list: a few details, a photo of the list, and it answers, books and sells. */
import React, { useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { pickShot } from '../../utils/pickShot';
import { call, rep, repLink, siteOrigin, type RepProfile } from '../../services/rep';
import { net } from '../../services/net';
import { readHours, shop, SHOP_RULES, STARTERS, type ShopItem, type ShopMode } from '../../services/shop';
import { useBizStore, type ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Check, found, type Found } from './Catalog';
import { Handover } from './Console';
import { Action, B, Choice, CopyAction, Face, Field, H, Oops, Panel, Small, Tick } from './kit';

type Kind = 'barber' | 'beauty' | 'care' | 'lessons' | 'fix' | 'food' | 'cafe' | 'clothes' | 'gifts';
const KINDS: Record<Kind, { label: string; mode: ShopMode; category: string; accent: string; start: string }> = {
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
const KIND_LIST = (Object.keys(KINDS) as Kind[]).map((v) => ({ v, label: KINDS[v].label }));
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Minute({ demo, onDone, onOpen }: { demo: boolean; onDone: () => void; onOpen: (slug: string) => void }) {
  const add = useBizStore((s) => s.add);
  const [who, setWho] = useState<'mine' | 'demo'>(demo ? 'demo' : 'mine');
  const [kind, setKind] = useState<Kind>('barber');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [hours, setHours] = useState(['', '', '']); // Sunday to Thursday, Friday, Saturday
  const [sure, setSure] = useState(false);
  const [shots, setShots] = useState<string[][]>([]);
  const [step, setStep] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [list, setList] = useState<Found[] | null>(null);
  const [made, setMade] = useState<{ me: ManagedRep; profile: RepProfile } | null>(null);
  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const busy = step !== null;
  const started = useRef(false);
  const k = KINDS[kind];
  const times = hours.map(readHours);
  const hoursOk = times.every((t) => t !== null);
  const open = times.some((t) => t && t.length > 0);
  const run = async (first: string, job: () => Promise<void>) => {
    setStep(first); setErr(null);
    try { await job(); } catch (e) { haptic.warning(); setErr(said(e)); }
    setStep(null);
  };

  /** It already answers, so the pictures come while the person looks around. */
  const pictures = async (me: ManagedRep) => {
    setDrawing(true);
    try {
      for (let i = 0; i < 4; i++) {
        const r = await call<{ done: number; left: number }>('studio', { action: 'fill', slug: me.slug, key: me.key });
        if (r.left === 0 || r.done === 0) break;
      }
    } catch { /* the console has a button for it */ }
    setDrawing(false);
  };

  const build = () => run('פותח את הנציג…', async () => {
    let m = made;
    if (!m) {
      if (started.current) return; // a double tap must not make two businesses
      started.current = true;
      try {
        // only what was typed here. Nothing is guessed, so there is nothing to correct
        const text = [['ראשון עד חמישי', hours[0]], ['שישי', hours[1]], ['שבת', hours[2]]].map(([d, h]) => `${d}: ${h.trim() || 'סגור'}`).join('. ');
        const facts = [...(open ? [{ id: 'hours', topic: 'שעות פתיחה', text: `${text}.`, tier: 'open' }] : []), ...(address.trim() ? [{ id: 'address', topic: 'כתובת', text: `הכתובת היא ${address.trim()}.`, tier: 'open' }] : [])];
        const r = await rep<{ key: string; profile: RepProfile }>({
          action: 'create', kind: 'business', status: who === 'demo' ? 'demo' : 'live', authorized: who === 'mine' && sure, name: name.trim(), tagline: '', accent: k.accent,
          phone: who === 'mine' ? phone.trim() || null : null, facts,
          greeting: `שלום, כאן הנציג הדיגיטלי של ${name.trim()}. אפשר לשאול על מחירים, או ${k.mode === 'service' ? 'לקבוע תור' : 'להזמין'} כאן.`,
          suggestions: [k.mode === 'service' ? 'לקבוע תור' : 'להזמין', ...(open ? ['מתי פתוחים?'] : []), ...(address.trim() ? ['מה הכתובת?'] : [])],
        });
        m = { me: { slug: r.profile.slug, key: r.key, name: r.profile.name }, profile: r.profile };
        add(m.me); setMade(m);
      } finally { started.current = false; }
    }
    const { me } = m;
    const day = (i: number) => times[i === 6 ? 2 : i === 5 ? 1 : 0] ?? [];
    await shop({ action: 'setup', slug: me.slug, key: me.key, mode: k.mode, shop: { ...SHOP_RULES, address: address.trim(), hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, day(i)])) } });
    await net({ action: 'presence', slug: me.slug, key: me.key, listed: false, category: k.category, area: '' }).catch(() => undefined);
    if (shots.length > 0) {
      const all: Found[] = [];
      for (const [i, images] of shots.entries()) {
        setStep(shots.length > 1 ? `קורא תמונה ${i + 1} מתוך ${shots.length}, פעמיים…` : 'קורא את המחירון, פעמיים…');
        const r = await call<{ items: Omit<ShopItem, 'id'>[] }>('studio', { action: 'menu', slug: me.slug, key: me.key, images });
        for (const x of found(r.items)) if (!all.some((y) => y.name === x.name)) all.push(x);
      }
      setList(all);
      return;
    }
    // no photo: names to start from, hidden until each has a price
    const start = STARTERS[k.mode].find((s) => s.label === k.start);
    if (start) await shop({ action: 'items', slug: me.slug, key: me.key, items: start.items.map(([section, n, minutes]) => ({ section, name: n, minutes, price: null, state: 'off' })) });
    haptic.success(); setReady(true);
  });

  if (made && ready) return <Done made={made} photo={shots.length > 0} drawing={drawing} onOpen={onOpen} />;
  if (made && list) {
    return (
      <View style={{ gap: 14 }}>
        <H size={24}>{made.profile.name}</H>
        <Oops text={err} />
        {busy ? <Panel><T w="500" style={{ color: B.green }}>{step}</T></Panel>
          : <Check list={list} setList={setList} busy={busy} onBack={() => { setList(null); setShots([]); }} onSave={(on) => { void run('שומר…', async () => { await shop({ action: 'items', slug: made.me.slug, key: made.me.key, items: on }); haptic.success(); setReady(true); void pictures(made.me); }); }} />}
      </View>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      <H size={26}>נציג בדקה</H>
      <Choice value={who} onChange={setWho} options={[{ v: 'mine', label: 'לעסק שלי' }, { v: 'demo', label: 'הדגמה לעסק אחר' }]} />
      <Field label="שם העסק" value={name} onChangeText={setName} maxLength={80} editable={!made} />
      <Choice value={kind} onChange={setKind} options={KIND_LIST} />
      <Panel style={{ gap: 10 }}>
        <H size={17}>{k.mode === 'service' ? 'המחירון' : 'התפריט או המחירון'}</H>
        <Small>צילום ברור של השלט, הדף או המסך. כל צילום נקרא פעמיים, ובודקים ביחד לפני ששומרים.</Small>
        {shots.length > 0 && <T w="500" style={{ color: B.green, fontSize: 16 }}>{shots.length === 1 ? 'תמונה אחת מוכנה' : `${shots.length} תמונות מוכנות`}</T>}
        <Action kind="side" label={shots.length ? 'עוד תמונה' : 'לצלם או לצרף'} disabled={busy || shots.length >= 4} style={{ alignSelf: 'flex-start' }}
          onPress={() => { pickShot().then((x) => { if (x) { haptic.success(); setShots((s) => [...s, x]); } }).catch((e: unknown) => setErr(said(e))); }} />
      </Panel>
      <Panel style={{ gap: 10 }}>
        <H size={17}>שעות פתיחה</H>
        <Small>לדוגמה 9-19, או 9-13, 16-20. ריק = סגור.{k.mode === 'service' ? ' בלי שעות אי אפשר לקבוע תור.' : ''}</Small>
        {['ראשון עד חמישי', 'שישי', 'שבת'].map((d, i) => <Field key={d} label={d} value={hours[i]} onChangeText={(v) => setHours(hours.map((h, n) => (n === i ? v : h)))} placeholder="סגור" hint={times[i] === null ? 'לא הבנתי. לדוגמה: 9:00-19:00' : undefined} />)}
      </Panel>
      <Field label="כתובת (לא חובה)" value={address} onChangeText={setAddress} maxLength={120} />
      {who === 'mine' && <Field label="וואטסאפ של העסק" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="050-1234567" hint="לקוחות שמבקשים תור או הזמנה יוכלו לכתוב לך לכאן." />}
      {who === 'mine' && <Tick on={sure} onChange={setSure} label="העסק שלי או שמותר לי לפעול בשמו, והפרטים כאן נכונים." />}
      <Oops text={err} />
      <Action label={step ?? (made ? 'להמשיך' : 'לבנות')} disabled={busy || name.trim().length < 2 || !hoursOk || (who === 'mine' && !sure)} onPress={() => { void build(); }} />
      <Action kind="text" label="חזרה" onPress={() => (made ? onOpen(made.me.slug) : onDone())} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}

function Done({ made: { me, profile: p }, photo, drawing, onOpen }: { made: { me: ManagedRep; profile: RepProfile }; photo: boolean; drawing: boolean; onOpen: (slug: string) => void }) {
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
