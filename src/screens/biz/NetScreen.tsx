/**
 * NetScreen — the network: representatives that chose to be listed, and what people want.
 * Everything here comes from the `net` function; a page read from a business's site says so.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image, Linking, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { haptic } from '../../utils/haptics';
import { call, repLink } from '../../services/rep';
import { CATEGORIES, net, type NetWant } from '../../services/net';
import { money, type ShopItem, type ShopMode } from '../../services/shop';
import { isWeb, T } from '../now/ui';
import { Action, ago, Choice, Face, Field, Oops, Small } from './kit';
import type { RepMedia } from './Pictures';
import { Big, Card, Icon, O, Orb, Pills, Title, Verified, wide } from './look';

export interface NetRep { slug: string; name: string; tagline: string; category: string; area: string; accent: string; verified?: string | null; web: boolean; host: string | null }
export interface NetWantFull extends NetWant { offers: { body: string; slug: string; name: string; accent: string }[] }
export const catName = (c: string) => CATEGORIES.find(([k]) => k === c)?.[1] ?? 'אחר';
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* the same keys the /net page keeps, so a want posted there shows here too */
export function local<V>(k: string, d: V): V {
  if (!isWeb) return d;
  try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as V) ?? d; } catch { return d; }
}
export function keep(k: string, v: unknown) { if (isWeb) try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
export function device(): string {
  let id = local('one_net_device', '');
  if (!id && isWeb) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
    keep('one_net_device', id);
  }
  return id;
}

/** The listed representatives, with their pictures, and the open wants. Loaded once per visit. */
export function useNet(enabled = true) {
  const [reps, setReps] = useState<NetRep[] | null>(null);
  const [pics, setPics] = useState<Record<string, RepMedia>>({});
  const [wants, setWants] = useState<NetWantFull[] | null>(null);
  const [mine, setMine] = useState<NetWantFull[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [l, w] = await Promise.all([net<{ reps: NetRep[] }>({ action: 'list' }), net<{ wants: NetWantFull[] }>({ action: 'wants' })]);
      setReps(l.reps); setWants(w.wants); setErr(null);
      const slugs = l.reps.map((r) => r.slug).slice(0, 60);
      if (slugs.length) call<{ media: Record<string, RepMedia> }>('media', { action: 'info', slugs }).then((m) => setPics(m.media)).catch(() => undefined);
      const tokens = local<string[]>('one_net_mine', []);
      if (tokens.length) net<{ wants: NetWantFull[] }>({ action: 'mine', tokens }).then((m) => setMine(m.wants)).catch(() => undefined);
    } catch (e) { setErr(said(e)); }
  }, []);
  useEffect(() => { if (enabled) void load(); }, [load, enabled]);
  return { reps, pics, wants, mine, err, load };
}
export type NetData = ReturnType<typeof useNet>;

export function RepFace({ r, pics, size = 84 }: { r: Pick<NetRep, 'slug' | 'accent' | 'verified'>; pics: Record<string, RepMedia>; size?: number }) {
  const m = pics[r.slug];
  return (
    <View style={{ width: size, height: size }}>
      <Face color={r.accent} size={size} src={m?.avatar} logo={m?.logo} />
      {!!r.verified && <View style={{ position: 'absolute', bottom: 0, left: 2 }}><Verified size={Math.max(18, size * 0.22)} /></View>}
    </View>
  );
}

export function RepCard({ r, pics, onOpen, width }: { r: NetRep; pics: Record<string, RepMedia>; onOpen: () => void; width?: number }) {
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={r.name} style={({ pressed }) => ({ width, flexGrow: width ? 0 : 1, flexBasis: width ? undefined : 150, opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ alignItems: 'center', gap: 6, paddingTop: 22, paddingBottom: 20, minHeight: 236 }}>
        {r.web && <View style={{ position: 'absolute', top: 12, right: 12, backgroundColor: '#E3EEFB', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 }}><T w="500" style={{ color: '#1F4E8C', fontSize: 13, lineHeight: 19 }}>לא רשמי</T></View>}
        <RepFace r={r} pics={pics} />
        <T w="600" numberOfLines={1} style={{ color: O.ink, fontSize: 18, lineHeight: 25, textAlign: 'center', marginTop: 6 }}>{r.name}</T>
        <T numberOfLines={2} style={{ color: O.soft, fontSize: 15, lineHeight: 20, textAlign: 'center' }}>{[r.tagline || catName(r.category), r.area].filter(Boolean).join(' · ')}</T>
      </Card>
    </Pressable>
  );
}

