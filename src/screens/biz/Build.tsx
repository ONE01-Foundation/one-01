/** Build — from a pasted text to a working representative with a link. */
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { rep, repLink, prettyPhone, type RepDraft, type RepProfile } from '../../services/rep';
import { useBizStore } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, B, Choice, CopyAction, Face, Facts, Field, H, Oops, Panel, Small, SWATCHES, Tick } from './kit';

type For = 'mine' | 'me' | 'demo';

export function Build({ onDone, onOpen }: { onDone: () => void; onOpen: (slug: string) => void }) {
  const add = useBizStore((s) => s.add);
  const [who, setWho] = useState<For>('mine');
  const [text, setText] = useState('');
  const [d, setD] = useState<(RepDraft & { accent: string }) | null>(null);
  const [phone, setPhone] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<{ profile: RepProfile; key: string } | null>(null);

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await job(); } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const draft = () => run(async () => {
    const r = await rep<RepDraft>({ action: 'draft', text });
    setD({ ...r, accent: SWATCHES[0] });
    setPhone(prettyPhone(r.phone));
  });
  const publish = () => run(async () => {
    if (!d) return;
    const r = await rep<{ key: string; profile: RepProfile }>({
      action: 'create', ...d, phone: phone.trim() || null, kind: who === 'me' ? 'person' : 'business',
      status: who === 'demo' ? 'demo' : 'live', authorized: who !== 'demo' && sure,
    });
    add({ slug: r.profile.slug, key: r.key, name: r.profile.name });
    haptic.success();
    setMade(r);
  });

  if (made) {
    const link = repLink(made.profile.slug);
    const demo = made.profile.status === 'demo';
    return (
      <View style={{ gap: 16 }}>
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
          <Face color={made.profile.accent} size={72} />
          <H size={26}>הנציג של {made.profile.name} עונה</H>
        </View>
        <Panel style={{ gap: 10 }}>
          <T w="500" selectable style={{ color: B.green, fontSize: 16 }}>{link}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action label="לדבר איתו" onPress={() => { void Linking.openURL(link); }} />
            <CopyAction value={link} label="להעתיק קישור" />
          </View>
          <Small>{demo ? 'זו הדגמה: הדף מסומן ככזה, לא שומר טלפונים ונסגר אחרי 14 יום.' : 'הקישור מתאים לביו באינסטגרם, לחתימת מייל, לגוגל ולהודעה אוטומטית בוואטסאפ עסקי.'}</Small>
        </Panel>
        <Panel style={{ gap: 10 }}>
          <H size={17}>קוד הניהול</H>
          <Small>מי שמחזיק בקוד מנהל את הנציג. הוא נשמר במכשיר הזה. כדאי לשמור עותק, כי אי אפשר לשחזר אותו.</Small>
          <CopyAction value={`${made.profile.slug}.${made.key}`} label="להעתיק את קוד הניהול" style={{ alignSelf: 'flex-start' }} />
        </Panel>
        <Action label="לקונסולה" onPress={() => onOpen(made.profile.slug)} />
      </View>
    );
  }

  if (!d) {
    return (
      <View style={{ gap: 16 }}>
        <H size={26}>למי הנציג?</H>
        <Choice value={who} onChange={setWho} options={[{ v: 'mine', label: 'לעסק שלי' }, { v: 'me', label: 'לי אישית' }, { v: 'demo', label: 'הדגמה לעסק אחר' }]} />
        <Field label="מה הוא צריך לדעת" multiline value={text} onChangeText={setText} maxLength={12000} style={{ minHeight: 220 }}
          placeholder={'להדביק כאן כל טקסט: תיאור, מחירון, שעות, כתובת, שאלות שחוזרות, ביטולים.\n\nאין צורך בסדר.'}
          hint="הטקסט נשלח ל-AI של OpenAI כדי לבנות ממנו את הנציג. לא להכניס סיסמאות או פרטים של לקוחות." />
        <Oops text={err} />
        <Action label={busy ? 'בונה, עד 15 שניות…' : 'לבנות את הנציג'} disabled={busy || text.trim().length < 20} onPress={() => { void draft(); }} />
        <Action kind="text" label="חזרה" onPress={onDone} />
      </View>
    );
  }

  const set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  return (
    <View style={{ gap: 16 }}>
      <H size={26}>זה מה שהוא יודע. לבדוק שהכול נכון.</H>
      <Small>הוא יענה רק מכאן. מה שלא כתוב, הוא ישאל אותך ולא ימציא.</Small>
      <Panel style={{ gap: 14 }}>
        <Field label="שם" value={d.name} onChangeText={(name) => set({ name })} maxLength={80} />
        <Field label="שורה אחת מתחת לשם" value={d.tagline} onChangeText={(tagline) => set({ tagline })} maxLength={160} />
        <Field label="משפט הפתיחה" value={d.greeting} onChangeText={(greeting) => set({ greeting })} multiline maxLength={300} />
        {who !== 'demo' && (
          <Field label="וואטסאפ לקבלת לידים" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="050-1234567"
            hint="לקוח שמוכן להתקדם ישלח לך לכאן סיכום מסודר. המספר ייחשף רק בשלב הזה." />
        )}
        <View style={{ gap: 6 }}>
          <T w="500" style={{ color: B.ink, fontSize: 15 }}>צבע</T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
            {SWATCHES.map((c, i) => (
              <Pressable key={c} onPress={() => { haptic.select(); set({ accent: c }); }} accessibilityRole="radio" accessibilityState={{ checked: d.accent === c }} accessibilityLabel={`צבע ${i + 1}`}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: 4, borderColor: d.accent === c ? B.ink : B.paper }} />
            ))}
          </View>
        </View>
      </Panel>
      <Facts facts={d.facts} onChange={(facts) => set({ facts })} />
      {who !== 'demo' && <Tick on={sure} onChange={setSure} label={who === 'me' ? 'זה אני, והפרטים כאן נכונים.' : 'העסק שלי או שמותר לי לפעול בשמו, והפרטים כאן נכונים.'} />}
      <Oops text={err} />
      <Action label={busy ? 'מפרסם…' : who === 'demo' ? 'ליצור הדגמה' : 'לפרסם את הנציג'} disabled={busy || !d.name.trim() || d.facts.length === 0 || (who !== 'demo' && !sure)} onPress={() => { void publish(); }} />
      <Action kind="text" label="חזרה לטקסט" onPress={() => setD(null)} />
    </View>
  );
}
