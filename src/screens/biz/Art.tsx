/** Art — the operator's picture library. Grids are made in ChatGPT with a ready prompt, uploaded here, cut and handed out. */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { pickSheet } from '../../utils/pickShot';
import { PACKS } from '../../services/art';
import { call } from '../../services/rep';
import { T } from '../now/ui';
import { Action, B, CopyAction, Field, H, Oops, Panel, Small } from './kit';

interface Sheet { wide: boolean; concepts: string[]; prompt: string }
interface Queue { sheets: Sheet[]; per_day: number; have: { concept: string; url: string }[] }
const nice = (c: string) => c.replace(/-/g, ' ');

export function Art({ op }: { op: string }) {
  const [on, setOn] = useState(false);
  const [q, setQ] = useState<Queue | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [perDay, setPerDay] = useState('');
  const [bad, setBad] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await call<Queue>('studio', { action: 'queue', op });
    setQ(r); setPerDay(String(r.per_day));
  }, [op]);
  useEffect(() => { if (on) load().catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e))); }, [on, load]);
  const run = async (what: string, job: () => Promise<unknown>) => {
    setBusy(what); setErr(null);
    try { await job(); haptic.success(); await load(); } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy('');
  };
  if (!on) {
    return (
      <View style={{ gap: 8 }}>
        <H size={19}>ספריית התמונות</H>
        <Small>תמונות להמחשה שכל העסקים מקבלים ממנה. אפשר להכין אותן ב-ChatGPT, בלי לשלם על API.</Small>
        <Action kind="side" label="לפתוח את הספרייה" onPress={() => setOn(true)} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  const known = new Set([...(q?.have.map((x) => x.concept) ?? []), ...(q?.sheets.flatMap((s) => s.concepts) ?? [])]);
  const packs = PACKS.filter((p) => p.items.some(([c]) => !known.has(c)));
  const upload = (s: Sheet) => run(s.concepts[0], async () => {
    const image = await pickSheet();
    if (!image) return;
    const r = await call<{ saved: string[]; missed: string[]; given: number }>('studio', { action: 'sheet', op, image, concepts: s.concepts, wide: s.wide });
    setSaid(`${r.saved.length === 1 ? 'תמונה אחת נכנסה' : `${r.saved.length} תמונות נכנסו`} לספרייה.${r.given ? ` ${r.given} פריטים של עסקים קיבלו תמונה.` : ''}${r.missed.length ? ` לא התאימו ונשארו בתור: ${r.missed.map(nice).join(', ')}.` : ''}`);
  });
  return (
    <View style={{ gap: 12 }}>
      <H size={19}>ספריית התמונות</H>
      <Small>1. מעתיקים פרומפט. 2. מדביקים ב-ChatGPT ושומרים את התמונה. 3. מעלים אותה כאן. ONE חותכת אותה, בודקת שכל חלק מראה את מה שצריך, ומחלקת לעסקים שמחכים.</Small>
      <Action kind="text" label="לפתוח את ChatGPT" onPress={() => { void Linking.openURL('https://chatgpt.com/'); }} style={{ alignSelf: 'flex-start' }} />
      <Oops text={err} />
      {!!said && <Panel style={{ backgroundColor: B.greenWash }}><T w="500" style={{ color: B.green }}>{said}</T></Panel>}
      {!q && !err && <Small>טוען…</Small>}
      {q?.sheets.length === 0 && <Panel><T w="500" style={{ color: B.ink }}>אין תמונות בתור.</T><Small>אפשר להוסיף חבילה מוכנה למטה.</Small></Panel>}
      {q?.sheets.map((s) => (
        <Panel key={s.concepts.join()} style={{ gap: 8 }}>
          <H size={17}>{s.wide ? (s.concepts.length === 1 ? 'באנר אחד' : `${s.concepts.length} באנרים`) : s.concepts.length === 1 ? 'תמונה אחת' : `${s.concepts.length} תמונות`}</H>
          <T style={{ color: B.soft, fontSize: 15, lineHeight: 22, writingDirection: 'ltr', textAlign: 'left' }}>{s.concepts.map(nice).join(', ')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <CopyAction value={s.prompt} label="להעתיק פרומפט" kind="main" />
            <Action kind="side" label={busy === s.concepts[0] ? 'חותך ובודק…' : 'להעלות את התמונה'} disabled={!!busy} onPress={() => { void upload(s); }} />
            <Action kind="text" label="להסיר מהתור" disabled={!!busy} onPress={() => { void run('skip', async () => { for (const concept of s.concepts) await call('studio', { action: 'skip', op, concept }); }); }} />
          </View>
        </Panel>
      ))}
      {q && packs.length > 0 && (
        <View style={{ gap: 8 }}>
          <H size={17}>חבילות מוכנות</H>
          <Small>כל חבילה היא 9 דברים של תחום אחד, גיליון אחד ב-ChatGPT. באנרים: 3 בכל גיליון.</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {packs.map((p) => <Action key={p.label} kind="side" label={p.label} disabled={!!busy} onPress={() => { void run('pack', () => call('studio', { action: 'want', op, items: p.items.filter(([c]) => !known.has(c)).map(([concept, what]) => ({ concept, what })) })); }} />)}
          </View>
        </View>
      )}
      {q && (
        <Panel style={{ gap: 10 }}>
          <H size={17}>ציור אוטומטי ב-API</H>
          <Small>כשעסק לוחץ ״להשלים תמונות״ וחסר משהו בספרייה, ONE מציירת גיליון של עד 9. גיליון עולה בערך 3.5 סנט, באנר בערך סנט. אחרי המכסה, או אם כתוב 0, מה שחסר מחכה כאן בתור.</Small>
          <Field label="כמה גיליונות ביום" value={perDay} onChangeText={setPerDay} keyboardType="number-pad" />
          {perDay !== String(q.per_day) && <Action label="לשמור" disabled={!!busy || !/^\d{1,3}$/.test(perDay)} onPress={() => { void run('perday', () => call('studio', { action: 'perday', op, n: Number(perDay) })); }} style={{ alignSelf: 'flex-start' }} />}
        </Panel>
      )}
      {!!q?.have.length && (
        <View style={{ gap: 8 }}>
          <H size={17}>בספרייה: {q.have.length}</H>
          <Small>לחיצה על תמונה לא טובה מאפשרת להוציא אותה ולהכין מחדש. עסקים שכבר קיבלו אותה שומרים את העותק שלהם.</Small>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {q.have.map((x) => (
              <Pressable key={x.concept} accessibilityRole="button" accessibilityLabel={nice(x.concept)} onPress={() => setBad(bad === x.concept ? null : x.concept)}>
                <Image source={{ uri: x.url }} style={{ width: x.concept.startsWith('banner-') ? 168 : 76, height: 76, borderRadius: 10, backgroundColor: B.paper, borderWidth: bad === x.concept ? 3 : 0, borderColor: B.red }} />
              </Pressable>
            ))}
          </View>
          {bad && <Action kind="danger" label={`להוציא ולהכין מחדש: ${nice(bad)}`} disabled={!!busy} onPress={() => { void run('redo', async () => { await call('studio', { action: 'redo', op, concept: bad }); setBad(null); }); }} />}
        </View>
      )}
    </View>
  );
}