const Section = ({ title, onMore }: { title: string; onMore?: () => void }) => (onMore ? (
  <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={`${title}, לכולם`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 12 }}>
    <T w="600" style={{ color: O.ink, fontSize: 24, lineHeight: 31 }}>{title}</T>
    <Icon name="chev" size={22} color={O.faint} />
  </Pressable>
) : <View style={{ paddingTop: 12 }}><Title size={24}>{title}</Title></View>);

/** The first card: big, with a picture when there is one. ONE's own card comes first. */
function Hero({ reps, pics, onRep, onAsk }: { reps: NetRep[]; pics: Record<string, RepMedia>; onRep: (r: NetRep) => void; onAsk: () => void }) {
  const { width } = useWindowDimensions();
  const w = Math.min(width, 760) - 36;
  const shown = reps.filter((r) => pics[r.slug]?.banner || pics[r.slug]?.avatar).slice(0, 4);
  const n = shown.length + 1;
  const [i, setI] = useState(0);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (n < 2) return;
    const t = setInterval(() => setI((x) => { const nx = (x + 1) % n; ref.current?.scrollTo({ x: nx * w, animated: true }); return nx; }), 6000);
    return () => clearInterval(t);
  }, [n, w]);
  return (
    <View style={{ gap: 10 }}>
      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width: w, borderRadius: 34 }}
        onMomentumScrollEnd={(e) => setI(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / w))}>
        <Pressable onPress={onAsk} accessibilityRole="button" style={{ width: w, height: 240, backgroundColor: O.ink, borderRadius: 34, padding: 24, justifyContent: 'space-between' }}>
          <Orb size={58} />
          <View style={{ gap: 4 }}>
            <T w="600" style={{ color: '#fff', fontSize: 26, lineHeight: 34 }}>שאלה אחת, וכל העסקים בתחום עונים</T>
            <T style={{ color: 'rgba(255,255,255,0.75)', fontSize: 16, lineHeight: 23 }}>מחיר, זמן פנוי, מה כלול. כל אחד רק ממה שאישר.</T>
          </View>
        </Pressable>
        {shown.map((r) => {
          const m = pics[r.slug] ?? {};
          return (
            <Pressable key={r.slug} onPress={() => onRep(r)} accessibilityRole="button" accessibilityLabel={r.name} style={{ width: w, height: 240, borderRadius: 34, overflow: 'hidden', backgroundColor: r.accent }}>
              {!!(m.banner ?? m.avatar) && <Image source={{ uri: m.banner ?? m.avatar }} resizeMode={m.logo && !m.banner ? 'contain' : 'cover'} style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: m.logo && !m.banner ? '#fff' : undefined }} />}
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 22, paddingTop: 50, backgroundColor: 'rgba(0,0,0,0.38)' }}>
                <T w="600" numberOfLines={1} style={{ color: '#fff', fontSize: 25, lineHeight: 32 }}>{r.name}</T>
                {!!r.tagline && <T numberOfLines={1} style={{ color: 'rgba(255,255,255,0.88)', fontSize: 16, lineHeight: 22 }}>{r.tagline}</T>}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {n > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          {Array.from({ length: n }, (_, k) => <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? O.ink : O.faint }} />)}
        </View>
      )}
    </View>
  );
}

export function WantCard({ w, mine, onRep }: { w: NetWantFull; mine?: boolean; onRep?: (slug: string) => void }) {
  const [voices, setVoices] = useState(w.voices);
  const [me, setMe] = useState(() => local<number[]>('one_net_voiced', []).includes(w.id));
  const [show, setShow] = useState(!!mine);
  return (
    <Card style={{ gap: 10 }}>
      <T w="500" style={{ color: O.ink, fontSize: 19, lineHeight: 27 }}>{w.text}</T>
      <Small>{[voices === 1 ? 'אחד רוצה את זה' : `${voices} רוצים את זה`, w.area, catName(w.category), ago(w.created_at)].filter(Boolean).join(' · ')}</Small>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {!mine && <Action kind={me ? 'side' : 'main'} label={me ? 'גם אני רוצה ✓' : 'גם אני רוצה'} disabled={me} onPress={() => {
          setMe(true);
          net<{ voices: number }>({ action: 'voice', id: w.id, device: device() }).then((d) => { setVoices(d.voices); keep('one_net_voiced', [...local<number[]>('one_net_voiced', []), w.id].slice(-500)); haptic.success(); }).catch(() => setMe(false));
        }} />}
        {w.offers.length > 0 && <Action kind="text" label={show ? 'להסתיר הצעות' : w.offers.length === 1 ? 'הצעה אחת מעסק' : `${w.offers.length} הצעות מעסקים`} onPress={() => setShow(!show)} />}
      </View>
      {show && w.offers.map((o) => (
        <Pressable key={o.slug} onPress={() => onRep?.(o.slug)} accessibilityRole="button" style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderTopWidth: 1, borderTopColor: O.line, paddingTop: 10 }}>
          <Face color={o.accent} size={34} />
          <View style={{ flex: 1 }}>
            <T w="500" style={{ color: O.ink, fontSize: 16 }}>{o.name}</T>
            <T style={{ color: O.soft, fontSize: 15, lineHeight: 21 }}>{o.body}</T>
          </View>
        </Pressable>
      ))}
    </Card>
  );
}

