/**
 * Shell — the ONE app around a representative: home (running it with ONE), the network, and ONE itself
 * in the middle of the bar. A tap on ONE opens the conversation; holding it starts listening.
 * Sheets open over everything: switching representatives, settings, search, adding, news, a page in the network.
 */
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../../utils/haptics';
import { rep, siteOrigin, type RepHome } from '../../services/rep';
import { useBizStore, type ManagedRep } from '../../stores/bizStore';
import { isWeb, rtlProps, rtlStyle, T, useFace } from '../now/ui';
import { Console, Setup, useConsole, type SetupTab, type Tab } from './Console';
import { ago, Face, Small } from './kit';
import { Card, Count, Icon, O, Orb, Title, Verified, Big, Layer, shadow } from './look';
import { canListen, OneChat } from './OneChat';
import { catName, Drawer, NetScreen, RepFace, RepPage, useNet, WantCard, WantForm, type NetData, type NetRep } from './NetScreen';
import { useMedia } from './Pictures';
import { Connect, Update, UPDATE } from './Welcome';

type Sheet =
  | { k: 'select' } | { k: 'search' } | { k: 'add' } | { k: 'update' } | { k: 'connect' }
  | { k: 'rep'; r: NetRep } | { k: 'all'; cat: string } | { k: 'want'; text?: string; cat?: string } | { k: 'setup'; tab?: SetupTab };
type Talk = 'chat' | 'voice' | 'call';
export interface ShellActs { onCreate: () => void; onAdmin: () => void; onWelcome?: () => void; onExit?: () => void }

const BAR = 104;

/** The world of one representative (or none, for a visitor looking at the network). */
export function Shell({ me, acts, startNet }: { me: ManagedRep | null; acts: ShellActs; startNet?: boolean }) {
  return me ? <RepWorld key={me.slug} me={me} acts={acts} /> : <Chrome acts={acts} startNet={startNet} />;
}

function RepWorld({ me, acts }: { me: ManagedRep; acts: ShellActs }) {
  const d = useConsole(me);
  const [tab, setTab] = useState<Tab>('wait');
  const drop = useBizStore((s) => s.drop);
  return (
    <Chrome acts={acts} d={d} setTab={setTab}
      home={(open) => <Console d={d} tab={tab} setTab={setTab} onSwitch={() => open({ k: 'select' })} onSearch={() => open({ k: 'search' })} onSetup={(t) => open({ k: 'setup', tab: t })} />}
      setup={(t, close) => <Setup d={d} start={t} onGone={() => { close(); drop(me.slug); }} />} />
  );
}

