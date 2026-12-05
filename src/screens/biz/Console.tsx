/** Console — one representative: what waits for the owner, conversations, knowledge, sharing. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { claimLink, rep, repLink, siteOrigin, prettyPhone, RepError, type RepConversation, type RepHome, type RepMessage, type RepProfile, type RepQuestion } from '../../services/rep';
import { useBizStore, type ManagedRep } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Catalog } from './Catalog';
import { Customers } from './Customers';
import { Orders, PartnerAsk, partnerAsks, Request, sentBy, useShop, waiting as asked } from './Orders';
import { staffName } from '../../services/shop';
import { Pictures, useMedia } from './Pictures';
import { Alerts, NetworkTab, Plan, useOwnerNet } from './Network';
import { Action, ago, B, CopyAction, Face, Facts, Field, H, Oops, Panel, Small, Tick } from './kit';

type Tab = 'wait' | 'orders' | 'people' | 'items' | 'talks' | 'know' | 'net' | 'share';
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

export function Console({ me, onBack }: { me: ManagedRep; onBack: () => void }) {
  const [home, setHome] = useState<RepHome | null>(null);
  const [tab, setTab] = useState<Tab>('wait');
  const [open, setOpen] = useState<number | null>(null);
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

  if (!home) {
    return (
      <View style={{ gap: 14 }}>
        <H size={24}>{me.name}</H>
        {err ? <Oops text={err} /> : <Small>טוען…</Small>}
        <Action kind="text" label="לכל הנציגים" onPress={onBack} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  const p = home.profile;
  const leads = home.conversations.filter((c) => c.status === 'lead');
  const requests = asked(sells.board);
  const pals = partnerAsks(sells.board);
  const waiting = leads.length + home.questions.length + requests.length + pals.length;
  const mode = sells.board?.mode ?? null;
  const talk = home.conversations.find((c) => c.id === open);
  const tabs: [Tab, string][] = [['wait', waiting ? `מחכה לי (${waiting})` : 'מחכה לי'], ...(mode ? [['orders', mode === 'service' ? 'יומן' : 'הזמנות'] as [Tab, string], ['people', 'לקוחות'] as [Tab, string]] : []), ['items', mode === 'service' ? 'שירותים' : mode === 'shop' ? 'פריטים' : 'מכירה'], ['talks', 'שיחות'], ['know', 'ידע'], ['net', 'רשת'], ['share', 'שיתוף']];

  return (
    <View style={{ gap: 16 }}>
      <Action kind="text" label="לכל הנציגים" onPress={onBack} style={{ alignSelf: 'flex-start' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Face color={p.accent} src={pics.media.avatar} logo={pics.media.logo} />
        <View style={{ flex: 1 }}>
          <H size={22}>{p.name}</H>
          <Small>השבוע: {home.week.conversations === 1 ? 'שיחה אחת' : `${home.week.conversations} שיחות`}{home.week.leads ? `, ${home.week.leads === 1 ? 'ליד אחד' : `${home.week.leads} לידים`}` : ''}</Small>
        </View>
        <Pill p={p} />
      </View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', borderBottomWidth: 1, borderBottomColor: B.line }}>
        {tabs.map(([k, label]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => { haptic.select(); setTab(k); setOpen(null); }}
            style={{ paddingHorizontal: 9, minHeight: 46, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: tab === k ? B.green : 'transparent' }}>
            <T w={tab === k ? '500' : '400'} style={{ color: tab === k ? B.green : B.soft, fontSize: 16 }}>{label}</T>
          </Pressable>
        ))}
      </View>
      <Oops text={err} />

      {talk ? (
        <Talk key={talk.id} c={talk} p={p} go={go} onClose={() => setOpen(null)} />
      ) : tab === 'wait' ? (
        <View style={{ gap: 12 }}>
          <Alerts compact who={{ slug: me.slug, key: me.key }} count={own.data?.devices} onChange={() => { void own.load(); }} />
          {waiting === 0 && <Panel><H size={18}>אין כלום שמחכה לך</H><Small>כשלקוח ישאל משהו שהנציג לא יודע, או ירצה להתקדם, זה יופיע כאן.</Small></Panel>}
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
      ) : tab === 'talks' ? (
        <View style={{ gap: 8 }}>
          {home.conversations.length === 0 && <Panel><H size={18}>עוד לא דיברו איתו</H><Small>אפשר לפתוח את הקישור ולנסות, או לשתף אותו.</Small></Panel>}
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
      ) : tab === 'know' ? (
        <Know key={p.facts.length} p={p} go={go} />
      ) : tab === 'net' ? (
        <NetworkTab p={p} me={me} data={own.data} err={own.err} load={own.load} />
      ) : (
        <Share p={p} me={me} go={go} own={own} pics={pics} onGone={onBack} />
      )}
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

function Share({ p, me, go, own, pics, onGone }: { p: RepProfile; me: ManagedRep; go: Go; own: ReturnType<typeof useOwnerNet>; pics: ReturnType<typeof useMedia>; onGone: () => void }) {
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
      <Plan p={p} me={me} data={own.data} load={own.load} />
      <Alerts who={{ slug: me.slug, key: me.key }} count={own.data?.devices} onChange={() => { void own.load(); }} />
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