export function NetScreen({ data, onRep, onAll, onAsk, onSearch, onWant }: { data: NetData; onRep: (r: NetRep) => void; onAll: (cat: string) => void; onAsk: () => void; onSearch: () => void; onWant: () => void }) {
  const { width } = useWindowDimensions();
  const [cat, setCat] = useState('all');
  const { reps, pics, wants, mine, err } = data;
  const cats = useMemo(() => [['all', 'הכל'] as [string, string], ...CATEGORIES.filter(([k]) => reps?.some((r) => r.category === k) || wants?.some((w) => w.category === k)).map(([k, l]) => [k, l] as [string, string])], [reps, wants]);
  const theRep = (slug: string) => reps?.find((r) => r.slug === slug);
  const inCat = (reps ?? []).filter((r) => cat === 'all' || r.category === cat);
  const wantsIn = (wants ?? []).filter((w) => cat === 'all' || w.category === cat);
  const answered = mine.filter((w) => w.offers.length > 0);
  return (
    <View style={{ gap: 18 }}>
      {reps ? <Hero reps={reps} pics={pics} onRep={onRep} onAsk={onAsk} /> : <View style={{ height: 240, borderRadius: 34, backgroundColor: O.card }} />}
      <Pills value={cat} options={cats} onChange={setCat} onSearch={onSearch} />
      <Oops text={err} />
      {answered.length > 0 && (
        <>
          <Section title="בשבילך" />
          <Small>הרצונות שפרסמת, ומה עסקים הציעו.</Small>
          {answered.map((w) => <WantCard key={w.id} w={w} mine onRep={(s) => { const r = theRep(s); if (r) onRep(r); }} />)}
        </>
      )}
      <Section title="נציגים" onMore={inCat.length > 2 ? () => onAll(cat) : undefined} />
      {!reps ? <Small>טוען…</Small> : inCat.length === 0 ? (
        <Card><Small>עוד אין כאן נציגים בתחום הזה. אפשר לפרסם רצון, והעסקים הראשונים שיצטרפו יראו אותו.</Small></Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 2 }}>
          {inCat.slice(0, 12).map((r) => <RepCard key={r.slug} r={r} pics={pics} width={wide(width) ? 220 : 190} onOpen={() => onRep(r)} />)}
        </ScrollView>
      )}
      <Section title="הזדמנויות" />
      <Small>מה אנשים רוצים עכשיו. בלי שמות ובלי טלפונים.</Small>
      {wantsIn.slice(0, 8).map((w) => <WantCard key={w.id} w={w} onRep={(s) => { const r = theRep(s); if (r) onRep(r); }} />)}
      {wants && wantsIn.length === 0 && <Card><Small>אין כרגע רצונות פתוחים כאן.</Small></Card>}
      <Big label="לפרסם רצון" icon="plus" light onPress={onWant} />
    </View>
  );
}

/** All the representatives, two in a row. */
export function Drawer({ data, start, onRep }: { data: NetData; start: string; onRep: (r: NetRep) => void }) {
  const [cat, setCat] = useState(start);
  const cats: [string, string][] = [['all', 'הכל'], ...CATEGORIES.filter(([k]) => data.reps?.some((r) => r.category === k)).map(([k, l]) => [k, l] as [string, string])];
  const list = (data.reps ?? []).filter((r) => cat === 'all' || r.category === cat);
  return (
    <>
      <Pills value={cat} options={cats} onChange={setCat} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {list.map((r) => <RepCard key={r.slug} r={r} pics={data.pics} onOpen={() => onRep(r)} />)}
        {list.length % 2 === 1 && <View style={{ flexGrow: 1, flexBasis: 150 }} />}
      </View>
    </>
  );
}

