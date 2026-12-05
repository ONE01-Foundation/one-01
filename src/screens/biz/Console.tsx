/**
 * Console — one representative. `useConsole` holds what the server says about it; `Console` is the home
 * screen (who, what to do now, what waits for you, the day's work), and `Setup` is everything you set once
 * (what it knows, sharing, the network, the plan), opened from the face.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { claimLink, rep, repLink, siteOrigin, prettyPhone, RepError, type RepConversation, type RepHome, type RepMessage, type RepProfile, type RepQuestion } from '../../services/rep';
import { useBizStore, type ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Catalog } from './Catalog';
import { Customers } from './Customers';
import { Orders, PartnerAsk, partnerAsks, Request, sentBy, useShop, waiting as asked } from './Orders';
import { dateOf, money, staffName, timeOf, type ShopBoard } from '../../services/shop';
import { Pictures, useMedia } from './Pictures';
import { Alerts, NetworkTab, Plan, useOwnerNet } from './Network';
import { Action, ago, B, CopyAction, Face, Facts, Field, H, Oops, Panel, Small, Tick } from './kit';
import { Card, Icon, O, Pills, Title } from './look';

export type Tab = 'wait' | 'orders' | 'people' | 'items' | 'talks';
export type SetupTab = 'know' | 'share' | 'net' | 'plan';
type Go = <R>(body: Record<string, unknown>) => Promise<R | null>;

export const expired = (p: RepProfile) => new Date(p.plan_until).getTime() < Date.now();
export function statusOf(p: RepProfile): { label: string; fg: string; bg: string } {
  if (p.status === 'off') return { label: 'כבוי', fg: B.soft, bg: B.ground };
  if (expired(p)) return { label: 'הניסיון הסתיים', fg: B.red, bg: '#FBE9E6' };
  return p.status === 'demo' ? { label: 'הדגמה', fg: B.amber, bg: B.amberWash } : { label: 'פעיל', fg: B.green, bg: B.greenWash };
}
export const Pill = ({ p }: { p: RepProfile }) => {
  const s = statusOf(p);
  return <View style={{ backgroundColor: s.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 }}><T w="500" style={{ color: s.fg, fontSize: 14, lineHeight: 20 }}>{s.label}</T></View>;
};

export function useConsole(me: ManagedRep) {
  const [home, setHome] = useState<RepHome | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const live = useRef(true);
  const own = useOwnerNet(me);
  const pics = useMedia(me.slug);
  const sells = useShop(me);
  const load = useCallback(async () => {
    try {
      const h = await rep<RepHome>({ action: 'home', slug: me.slug, key: me.key });
      if (live.current) { setHome(h); setErr(null); }
    } catch (e) {
      if (live.current) setErr(e instanceof RepError ? e.message : String(e));
    }
  }, [me.slug, me.key]);
  useEffect(() => {
    live.current = true;
    void load();
    const i = setInterval(() => { if (AppState.currentState !== 'background') void load(); }, 20000);
    return () => { live.current = false; clearInterval(i); };
  }, [load]);
  const go: Go = useCallback(async <R,>(body: Record<string, unknown>) => {
    try {
      const r = await rep<R>({ ...body, slug: me.slug, key: me.key });
      setErr(null);
      void load();
      return r;
    } catch (e) {
      haptic.warning();
      setErr(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, [me.slug, me.key, load]);
  const leads = home?.conversations.filter((c) => c.status === 'lead') ?? [];
  const requests = asked(sells.board);
  const pals = partnerAsks(sells.board);
  const waiting = leads.length + (home?.questions.length ?? 0) + requests.length + pals.length;
  return { me, home, err, setErr, load, go, own, pics, sells, leads, requests, pals, waiting };
}
export type ConsoleData = ReturnType<typeof useConsole>;

/* ───────── what ONE tells you when you open it ───────── */

const hello = () => {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false }).format(new Date()));
  return h >= 5 && h < 12 ? 'בוקר טוב.' : h < 16 ? 'צהריים טובים.' : h < 21 ? 'ערב טוב.' : 'לילה טוב.';
};
const many = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);

