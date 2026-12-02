/** Build — from a pasted text to a working representative with a link. */
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { pickShot } from '../../utils/pickShot';
import { call, rep, repLink, prettyPhone, type RepDraft, type RepProfile } from '../../services/rep';
import { useBizStore } from '../../stores/bizStore';
import { T } from '../now/ui';
import { Action, B, Choice, CopyAction, Face, Facts, Field, H, Oops, Panel, Small, SWATCHES, Tick } from './kit';

type For = 'mine' | 'me' | 'demo';

export function Build({ demo, onDone, onOpen }: { demo?: boolean; onDone: () => void; onOpen: (slug: string) => void }) {
  const add = useBizStore((s) => s.add);
  const [who, setWho] = useState<For>(demo ? 'demo' : 'mine');
  const [url, setUrl] = useState('');
  const [site, setSite] = useState<string | null>(null);
  const [doing, setDoing] = useState<'text' | 'site' | 'shot' | null>(null);
  const [text, setText] = useState('');
  const [d, setD] = useState<(RepDraft & { accent: string }) | null>(null);
  const [phone, setPhone] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<{ profile: RepProfile; key: string } | null>(null);

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await job(); } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const from = (what: 'text' | 'site') => run(async () => {
    setDoing(what);
    const r = await rep<RepDraft>(what === 'text' ? { action: 'draft', text } : { action: 'read', url: url.trim() });
    setD({ name: r.name, tagline: r.tagline, greeting: r.greeting, phone: r.phone, facts: r.facts, suggestions: r.suggestions, accent: SWATCHES[0] });
    setPhone(prettyPhone(r.phone));
    setSite(what === 'site' ? url.trim() : null);
  });
  const shot = () => run(async () => {
    setDoing('shot');
    const images = await pickShot();
    if (!images) return;
    const r = await rep<{ text: string }>({ action: 'shot', images });
    setText((t) => [t.trim(), r.text].filter(Boolean).join('\n'));
    setShots((n) => n + 1);
  });
  const publish = () => run(async () => {
    if (!d) return;
    const r = await rep<{ key: string; profile: RepProfile }>({
      action: 'create', ...d, phone: phone.trim() || null, kind: who === 'me' ? 'person' : 'business',
      status: who === 'demo' ? 'demo' : 'live', authorized: who !== 'demo' && sure,
    });
    add({ slug: r.profile.slug, key: r.key, name: r.profile.name });
    // built from the site: bring its logo and cover too. Nice to have, so a failure is silent.
    if (site) await call('media', { action: 'pull', slug: r.profile.slug, key: r.key, url: site }).catch(() => undefined);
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
          <Small>{demo ? 'זו הדגמה: הדף מסומן ככזה, לא שומר טלפונים ונסגר אחרי 14 יום. כדי להעביר אותה לבעל העסק: בקונסולה, בטאב "שיתוף".' : 'הקישור מתאים לביו באינסטגרם, לחתימת מייל, לגוגל ולהודעה אוטומטית בוואטסאפ עסקי.'}</Small>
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
        {who !== 'me' && (
          <Panel style={{ gap: 10 }}>
            <Field label="מהאתר של העסק" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={500} placeholder="https://"
              hint={who === 'demo' ? 'כדי לבנות לעסק אחר מהאתר שלו, עדיף הדף "לבנות דף לעסק". כאן ההדגמה היא שלך עד שמעבירים אותה.' : 'קוראים עד 5 דפים ומוציאים מהם עובדות. בודקים הכול לפני שמפרסמים.'} />
            <Action kind="side" label={busy && doing === 'site' ? 'קורא ובודק, בערך 20 שניות…' : 'לקרוא מהאתר'} disabled={busy || url.trim().length < 5} onPress={() => { void from('site'); }} style={{ alignSelf: 'flex-start' }} />
          </Panel>
        )}
        <Action kind="side" label={busy && doing === 'shot' ? 'קורא את התמונה…' : shots ? 'לצרף צילום מסך נוסף' : 'לצרף צילום מסך'} disabled={busy} onPress={() => { void shot(); }} style={{ alignSelf: 'flex-start' }} />
        {shots > 0 && <Small color={B.amber}>הטקסט מהתמונה נוסף למטה. לבדוק אותו, ובמיוחד את השם ואת המספרים.</Small>}
        <Field label="מה הוא צריך לדעת" multiline value={text} onChangeText={setText} maxLength={12000} style={{ minHeight: 220 }}
          placeholder={'להדביק כאן כל טקסט: תיאור, מחירון, שעות, כתובת, שאלות שחוזרות, ביטולים.\n\nאין צורך בסדר.'}
          hint="הטקסט נשלח ל-AI של OpenAI כדי לבנות ממנו את הנציג. לא להכניס סיסמאות או פרטים של לקוחות." />
        <Oops text={err} />
        <Action label={busy && doing === 'text' ? 'בונה, עד 15 שניות…' : 'לבנות את הנציג'} disabled={busy || text.trim().length < 20} onPress={() => { void from('text'); }} />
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