function Chrome({ acts, d, home, setup, setTab, startNet }: {
  acts: ShellActs; d?: ReturnType<typeof useConsole>; startNet?: boolean;
  home?: (open: (s: Sheet) => void) => React.ReactNode; setup?: (t: SetupTab | undefined, close: () => void) => React.ReactNode; setTab?: (t: Tab) => void;
}) {
  const insets = useSafeAreaInsets();
  const seen = useBizStore((s) => s.seen);
  const setSeen = useBizStore((s) => s.setSeen);
  const [screen, setScreen] = useState<'home' | 'net'>(startNet || !home ? 'net' : 'home');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [talk, setTalk] = useState<Talk | null>(null);
  const [netOn, setNetOn] = useState(screen === 'net');
  const nd = useNet(netOn);
  useEffect(() => { if (screen === 'net' || sheet?.k === 'search') setNetOn(true); }, [screen, sheet]);
  // the news card, once, for someone who already has a representative
  useEffect(() => { if (d && seen !== UPDATE) { const t = setTimeout(() => setSheet((s) => s ?? { k: 'update' }), 900); return () => clearTimeout(t); } return undefined; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { if (sheet?.k === 'update') setSeen(UPDATE); setSheet(null); };

  const body = screen === 'home' && home ? home(setSheet) : (
    <NetScreen data={nd} onRep={(r) => setSheet({ k: 'rep', r })} onAll={(cat) => setSheet({ k: 'all', cat })} onAsk={() => setTalk('chat')} onSearch={() => setSheet({ k: 'search' })} onWant={() => setSheet({ k: 'want' })} />
  );

  return (
    <View {...rtlProps} style={[{ flex: 1, backgroundColor: O.ground }, isWeb ? null : { direction: 'rtl' }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 720, alignSelf: 'center', paddingTop: insets.top + 24, paddingBottom: insets.bottom + BAR + 30, paddingHorizontal: 18 }}>
          {body}
        </ScrollView>
      </KeyboardAvoidingView>

      <Bar screen={screen} hasHome={!!home} onHome={() => (home ? setScreen('home') : acts.onWelcome?.())} onNet={() => setScreen('net')}
        onOrb={() => setTalk('chat')} onHold={() => setTalk(canListen() ? 'voice' : 'chat')} />

      {sheet?.k === 'select' && <Layer title="הנציגים שלי" onClose={close} foot={<Big label="נציג חדש" icon="plus" onPress={() => { setSheet(null); acts.onCreate(); }} />}><Select onPick={() => { setSheet(null); setScreen('home'); }} onConnect={() => setSheet({ k: 'connect' })} onAdmin={acts.onAdmin} onExit={acts.onExit} /></Layer>}
      {sheet?.k === 'setup' && setup && <Layer title="הגדרות" tall onClose={close}>{setup(sheet.tab, close)}</Layer>}
      {sheet?.k === 'search' && <Layer title="חיפוש" tall onClose={close}><Search nd={nd} d={d} onRep={(r) => setSheet({ k: 'rep', r })} onTalk={(id) => { setSheet(null); setScreen('home'); setTab?.('talks'); void id; }} /></Layer>}
      {sheet?.k === 'add' && <Layer title="הוספה" onClose={close}><Add hasRep={!!d} go={(what) => {
        setSheet(null);
        if (what === 'voice') setTalk('voice');
        else if (what === 'create') acts.onCreate();
        else if (what === 'want') setSheet({ k: 'want' });
        else { setTalk(null); setScreen('home'); setTab?.(what); }
      }} /></Layer>}
      {sheet?.k === 'update' && <Layer title="מה חדש" onClose={close}><Update /></Layer>}
      {sheet?.k === 'connect' && <Layer title="התחברות" onClose={close}><Connect onOpen={() => { setSheet(null); setScreen('home'); }} onAdmin={() => { setSheet(null); acts.onAdmin(); }} /></Layer>}
      {sheet?.k === 'rep' && <Layer full onClose={close}><RepPage r={sheet.r} pics={nd.pics} /></Layer>}
      {sheet?.k === 'all' && <Layer title="נציגים" full onClose={close}><Drawer data={nd} start={sheet.cat} onRep={(r) => setSheet({ k: 'rep', r })} /></Layer>}
      {sheet?.k === 'want' && <Layer title="רצון ברשת" onClose={close}><WantForm text={sheet.text} cat={sheet.cat} onDone={() => { setSheet(null); setScreen('net'); void nd.load(); }} /></Layer>}

      {talk && <OneChat start={talk} onClose={() => setTalk(null)} onAdd={() => setSheet({ k: 'add' })} onWant={(text, cat) => { setTalk(null); setSheet({ k: 'want', text, cat }); }} />}
    </View>
  );
}

/** Home, ONE, the network. RTL: home sits on the right. */
function Bar({ screen, hasHome, onHome, onNet, onOrb, onHold }: { screen: 'home' | 'net'; hasHome: boolean; onHome: () => void; onNet: () => void; onOrb: () => void; onHold: () => void }) {
  const insets = useSafeAreaInsets();
  const side = (on: boolean) => ({ width: 64, height: 64, alignItems: 'center' as const, justifyContent: 'center' as const, opacity: on ? 1 : 0.42 });
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 10, paddingTop: 8, backgroundColor: isWeb ? 'rgba(244,243,239,0.94)' : O.ground }}>
      <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }}>
        <Pressable onPress={() => { haptic.select(); onHome(); }} accessibilityRole="tab" accessibilityState={{ selected: screen === 'home' }} accessibilityLabel={hasHome ? 'הבית' : 'פתיחה'} style={side(screen === 'home')}>
          <Icon name="home" size={30} />
        </Pressable>
        <Pressable onPress={() => { haptic.press(); onOrb(); }} onLongPress={() => { haptic.press(); onHold(); }} delayLongPress={380} accessibilityRole="button" accessibilityLabel="לדבר עם ONE" accessibilityHint="לחיצה ארוכה: להקליט"
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
          <Orb size={74} />
        </Pressable>
        <Pressable onPress={() => { haptic.select(); onNet(); }} accessibilityRole="tab" accessibilityState={{ selected: screen === 'net' }} accessibilityLabel="הרשת" style={side(screen === 'net')}>
          <Icon name="globe" size={30} />
        </Pressable>
      </View>
    </View>
  );
}