/** Only what the server says, in a sentence each. Nothing here is guessed. */
export function briefing(d: ConsoleData): string[] {
  const out: string[] = [];
  const b: ShopBoard | null = d.sells.board;
  const p = d.home?.profile;
  if (!p) return out;
  if (d.requests.length) out.push(`${many(d.requests.length, 'בקשה אחת מחכה', 'בקשות מחכות')} לאישור שלך${d.requests[0]?.name ? `, הראשונה של ${d.requests[0].name}` : ''}.`);
  if (d.home?.questions.length) out.push(`הנציג ${d.home.questions.length === 1 ? 'שואל אותך שאלה אחת' : `שואל אותך ${d.home.questions.length} שאלות`} שהוא לא ידע לענות עליהן. התשובה שלך נשמרת לפעם הבאה.`);
  if (d.leads.length) out.push(`${d.leads[0].customer_name ?? 'פונה'} ${d.leads.length > 1 ? `ועוד ${d.leads.length - 1} רוצים` : 'רוצה'} להתקדם, ומחכים שתחזור אליהם.`);
  if (b?.mode === 'service') {
    const today = dateOf(new Date());
    const day = b.next.filter((o) => o.starts_at && dateOf(o.starts_at) === today && (o.kind === 'booking' || o.kind === 'class') && (o.status === 'confirmed' || o.status === 'new'));
    if (day.length) out.push(`היום ${many(day.length, 'תור אחד', 'תורים')}, ${day.length === 1 ? '' : 'הראשון '}ב-${timeOf(day[0].starts_at ?? '')}${day[0].name ? ` (${day[0].name})` : ''}.`);
    else out.push('היום אין תורים ביומן.');
    const gap = b.gaps?.find((g) => g.date === today);
    if (gap) out.push(`יש היום חלון פנוי ${gap.from}–${gap.to}${gap.who.length ? `, ו-${many(gap.who.length, 'לקוח אחד שהגיע הזמן שלו', 'לקוחות שהגיע הזמן שלהם')} לחזור` : ''}.`);
  }
  if (b?.mode === 'shop') {
    const fresh = b.recent.filter((o) => o.kind === 'order' && o.status === 'confirmed' && dateOf(o.created_at) === dateOf(new Date()));
    if (fresh.length) out.push(`היום ${many(fresh.length, 'הזמנה אחת אושרה', 'הזמנות אושרו')}.`);
  }
  const hidden = b?.items.filter((x) => x.price === null && x.state === 'off').length ?? 0;
  if (hidden) out.push(`${many(hidden, b?.mode === 'service' ? 'שירות אחד מחכה' : 'פריט אחד מחכה', b?.mode === 'service' ? 'שירותים מחכים' : 'פריטים מחכים')} למחיר. עד שיש מחיר, לקוחות לא רואים ${hidden === 1 ? 'אותו' : 'אותם'}.`);
  if (b?.passed?.length) out.push(`${many(b.passed.length, 'תור אחד שעבר מחכה', 'תורים שעברו מחכים')} שתסמן אם הגיעו.`);
  if (b?.due?.length) out.push(`${many(b.due.length, 'לקוח אחד שביקש', 'לקוחות שביקשו')} לשמוע כשהגיע הזמן שוב, והוא הגיע.`);
  if (b?.reviews?.ask.length) out.push(`${many(b.reviews.ask.length, 'לקוח אחד מהשבוע', 'לקוחות מהשבוע')} עוד לא ${b.reviews.ask.length === 1 ? 'התבקש' : 'התבקשו'} לכתוב ביקורת בגוגל.`);
  if (b?.weekly?.now.n) out.push(`השבוע ביומן ${many(b.weekly.now.n, 'תור אחד', 'תורים')}${b.weekly.now.sum ? `, ${money(b.weekly.now.sum)}` : ''}.`);
  const w = d.home?.week.conversations ?? 0;
  const leadsN = d.home?.week.leads ?? 0;
  if (w) out.push(`השבוע ${many(w, 'שיחה אחת', 'שיחות')} עם הנציג${leadsN ? `, ${leadsN === 1 ? 'אחת מהן הפכה' : `${leadsN} מהן הפכו`} לפנייה` : ''}.`);
  const left = Math.ceil((new Date(p.plan_until).getTime() - Date.now()) / 864e5);
  if (p.status !== 'demo' && left > 0 && left <= 5) out.push(`הניסיון נגמר בעוד ${many(left, 'יום אחד', 'ימים')}. אחרי זה הנציג מפסיק לענות, והמידע נשמר.`);
  if (p.status === 'demo') out.push('זה נציג הדגמה. לקוחות אמיתיים מגיעים אחרי שבעל העסק לוקח אותו.');
  if (!out.length) out.push('הכול שקט. הנציג עונה ללקוחות, ואגיד לך כשמשהו מחכה לך.');
  out[0] = `${hello()} ${out[0]}`;
  return out;
}