interface Catalog { mode: ShopMode | null; demo?: boolean; open?: boolean; items: ShopItem[] }

/** One representative: who, what it sells, and the way to talk to it. */
export function RepPage({ r, pics }: { r: NetRep; pics: Record<string, RepMedia> }) {
  const [cat, setCat] = useState<Catalog | null>(null);
  const [sec, setSec] = useState('all');
  useEffect(() => {
    let on = true;
    call<Catalog>('shop', { action: 'catalog', slug: r.slug }).then((c) => { if (on) setCat(c); }).catch(() => { if (on) setCat({ mode: null, items: [] }); });
    return () => { on = false; };
  }, [r.slug]);
  const sections = [...new Set((cat?.items ?? []).map((i) => i.section).filter(Boolean))];
  const items = (cat?.items ?? []).filter((i) => sec === 'all' || i.section === sec);
  const link = repLink(r.slug);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 6, paddingTop: 6 }}>
        <View style={{ borderWidth: 4, borderColor: '#fff', borderRadius: 70 }}><RepFace r={r} pics={pics} size={120} /></View>
        <Title size={24}>{r.name}</Title>
        <T style={{ color: O.soft, fontSize: 16, textAlign: 'center' }}>{[r.tagline || catName(r.category), r.area].filter(Boolean).join(' · ')}</T>
        {r.web && <Small>לא רשמי: נבנה מהאתר {r.host}. העסק עוד לא לקח אותו.</Small>}
        {cat?.open === false && <Small>סגור עכשיו. הנציג עונה גם כשסגור.</Small>}
      </View>
      <View style={{ gap: 10 }}>
        <Big label="לדבר עם הנציג" onPress={() => { void Linking.openURL(link); }} />
        {cat?.mode && <Big light label={cat.mode === 'service' ? 'לקבוע תור' : 'להזמין'} onPress={() => { void Linking.openURL(`${link}&cat`); }} />}
      </View>
      {items.length > 0 && (
        <>
          {sections.length > 1 && <Pills value={sec} options={[['all', 'הכל'], ...sections.map((s) => [s, s] as [string, string])]} onChange={setSec} />}
          <Card style={{ gap: 0, paddingVertical: 6 }}>
            {items.slice(0, 40).map((i, n) => (
              <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: n ? 1 : 0, borderTopColor: O.line }}>
                <View style={{ flex: 1 }}>
                  <T w="500" style={{ color: O.ink, fontSize: 17 }}>{i.name}</T>
                  {!!i.minutes && cat?.mode === 'service' && <Small>{i.minutes} דק׳</Small>}
                </View>
                <T w="500" style={{ color: O.ink, fontSize: 17 }}>{i.price === null ? 'בתיאום' : money(i.price)}</T>
              </View>
            ))}
          </Card>
        </>
      )}
    </View>
  );
}

/** A want, posted without a name or a phone. The token that closes it stays on this device. */
export function WantForm({ onDone, text: first = '', cat = 'other' }: { onDone: () => void; text?: string; cat?: string }) {
  const [text, setText] = useState(first);
  const [area, setArea] = useState('');
  const [category, setCategory] = useState(cat);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const post = async () => {
    setBusy(true); setErr(null);
    try {
      const d = await net<{ token: string; want: NetWantFull }>({ action: 'post', text, area, category });
      keep('one_net_mine', [d.token, ...local<string[]>('one_net_mine', [])].slice(0, 20));
      keep('one_net_voiced', [...local<number[]>('one_net_voiced', []), d.want.id].slice(-500));
      haptic.success(); onDone();
    } catch (e) { setErr(said(e)); }
    setBusy(false);
  };
  return (
    <View style={{ gap: 12 }}>
      <Small>מה צריך, במשפט. בלי שם ובלי טלפון: עסקים מהתחום מציעים כאן, ואת התשובות רואים בדף הרשת, במכשיר הזה.</Small>
      <Field label="מה צריך" value={text} onChangeText={setText} multiline maxLength={280} placeholder="לדוגמה: מורה לנהיגה שמלמד גם בערב" />
      <Field label="אזור (לא חובה)" value={area} onChangeText={setArea} maxLength={40} placeholder="חיפה והקריות" />
      <Choice value={category} onChange={setCategory} options={CATEGORIES.map(([v, label]) => ({ v: v as string, label }))} />
      <Oops text={err} />
      <Big label={busy ? 'מפרסם…' : 'לפרסם'} disabled={busy || text.trim().length < 8} onPress={() => { void post(); }} />
    </View>
  );
}
