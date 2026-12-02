/**
 * BizScreen — ONE לעסקים. A digital representative for a business or a person:
 * paste what it should know, get a link, and customers talk to it. It answers
 * only what was approved, asks the owner about the rest, and hands ready
 * customers to the owner's WhatsApp.
 *
 * Reached from Settings (homeMode 'biz') and, on the web, directly at /biz.
 * Customers never see this screen; theirs is public/r/index.html.
 */
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { haptic } from '../../utils/haptics';
import { applyWebHead } from '../../utils/webHead';
import { net } from '../../services/net';
import { rep, repLink, siteOrigin, type RepHome } from '../../services/rep';
import { useBizStore, type ManagedRep } from '../../stores/bizStore';
import { useMvpStore } from '../../stores/mvpStore';
import { FontGate } from '../now/fonts';
import { isWeb, rtlProps, T } from '../now/ui';
import { Admin } from './Admin';
import { Build } from './Build';
import { Claim, claimInUrl, dropClaimFromUrl } from './Claim';
import { Minute } from './Minute';
import { Console, Pill } from './Console';
import { useMedia } from './Pictures';
import { Action, B, Face, Field, H, Oops, Panel, Small } from './kit';

const netLink = () => `${siteOrigin()}/net/`;
/** /biz?new=demo opens the builder for someone else's business. */
const newDemo = () => isWeb && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('new') === 'demo';
/** Made-up businesses, so anyone can feel it before building their own. */
const EXAMPLES = [['barber-example', 'מספרה לדוגמה: לקבוע תור'], ['pizza-example', 'פיצרייה לדוגמה: להזמין'], ['studio-example', 'סטודיו לדוגמה: לשאול']] as const;

/** True when the browser is at /biz — the address a business owner is sent to. */
export const atBizUrl = () => isWeb && typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/biz';

export function BizScreen() {
  const hydrated = useBizStore((s) => s.hydrated);
  return <FontGate ground={B.ground} ready={hydrated}><Body /></FontGate>;
}