function Briefing({ lines }: { lines: string[] }) {
  const [i, setI] = useState(0);
  const n = lines.length;
  const at = Math.min(i, n - 1);
  return (
    <Pressable onPress={() => { if (n > 1) { haptic.select(); setI((at + 1) % n); } }} accessibilityRole="button" accessibilityHint={n > 1 ? 'לדבר הבא' : undefined} accessibilityLiveRegion="polite">
      <T w="600" style={{ color: O.ink, fontSize: 27, lineHeight: 38 }}>
        {lines[at]}{n > 1 && <T w="500" style={{ color: O.faint, fontSize: 24, lineHeight: 38 }}>{`  (${at + 1}/${n})`}</T>}
      </T>
    </Pressable>
  );
}

/* ───────── the home screen of a representative ───────── */

export function Console({ d, onSwitch, onSetup, onSearch, tab, setTab }: {
  d: ConsoleData; onSwitch: () => void; onSetup: (t?: SetupTab) => void; onSearch: () => void; tab: Tab; setTab: (t: Tab) => void;
}) {
  const { me, home, err, go, sells, leads, requests, pals, waiting } = d;
  const [open, setOpen] = useState<number | null>(null);
  const paid = d.own.data?.payments.some((x) => x.status === 'approved');

  if (!home) {
    return (
      <View style={{ gap: 14, paddingTop: 30 }}>
        <Pressable onPress={onSwitch} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Title>{me.name}</Title><Icon name="down" size={20} color={O.faint} />
        </Pressable>
        {err ? <Oops text={err} /> : <Small>טוען…</Small>}
      </View>
    );
  }
  const p = home.profile;
  const mode = sells.board?.mode ?? null;
  const talk = home.conversations.find((c) => c.id === open);
  const tabs: [Tab, string][] = [['wait', 'מחכה לי'], ...(mode ? [['orders', mode === 'service' ? 'יומן' : 'הזמנות'] as [Tab, string], ['people', 'לקוחות'] as [Tab, string]] : []), ['items', mode === 'service' ? 'שירותים' : mode === 'shop' ? 'פריטים' : 'מכירה'], ['talks', 'שיחות']];
  const line = p.status === 'off' ? 'כבוי. לקוחות לא מקבלים תשובות.' : expired(p) ? 'הניסיון הסתיים. הנציג לא עונה, והמידע שמור.'
    : waiting ? (waiting === 1 ? 'דבר אחד מחכה לך' : `${waiting} דברים מחכים לך`) : p.status === 'demo' ? 'נציג הדגמה' : 'עונה ללקוחות עכשיו';

  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable onPress={() => onSetup()} accessibilityRole="button" accessibilityLabel="הגדרות הנציג">
          <Face color={p.accent} size={64} src={d.pics.media.avatar} logo={d.pics.media.logo} />
        </Pressable>
        <Pressable onPress={onSwitch} accessibilityRole="button" accessibilityLabel={`${p.name}, להחלפת נציג`} style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T w="600" numberOfLines={1} style={{ color: O.ink, fontSize: 26, lineHeight: 34, flexShrink: 1 }}>{p.name}</T>
            <Icon name="down" size={20} color={O.faint} />
          </View>
          <T numberOfLines={1} style={{ color: waiting ? B.amber : O.soft, fontSize: 16, lineHeight: 22 }}>{line}</T>
        </Pressable>
        {p.status === 'demo' ? <Pill p={p} /> : !paid || expired(p) ? (
          <Pressable onPress={() => onSetup('plan')} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: O.mint, borderRadius: 20, paddingHorizontal: 20, minHeight: 40, justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
            <T w="600" style={{ color: O.mintInk, fontSize: 16, lineHeight: 22 }}>שדרג</T>
          </Pressable>
        ) : <Pill p={p} />}
      </View>
      <Pills value={tab} options={tabs.map(([k, l]) => [k, k === 'wait' && waiting ? `${l} (${waiting})` : l])} onChange={(k) => { setTab(k); setOpen(null); }} onSearch={onSearch} dot={false} />
      <Oops text={err} />

      {talk ? (
        <Talk key={talk.id} c={talk} p={p} go={go} onClose={() => setOpen(null)} />
      ) : tab === 'wait' ? (
        <View style={{ gap: 14 }}>
          <Briefing key={`${waiting}${home.week.conversations}`} lines={briefing(d)} />
          <View style={{ height: 10 }} />
          <Title size={21}>צריך אותך</Title>
          <Alerts compact who={{ slug: me.slug, key: me.key }} count={d.own.data?.devices} onChange={() => { void d.own.load(); }} />
          {waiting === 0 && (
            <Card style={{ gap: 6, minHeight: 120, justifyContent: 'center' }}>
              <H size={18}>אין כלום שמחכה לך</H>
              <Small>כשלקוח ישאל משהו שהנציג לא יודע, יבקש תור או ירצה להתקדם, זה יופיע כאן.</Small>
            </Card>
          )}
          {requests.map((o) => <Request key={`o${o.id}`} o={o} me={me} p={p} load={sells.load} from={sells.board ? sentBy(sells.board, o) : undefined} seen={o.phone ? sells.board?.seen?.[o.phone] : undefined} who={sells.board ? staffName(sells.board.shop, o.kind === 'booking' ? o.seat : 0) : null} mine={o.phone ? sells.board?.notes?.[o.phone] : undefined} />)}
          {pals.map((x) => <PartnerAsk key={`p${x.id}`} x={x} me={me} load={sells.load} />)}
          {home.questions.map((q) => <Ask key={q.id} q={q} go={go} onOpen={q.conversation_id ? () => setOpen(q.conversation_id) : undefined} />)}
          {leads.map((c) => <Lead key={c.id} c={c} p={p} go={go} onOpen={() => setOpen(c.id)} />)}
        </View>
      ) : tab === 'orders' || tab === 'items' ? (
        !sells.board ? (sells.err ? <Oops text={sells.err} /> : <Small>טוען…</Small>)
          : tab === 'orders' ? <Orders p={p} me={me} board={sells.board} load={sells.load} /> : <Catalog p={p} me={me} board={sells.board} load={sells.load} />
      ) : tab === 'people' && mode ? (
        <Customers p={p} me={me} mode={mode} items={sells.board?.items ?? []} team={sells.board?.shop.staff ?? []} />
      ) : (
        <View style={{ gap: 8 }}>
          {home.conversations.length === 0 && <Card><H size={18}>עוד לא דיברו איתו</H><Small>אפשר לפתוח את הקישור ולנסות, או לשתף אותו.</Small></Card>}
          {home.conversations.map((c) => (
            <Pressable key={c.id} onPress={() => setOpen(c.id)} accessibilityRole="button">
              <Panel style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <T w="500" style={{ color: B.ink }}>{c.customer_name ?? 'פונה ללא שם'}</T>
                  <T numberOfLines={1} style={{ color: B.soft, fontSize: 15 }}>{c.need ?? `${c.customer_messages} הודעות`}</T>
                </View>
                <T style={{ color: B.soft, fontSize: 14 }}>{ago(c.last_at)}</T>
              </Panel>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Everything set once: what it knows, where it is shared, the network, the plan. */
export function Setup({ d, start = 'know', onGone }: { d: ConsoleData; start?: SetupTab; onGone: () => void }) {
  const [tab, setTab] = useState<SetupTab>(start);
  const { me, home, go, own, pics } = d;
  if (!home) return <Small>טוען…</Small>;
  const p = home.profile;
  return (
    <View style={{ gap: 14 }}>
      <Pills value={tab} options={[['know', 'ידע'], ['share', 'שיתוף'], ['net', 'רשת'], ['plan', 'מנוי והתראות']]} onChange={setTab} />
      <Oops text={d.err} />
      {tab === 'know' ? <Know key={p.facts.length} p={p} go={go} />
        : tab === 'net' ? <NetworkTab p={p} me={me} data={own.data} err={own.err} load={own.load} />
          : tab === 'plan' ? (
            <View style={{ gap: 14 }}>
              <Plan p={p} me={me} data={own.data} load={own.load} />
              <Alerts who={{ slug: me.slug, key: me.key }} count={own.data?.devices} onChange={() => { void own.load(); }} />
            </View>
          ) : <Share p={p} me={me} go={go} pics={pics} onGone={onGone} />}
    </View>
  );
}

function Ask({ q, go, onOpen }: { q: RepQuestion; go: Go; onOpen?: () => void }) {
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const send = async (remember: boolean, text = v) => {
    setBusy(true);
    if (await go({ action: 'answer', id: q.id, text, remember })) { haptic.success(); setGone(true); }
    setBusy(false);
  };
  if (gone) return null; // the list itself refreshes a moment later
  return (
    <Panel style={{ gap: 10, borderWidth: 1, borderColor: '#EBCF8E' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T w="500" style={{ color: B.amber, fontSize: 14 }}>הנציג שואל אותך</T>
        <T style={{ color: B.soft, fontSize: 14 }}>{ago(q.created_at)}</T>
      </View>
      <H size={18}>{q.question}</H>
      <Field label="התשובה שלך" value={v} onChangeText={setV} multiline maxLength={600} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action label="לענות וללמד אותו" disabled={busy || !v.trim()} onPress={() => { void send(true); }} />
        <Action kind="side" label="לענות רק ללקוח הזה" disabled={busy || !v.trim()} onPress={() => { void send(false); }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 18 }}>
        {onOpen && <Action kind="text" label="לראות את השיחה" onPress={onOpen} />}
        <Action kind="text" label="לא רלוונטי" disabled={busy} onPress={() => { void send(false, ''); }} />
      </View>
    </Panel>
  );
}

function Lead({ c, p, go, onOpen }: { c: RepConversation; p: RepProfile; go: Go; onOpen: () => void }) {
  const hello = `היי${c.customer_name ? ` ${c.customer_name}` : ''}, כאן ${p.name}. קיבלתי את הפנייה שלך.`;
  return (
    <Panel style={{ gap: 10, borderWidth: 1, borderColor: '#B9DCCD' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T w="500" style={{ color: B.green, fontSize: 14 }}>רוצה להתקדם</T>
        <T style={{ color: B.soft, fontSize: 14 }}>{ago(c.last_at)}</T>
      </View>
      <H size={18}>{c.customer_name ?? 'פונה ללא שם'}{c.customer_phone ? `, ${prettyPhone(c.customer_phone)}` : ''}</H>
      {!!c.need && <T style={{ color: B.ink }}>{c.need}</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {c.customer_phone
          ? <Action label="לחזור בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/${c.customer_phone}?text=${encodeURIComponent(hello)}`); }} />
          : <Action label="לענות בשיחה" onPress={onOpen} />}
        <Action kind="side" label="טופל" onPress={() => { haptic.success(); void go({ action: 'mark', id: c.id, done: true }); }} />
        {!!c.customer_phone && <Action kind="text" label="לראות את השיחה" onPress={onOpen} />}
      </View>
    </Panel>
  );
}

function Talk({ c, p, go, onClose }: { c: RepConversation; p: RepProfile; go: Go; onClose: () => void }) {
  const [msgs, setMsgs] = useState<RepMessage[] | null>(null);
  const [v, setV] = useState('');
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let on = true;
    void go<{ messages: RepMessage[] }>({ action: 'thread', id: c.id }).then((r) => { if (on && r) setMsgs(r.messages); });
    return () => { on = false; };
  }, [c.id, c.last_at, go]);
  const who = { customer: c.customer_name ?? 'הפונה', rep: 'הנציג', owner: 'הבעלים' };
  return (
    <View style={{ gap: 12 }}>
      <Action kind="text" label="חזרה לרשימה" onPress={onClose} style={{ alignSelf: 'flex-start' }} />
      {!msgs && <Small>טוען…</Small>}
      {msgs?.map((m) => (
        <View key={m.id} style={{ alignSelf: m.role === 'customer' ? 'flex-start' : 'flex-end', maxWidth: '88%', backgroundColor: m.role === 'customer' ? B.paper : m.role === 'owner' ? B.amberWash : B.greenWash, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9 }}>
          <T w="500" style={{ color: B.soft, fontSize: 13, lineHeight: 18 }}>{who[m.role]}</T>
          <T style={{ color: B.ink }}>{m.body}</T>
        </View>
      ))}
      <Field label="לענות בעצמך" value={v} onChangeText={setV} multiline maxLength={1000} hint="הפונה יראה את זה בדף השיחה, בפעם הבאה שהוא פתוח אצלו." />
      <Action label="לשלוח" disabled={!v.trim()} onPress={() => {
        void go<{ messages: RepMessage[] }>({ action: 'reply', id: c.id, text: v }).then((r) => { if (r) { setMsgs(r.messages); setV(''); haptic.success(); } });
      }} />
      {sure ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Action kind="danger" label="למחוק את השיחה לצמיתות" onPress={() => { void go({ action: 'forget', id: c.id }).then((r) => { if (r) onClose(); }); }} />
          <Action kind="side" label="להשאיר" onPress={() => setSure(false)} />
        </View>
      ) : <Action kind="text" label={`למחוק את השיחה ואת פרטי הפונה מ${p.kind === 'person' ? 'כאן' : 'העסק'}`} onPress={() => setSure(true)} style={{ alignSelf: 'flex-start' }} />}
    </View>
  );
}

function Know({ p, go }: { p: RepProfile; go: Go }) {
  const [facts, setFacts] = useState(p.facts);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(facts) !== JSON.stringify(p.facts);
  return (
    <View style={{ gap: 12 }}>
      <Small>הנציג עונה רק מכאן. מספר שלא מופיע כאן לא ייאמר ללקוח.</Small>
      <Facts facts={facts} onChange={setFacts} />
      <Action label={busy ? 'שומר…' : dirty ? 'לשמור שינויים' : 'הכול שמור'} disabled={!dirty || busy}
        onPress={() => { setBusy(true); void go<{ profile: RepProfile }>({ action: 'save', patch: { facts } }).then((r) => { if (r) { setFacts(r.profile.facts); haptic.success(); } setBusy(false); }); }} />
    </View>
  );
}

/** Where customers meet the representative: on the business's own site, and on its counter. */
function Places({ p }: { p: RepProfile }) {
  const tag = `<script async src="https://app.one01.io/w.js?${p.slug}"></script>`;
  return (
    <Panel style={{ gap: 12 }}>
      <H size={17}>לשים אותו איפה שהלקוחות נמצאים</H>
      <View style={{ gap: 8 }}>
        <T w="500" style={{ color: B.ink }}>באתר שלך</T>
        <Small>שורה אחת לפני {'</body>'}, ובפינת האתר מופיעה בועה שפותחת את השיחה. מי שבונה לך את האתר יודע איפה לשים אותה.</Small>
        <CopyAction value={tag} label="להעתיק את השורה" style={{ alignSelf: 'flex-start' }} />
      </View>
      <View style={{ gap: 8 }}>
        <T w="500" style={{ color: B.ink }}>על הדלפק או על הדלת</T>
        <Small>כרטיס להדפסה עם קוד לסריקה. מי שמגיע כשסגור, או כשיש תור, מקבל תשובה.</Small>
        <Action kind="side" label="לכרטיס להדפסה" onPress={() => { void Linking.openURL(`${siteOrigin()}/card/?${p.slug}`); }} style={{ alignSelf: 'flex-start' }} />
      </View>
    </Panel>
  );
}

/** The maker of a demo passes it to the business. After it's taken, the maker's key is worth nothing. */
export function Handover({ p, go }: { p: RepProfile; go: Go }) {
  const [link, setLink] = useState<string | null>(null);
  const msg = link && `היי, הכנתי לך נציג דיגיטלי ל${p.name}, חצי מוכן: ${repLink(p.slug)}\nכאן לוקחים אותו, בודקים ומתקנים. 14 יום ללא עלות: ${link}`;
  return (
    <Panel style={{ gap: 10 }}>
      <H size={17}>להעביר לבעל העסק</H>
      {!msg ? (
        <>
          <Small>בעל העסק מקבל קישור, בודק ומתקן, והנציג עובר אליו. אחרי זה קוד הניהול שלך מפסיק לעבוד.</Small>
          <Action label="להכין קישור" onPress={() => { void go<{ code: string }>({ action: 'handover' }).then((r) => { if (r) setLink(claimLink(p.slug, r.code)); }); }} style={{ alignSelf: 'flex-start' }} />
        </>
      ) : (
        <>
          <Small color={B.ink}>{msg}</Small>
          <Small>מי שפותח את הקישור יכול לקחת את הנציג. תקף 14 יום.</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action label="לשלוח בוואטסאפ" onPress={() => { void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`); }} />
            <CopyAction value={msg} label="להעתיק הודעה" />
          </View>
        </>
      )}
    </Panel>
  );
}

function Share({ p, me, go, pics, onGone }: { p: RepProfile; me: ManagedRep; go: Go; pics: ReturnType<typeof useMedia>; onGone: () => void }) {
  const drop = useBizStore((s) => s.drop);
  const link = repLink(p.slug);
  const [phone, setPhone] = useState(prettyPhone(p.phone));
  const [ok, setOk] = useState(false);
  const [sure, setSure] = useState(false);
  return (
    <View style={{ gap: 14 }}>
      <Panel style={{ gap: 10 }}>
        <H size={17}>הקישור ללקוחות</H>
        <T w="500" selectable style={{ color: B.green, fontSize: 16 }}>{link}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action label="לפתוח" onPress={() => { void Linking.openURL(link); }} />
          <CopyAction value={link} label="להעתיק" />
          <CopyAction value={`היי, קיבלתי את ההודעה. כדי לא לחכות לי, הנציג הדיגיטלי שלנו עונה על מחירים, שעות ושאלות: ${link}`} label="להעתיק הודעה אוטומטית לוואטסאפ עסקי" />
        </View>
      </Panel>
      {p.status === 'live' && <Places p={p} />}
      <Pictures me={me} accent={p.accent} media={pics.media} load={pics.load} />
      {p.status === 'demo' && <Handover p={p} go={go} />}
      {p.status === 'demo' && (
        <Panel style={{ gap: 10 }}>
          <H size={17}>העסק שלך? להפוך לרשמי</H>
          <Small>הסימון "הדגמה" יורד, לידים נשמרים ומגיעים לוואטסאפ של העסק.</Small>
          <Field label="וואטסאפ לקבלת לידים" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="050-1234567" />
          <Tick on={ok} onChange={setOk} label="העסק שלי או שמותר לי לפעול בשמו, והפרטים נכונים." />
          <Action label="להפעיל כרשמי" disabled={!ok || !phone.trim()} onPress={() => { void go({ action: 'save', authorized: true, patch: { status: 'live', phone } }).then((r) => { if (r) haptic.success(); }); }} />
        </Panel>
      )}
      {p.status !== 'demo' && (
        <Panel style={{ gap: 10 }}>
          <Field label="וואטסאפ לקבלת לידים" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="050-1234567" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action kind="side" label="לשמור מספר" disabled={phone === prettyPhone(p.phone)} onPress={() => { void go({ action: 'save', patch: { phone: phone.trim() || null } }); }} />
            <Action kind="side" label={p.status === 'off' ? 'להפעיל שוב' : 'לכבות את הנציג'} onPress={() => { void go(p.status === 'off' ? { action: 'save', authorized: true, patch: { status: 'live' } } : { action: 'save', patch: { status: 'off' } }); }} />
          </View>
        </Panel>
      )}
      <Panel style={{ gap: 10 }}>
        <H size={17}>קוד הניהול</H>
        <Small>לפתיחת הקונסולה במכשיר נוסף. מי שמחזיק בו מנהל הכול.</Small>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <CopyAction value={`${me.slug}.${me.key}`} label="להעתיק קוד" />
          <Action kind="text" label="להסיר מהמכשיר הזה" onPress={() => { drop(me.slug); onGone(); }} />
        </View>
      </Panel>
      {sure ? (
        <Panel style={{ gap: 10 }}>
          <T style={{ color: B.ink }}>למחוק את הנציג, את כל השיחות ואת פרטי הלקוחות? אי אפשר לשחזר.</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Action kind="danger" label="למחוק הכול" onPress={() => { void go({ action: 'remove', confirm: p.slug }).then((r) => { if (r) { drop(me.slug); onGone(); } }); }} />
            <Action kind="side" label="להשאיר" onPress={() => setSure(false)} />
          </View>
        </Panel>
      ) : <Action kind="text" label="למחוק את הנציג" onPress={() => setSure(true)} style={{ alignSelf: 'flex-start' }} />}
    </View>
  );
}