/* ───────── sheets ───────── */

function Select({ onPick, onConnect, onAdmin, onExit }: { onPick: () => void; onConnect: () => void; onAdmin: () => void; onExit?: () => void }) {
  const reps = useBizStore((s) => s.reps);
  const current = useBizStore((s) => s.current);
  const setCurrent = useBizStore((s) => s.setCurrent);
  const operator = useBizStore((s) => s.operator);
  return (
    <View style={{ gap: 4 }}>
      {reps.map((r) => <RepRow key={r.slug} r={r} on={r.slug === (current ?? reps[0]?.slug)} onPick={() => { haptic.select(); setCurrent(r.slug); onPick(); }} />)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, paddingTop: 8 }}>
        <Pressable onPress={onConnect} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><T style={{ color: O.soft, fontSize: 16, textDecorationLine: 'underline' }}>יש לי קוד ניהול</T></Pressable>
        <Pressable onPress={() => { void Linking.openURL(`${siteOrigin()}/make/`); }} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}><T style={{ color: O.soft, fontSize: 16, textDecorationLine: 'underline' }}>דף לעסק אחר מהאתר שלו</T></Pressable>
        {!!operator && <Pressable onPress={onAdmin} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><T style={{ color: O.soft, fontSize: 16, textDecorationLine: 'underline' }}>ניהול ONE</T></Pressable>}
        {!!onExit && <Pressable onPress={onExit} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><T style={{ color: O.soft, fontSize: 16, textDecorationLine: 'underline' }}>ל-ONE הקלאסי</T></Pressable>}
      </View>
    </View>
  );
}

function RepRow({ r, on, onPick }: { r: ManagedRep; on: boolean; onPick: () => void }) {
  const [h, setH] = useState<RepHome | null>(null);
  const { media } = useMedia(r.slug);
  useEffect(() => {
    let live = true;
    rep<RepHome>({ action: 'home', slug: r.slug, key: r.key }).then((x) => { if (live) setH(x); }).catch(() => undefined);
    return () => { live = false; };
  }, [r.slug, r.key]);
  const waits = h ? h.questions.length + h.conversations.filter((c) => c.status === 'lead').length : 0;
  return (
    <Pressable onPress={onPick} accessibilityRole="radio" accessibilityState={{ checked: on }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 64, height: 64 }}>
        <View style={{ borderWidth: on ? 2.5 : 0, borderColor: O.ink, borderRadius: 34, padding: on ? 2 : 0 }}><Face color={h?.profile.accent ?? '#2B2F36'} size={on ? 55 : 64} src={media.avatar} logo={media.logo} /></View>
        <View style={{ position: 'absolute', bottom: -6, left: 0, right: 0, alignItems: 'center' }}><Count n={waits} /></View>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T w="600" numberOfLines={1} style={{ color: O.ink, fontSize: 19, flexShrink: 1 }}>{h?.profile.name ?? r.name}</T>
          {!!h?.profile.verified && <Verified />}
        </View>
        <T style={{ color: O.soft, fontSize: 15 }}>{!h ? ' ' : [h.profile.kind === 'person' ? 'אישי' : 'עסקי', h.profile.status === 'demo' ? 'הדגמה' : h.profile.status === 'off' ? 'כבוי' : ''].filter(Boolean).join(' · ')}</T>
      </View>
    </Pressable>
  );
}

