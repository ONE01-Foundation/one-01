/** WebPages — the operator's list of pages built from public sites: check, show in the network, offer to the business. */
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { CATEGORIES } from '../../services/net';
import { call, claimLink, prettyPhone, rep, repLink, siteOrigin } from '../../services/rep';
import { T } from '../now/ui';
import { Action, ago, B, CopyAction, Face, Field, H, Oops, Panel, Small } from './kit';
import { useMedia } from './Pictures';

interface WebPage {
  id: number; slug: string; name: string; area: string; phone: string | null; category: string; listed: boolean; sources: { url: string; at: string }[];
  own_site: boolean; plan_until: string; claim_until: string | null; removed_at: string | null; created_at: string; asked: string[];
  claims: { id: number; name: string; phone: string; note: string; created_at: string }[];
}
const hostOf = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

export function WebPages({ op }: { op: string }) {
  const [pages, setPages] = useState<WebPage[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setPages((await rep<{ pages: WebPage[] }>({ action: 'pages', op })).pages); setErr(null); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [op]);
  useEffect(() => { void load(); }, [load]);
  const go = useCallback(async <R,>(body: Record<string, unknown>): Promise<R | null> => {
    try { const r = await rep<R>({ ...body, op }); haptic.success(); await load(); return r; } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return null; }
  }, [op, load]);
  const asking = pages?.filter((p) => p.claims.length > 0) ?? [];
  const rest = pages?.filter((p) => p.claims.length === 0) ?? [];
  return (
    <View style={{ gap: 12 }}>
      <H size={19}>דפים שנבנו מהרשת</H>
      <Small>דף חדש פתוח רק למי שיש לו את הקישור. ברשת הוא מופיע אחרי שבדקת אותו.</Small>
      <Action kind="side" label="לבנות דף לעסק" onPress={() => { void Linking.openURL(`${siteOrigin()}/make/`); }} style={{ alignSelf: 'flex-start' }} />
      <Batch onBuilt={load} />
      <Oops text={err} />
      {pages?.length === 0 && <Small>עוד אין דפים.</Small>}
      {[...asking, ...rest].map((p) => <Page key={p.id} p={p} go={go} />)}
    </View>
  );
}

/** Several sites at once, one after the other: the morning before going out to sell. */
function Batch({ onBuilt }: { onBuilt: () => Promise<void> }) {
  const [on, setOn] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<{ site: string; note: string; bad?: boolean }[]>([]);
  if (!on) return <Action kind="side" label="להכין רשימה של עסקים" onPress={() => setOn(true)} style={{ alignSelf: 'flex-start' }} />;
  const list = [...new Set(text.split(/\s+/).map((x) => x.trim()).filter((x) => x.includes('.')))].slice(0, 20);
  const run = async () => {
    setBusy(true); setRows([]);
    for (const site of list) {
      setRows((r) => [...r, { site, note: 'בונה…' }]);
      let done: { note: string; bad?: boolean };
      try {
        const s = await rep<{ slug: string; existed: boolean; status: string }>({ action: 'seed', url: site });
        if (!s.existed) await call('media', { action: 'pull', slug: s.slug }).catch(() => undefined);
        done = { note: !s.existed ? 'מוכן, מופיע ברשימה למטה' : s.status === 'web' ? 'כבר קיים ברשימה' : 'לעסק הזה כבר יש נציג' };
      } catch (e) { done = { note: e instanceof Error ? e.message : String(e), bad: true }; }
      setRows((r) => r.map((x) => (x.site === site ? { site, ...done } : x)));
      await onBuilt();
    }
    haptic.success(); setBusy(false);
  };
  return (
    <Panel style={{ gap: 10 }}>
      <Field label="אתרים של עסקים, אחד בכל שורה" value={text} onChangeText={setText} multiline autoCapitalize="none" autoCorrect={false} placeholder={'https://\nhttps://'}
        hint="עד 20 בפעם, בערך 25 שניות לכל אחד. להשאיר את המסך פתוח. לכל עסק: לפתוח, לבדוק שזה העסק הנכון, ורק אז לשלוח לו קישור." />
      <Action label={busy ? `בונה ${rows.length} מתוך ${list.length}…` : list.length > 1 ? `לבנות ${list.length} דפים` : 'לבנות'} disabled={busy || list.length === 0} onPress={() => { void run(); }} style={{ alignSelf: 'flex-start' }} />
      {rows.map((r) => <Small key={r.site} color={r.bad ? B.red : B.soft}>{r.site.replace(/^https?:\/\/(www\.)?/, '')}: {r.note}</Small>)}
    </Panel>
  );
}