function Body() {
  const insets = useSafeAreaInsets();
  const reps = useBizStore((s) => s.reps);
  const [building, setBuilding] = useState(newDemo);
  const [minute, setMinute] = useState(false);
  const [claim, setClaim] = useState(claimInUrl);
  const [slug, setSlug] = useState<string | null>(null);
  const operator = useBizStore((s) => s.operator);
  const [admin, setAdmin] = useState(false);
  const me = reps.find((r) => r.slug === slug);
  useEffect(() => {
    applyWebHead(B.ground);
    if (!isWeb || document.querySelector('link[rel=manifest]')) return;
    // iPhone allows alerts only for a site installed from a page with a manifest
    const l = document.createElement('link');
    l.rel = 'manifest'; l.href = '/biz.webmanifest';
    document.head.appendChild(l);
  }, []);

  return (
    <View {...rtlProps} style={[{ flex: 1, backgroundColor: B.ground }, isWeb ? null : { direction: 'rtl' }]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView key={claim ? 'claim' : admin ? 'admin' : me?.slug ?? (minute ? 'minute' : String(building))} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: insets.top + 20, paddingBottom: insets.bottom + 48, paddingHorizontal: 18 }}>
          {claim ? <Claim link={claim} onBack={() => { dropClaimFromUrl(); setClaim(null); }} onDone={(s) => { dropClaimFromUrl(); setClaim(null); setSlug(s); }} />
            : admin && operator ? <Admin op={operator} onBack={() => setAdmin(false)} /> : me ? <Console me={me} onBack={() => setSlug(null)} />
            : minute ? <Minute demo={!!operator} onDone={() => setMinute(false)} onOpen={(s) => { setMinute(false); setSlug(s); }} />
            : building ? <Build demo={newDemo()} onDone={() => setBuilding(false)} onOpen={(s) => { setBuilding(false); setSlug(s); }} />
              : <Start reps={reps} onMinute={() => { haptic.press(); setMinute(true); }} onBuild={() => { haptic.press(); setBuilding(true); }} onOpen={setSlug} onAdmin={() => setAdmin(true)} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Start({ reps, onMinute, onBuild, onOpen, onAdmin }: { reps: ManagedRep[]; onMinute: () => void; onBuild: () => void; onOpen: (slug: string) => void; onAdmin: () => void }) {
  const operator = useBizStore((s) => s.operator);
  const direct = atBizUrl();
  return (
    <View style={{ gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Face color={B.green} size={36} />
        <T w="600" style={{ color: B.ink, fontSize: 18 }}>ONE לעסקים</T>
      </View>
      {reps.length === 0 ? (
        <View style={{ gap: 14, paddingTop: 14 }}>
          <H size={34}>נציג שעונה ללקוחות שלך, רק במה שאישרת</H>
          <T style={{ color: B.soft, fontSize: 18, lineHeight: 28 }}>
            מדביקים את מה שצריך לדעת, ומקבלים קישור. הנציג עונה מיד. כשהוא לא יודע, הוא שואל אותך ולא ממציא. לקוח שרוצה להתקדם שולח לך סיכום בוואטסאפ.
          </T>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <H size={26}>הנציגים שלי</H>
          {reps.map((r) => <RepRow key={r.slug} r={r} onOpen={() => onOpen(r.slug)} />)}
        </View>
      )}
      <View style={{ gap: 8 }}>
        <Action label="עסק עם מחירון: נציג בדקה" onPress={onMinute} />
        <Small>כמה פרטים, צילום של המחירון, ויש קטלוג, תורים או הזמנות. 14 יום ללא עלות.</Small>
        <Action kind="side" label="לבנות מטקסט או מאתר" onPress={onBuild} />
      </View>
      <View style={{ gap: 8 }}>
        {reps.length > 0 && <H size={18}>להראות למישהו</H>}
        {EXAMPLES.map(([s, label]) => <Action key={s} kind="side" label={label} onPress={() => { void Linking.openURL(repLink(s)); }} />)}
      </View>
      <Action kind="side" label="לרשת: לשאול את כולם, ורצונות של אנשים" onPress={() => { void Linking.openURL(netLink()); }} />
      <Action kind="side" label="לבנות דף לעסק אחר מהאתר שלו" onPress={() => { void Linking.openURL(`${siteOrigin()}/make/`); }} />
      {!!operator && <Action kind="side" label="ניהול ONE" onPress={onAdmin} />}
      <Connect onOpen={onOpen} onAdmin={onAdmin} />
      {!direct && (
        <View style={{ flexDirection: 'row', gap: 20, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 8 }}>
          <Action kind="text" label="ל-ONE01 Platform" onPress={() => useMvpStore.getState().setHomeMode('platform')} />
          <Action kind="text" label="ל-ONE הקלאסי" onPress={() => useMvpStore.getState().setHomeMode('classic')} />
        </View>
      )}
    </View>
  );
}

function RepRow({ r, onOpen }: { r: ManagedRep; onOpen: () => void }) {
  const [h, setH] = useState<RepHome | null>(null);
  const { media } = useMedia(r.slug);
  useEffect(() => {
    let on = true;
    rep<RepHome>({ action: 'home', slug: r.slug, key: r.key }).then((x) => { if (on) setH(x); }).catch(() => undefined);
    return () => { on = false; };
  }, [r.slug, r.key]);
  const waits = h ? h.questions.length + h.conversations.filter((c) => c.status === 'lead').length : 0;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button">
      <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Face color={h?.profile.accent ?? B.green} size={42} src={media.avatar} logo={media.logo} />
        <View style={{ flex: 1 }}>
          <T w="500" style={{ color: B.ink }}>{h?.profile.name ?? r.name}</T>
          <T style={{ color: waits ? B.amber : B.soft, fontSize: 15 }}>{!h ? ' ' : waits === 1 ? 'דבר אחד מחכה לך' : waits ? `${waits} דברים מחכים לך` : h.week.conversations === 1 ? 'שיחה אחת השבוע' : `${h.week.conversations} שיחות השבוע`}</T>
        </View>
        {h && <Pill p={h.profile} />}
      </Panel>
    </Pressable>
  );
}

function Connect({ onOpen, onAdmin }: { onOpen: (slug: string) => void; onAdmin: () => void }) {
  const add = useBizStore((s) => s.add);
  const setOperator = useBizStore((s) => s.setOperator);
  const [on, setOn] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!on) return <Action kind="text" label="יש לי קוד ניהול" onPress={() => setOn(true)} style={{ alignSelf: 'flex-start' }} />;
  const connect = async () => {
    const [slug, key] = code.trim().split('.');
    setErr(null);
    try {
      if (slug === 'admin') {
        await net({ action: 'admin', op: key ?? '' });
        setOperator(key ?? null);
        onAdmin();
        return;
      }
      const h = await rep<RepHome>({ action: 'home', slug: slug ?? '', key: key ?? '' });
      add({ slug, key, name: h.profile.name });
      onOpen(slug);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Panel style={{ gap: 10 }}>
      <Field label="קוד ניהול" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      <Oops text={err} />
      <Action label="להתחבר" disabled={!code.includes('.')} onPress={() => { void connect(); }} />
      <Small>הקוד ניתן כשהנציג נוצר, ונמצא גם בטאב "שיתוף".</Small>
    </Panel>
  );
}