function Search({ nd, d, onRep, onTalk }: { nd: NetData; d?: ReturnType<typeof useConsole>; onRep: (r: NetRep) => void; onTalk: (id: number) => void }) {
  const face = useFace('400');
  const [q, setQ] = useState('');
  const s = q.trim();
  const has = (t: string | null | undefined) => !!t && t.includes(s);
  const reps = s.length < 2 ? [] : (nd.reps ?? []).filter((r) => has(r.name) || has(r.tagline) || has(r.area) || has(catName(r.category))).slice(0, 12);
  const wants = s.length < 2 ? [] : (nd.wants ?? []).filter((w) => has(w.text) || has(w.area)).slice(0, 6);
  const talks = s.length < 2 || !d?.home ? [] : d.home.conversations.filter((c) => has(c.customer_name) || has(c.need) || has(c.customer_phone)).slice(0, 8);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: O.card, borderRadius: 30, paddingHorizontal: 18, minHeight: 60, gap: 10 }}>
        <Icon name="search" size={24} color={O.faint} />
        <TextInput {...rtlProps} value={q} onChangeText={setQ} autoFocus placeholder="הכל" placeholderTextColor={O.faint} accessibilityLabel="חיפוש"
          style={[{ flex: 1, minWidth: 0, fontSize: 19, color: O.ink, minHeight: 50 }, face, rtlStyle, isWeb ? ({ outlineStyle: 'none' } as object) : null]} />
      </View>
      {s.length < 2 ? <Small>{d ? 'שיחות של הנציג שלך, נציגים ברשת, ומה אנשים רוצים.' : 'נציגים ברשת, ומה אנשים רוצים.'}</Small>
        : !nd.reps ? <Small>טוען…</Small> : !reps.length && !wants.length && !talks.length ? <Small>לא מצאתי.</Small> : null}
      {talks.length > 0 && <Title size={19}>שיחות שלך</Title>}
      {talks.map((c) => (
        <Pressable key={c.id} onPress={() => onTalk(c.id)} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 }}>
            <View style={{ flex: 1 }}>
              <T w="500" style={{ color: O.ink }}>{c.customer_name ?? 'פונה ללא שם'}</T>
              <T numberOfLines={1} style={{ color: O.soft, fontSize: 15 }}>{c.need ?? `${c.customer_messages} הודעות`}</T>
            </View>
            <T style={{ color: O.soft, fontSize: 14 }}>{ago(c.last_at)}</T>
          </Card>
        </Pressable>
      ))}
      {reps.length > 0 && <Title size={19}>נציגים</Title>}
      {reps.map((r) => (
        <Pressable key={r.slug} onPress={() => onRep(r)} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
            <RepFace r={r} pics={nd.pics} size={48} />
            <View style={{ flex: 1 }}>
              <T w="500" numberOfLines={1} style={{ color: O.ink }}>{r.name}</T>
              <T numberOfLines={1} style={{ color: O.soft, fontSize: 15 }}>{[r.tagline || catName(r.category), r.area].filter(Boolean).join(' · ')}</T>
            </View>
          </Card>
        </Pressable>
      ))}
      {wants.length > 0 && <Title size={19}>רצונות</Title>}
      {wants.map((w) => <WantCard key={w.id} w={w} />)}
    </View>
  );
}

type AddWhat = 'items' | 'people' | 'orders' | 'voice' | 'create' | 'want';
function Add({ hasRep, go }: { hasRep: boolean; go: (w: AddWhat) => void }) {
  const tiles: [AddWhat, 'scan' | 'mic' | 'doc' | 'plus' | 'globe' | 'image', string][] = [
    ...(hasRep ? [['items', 'image', 'מחירון מצילום'], ['people', 'doc', 'ייבוא לקוחות'], ['orders', 'scan', 'תור בטלפון']] as [AddWhat, 'image' | 'doc' | 'scan', string][] : []),
    ['voice', 'mic', 'הקלטה'], ['want', 'globe', 'רצון ברשת'], ['create', 'plus', 'נציג חדש'],
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 6, paddingHorizontal: 2 }}>
      {tiles.map(([k, icon, label]) => (
        <Pressable key={k} onPress={() => { haptic.select(); go(k); }} accessibilityRole="button" style={({ pressed }) => ({ width: 118, height: 112, borderRadius: 24, backgroundColor: O.card, alignItems: 'center', justifyContent: 'center', gap: 10, opacity: pressed ? 0.75 : 1, ...shadow })}>
          <Icon name={icon} size={26} />
          <T w="600" style={{ color: O.ink, fontSize: 16, textAlign: 'center' }}>{label}</T>
        </Pressable>
      ))}
    </ScrollView>
  );
}