function Page({ p, go }: { p: WebPage; go: <R>(b: Record<string, unknown>) => Promise<R | null> }) {
  const [link, setLink] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const { media, load } = useMedia(p.slug);
  const [pulled, setPulled] = useState(false);
  const host = p.sources[0] ? hostOf(p.sources[0].url) : '';
  const tell = link && `שלום, כאן ONE. הכנו דף שעונה לשאלות של לקוחות על ${p.name}, לפי מה שכתוב באתר שלכם: ${repLink(p.slug)}\nהוא מסומן כלא רשמי. כאן אפשר לתקן אותו ולהפוך אותו לנציג שלכם, 14 יום ללא עלות: ${link}\nאם לא מתאים, אפשר להסיר אותו מתוך הדף. זו פנייה חד-פעמית.`;
  if (p.removed_at) {
    return (
      <Panel style={{ gap: 4 }}>
        <T w="500" style={{ color: B.ink }}>{p.name}</T>
        <Small>הוסר לבקשה {ago(p.removed_at)}. לא ייבנה שוב מ-{host}.</Small>
        <Action kind="text" label={sure ? 'לאפשר בנייה מחדש? לחיצה נוספת מאשרת' : 'לאפשר לבנות אותו שוב'} onPress={() => { if (sure) void go({ action: 'drop', slug: p.slug }); else setSure(true); }} style={{ alignSelf: 'flex-start' }} />
      </Panel>
    );
  }
  return (
    <Panel style={[{ gap: 8 }, p.claims.length > 0 && { borderWidth: 1, borderColor: '#EBCF8E' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Face color="#4A5763" size={40} src={media.avatar} logo={media.logo} />
        <T w="500" style={{ color: B.ink, fontSize: 18, flex: 1 }}>{p.name}</T>
      </View>
      <Small>{[p.area, host, CATEGORIES.find(([k]) => k === p.category)?.[1], p.listed ? 'מופיע ברשת' : 'רק בקישור', `נבנה ${ago(p.created_at)}`].filter(Boolean).join(' · ')}</Small>
      {!!p.phone && <Small>הטלפון שמפורסם באתר: {prettyPhone(p.phone)}</Small>}
      {p.claims.map((c) => (
        <View key={c.id} style={{ backgroundColor: B.amberWash, borderRadius: 12, padding: 12, gap: 2 }}>
          <T w="500" style={{ color: B.ink, fontSize: 16 }}>בקשה לקחת את הדף: {c.name}, {prettyPhone(c.phone)}</T>
          {!!c.note && <Small>{c.note}</Small>}
          <Small color={B.amber}>{p.phone === c.phone ? 'זה המספר שמפורסם באתר.' : 'זה לא המספר שמפורסם באתר. כדאי להתקשר למספר המפורסם לפני ששולחים קישור.'}</Small>
        </View>
      ))}
      {p.asked.length > 0 && <Small>שאלות בלי תשובה: {p.asked.join(' / ')}</Small>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action kind="side" label="לפתוח" onPress={() => { void Linking.openURL(repLink(p.slug)); }} />
        <Action kind="side" label={p.listed ? 'להוריד מהרשת' : 'להציג ברשת'} onPress={() => { void go({ action: 'show', slug: p.slug, on: !p.listed }); }} />
        {!link && <Action label="קישור לבעל העסק" onPress={() => { void go<{ code: string }>({ action: 'claimlink', slug: p.slug }).then((r) => { if (r) setLink(claimLink(p.slug, r.code)); }); }} />}
      </View>
      {p.own_site && !media.avatar && !media.banner && !pulled && (
        <Action kind="text" label="להביא לוגו ותמונת שיתוף מהאתר" onPress={() => { setPulled(true); void call('media', { action: 'pull', slug: p.slug }).catch(() => undefined).then(load); }} style={{ alignSelf: 'flex-start' }} />
      )}
      {!!tell && (
        <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 10 }}>
          <Small color={B.ink}>{tell}</Small>
          <Small>מי שפותח את הקישור לוקח את הדף, אז לשלוח רק למספר או למייל שהעסק מפרסם. תקף 14 יום. קישור חדש מבטל את הקודם.</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <CopyAction value={tell} label="להעתיק הודעה" />
            {p.phone?.startsWith('9725') && <Action kind="side" label="וואטסאפ למספר המפורסם" onPress={() => { void Linking.openURL(`https://wa.me/${p.phone}?text=${encodeURIComponent(tell)}`); }} />}
            {!!p.phone && <Action kind="side" label="להתקשר" onPress={() => { void Linking.openURL(`tel:+${p.phone}`); }} />}
          </View>
        </View>
      )}
      <Action kind="text" label={sure ? 'למחוק את הדף? לחיצה נוספת מוחקת' : 'למחוק'} onPress={() => { if (sure) void go({ action: 'drop', slug: p.slug }); else setSure(true); }} style={{ alignSelf: 'flex-start' }} />
    </Panel>
  );
}
