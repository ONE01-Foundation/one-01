/**
 * Claim — a business takes over a page that was built for it. Reached at
 * /biz?claim=<slug> ("this is my business") or /biz?claim=<slug>.<code> (the
 * link ONE sent to the contact the business itself publishes, or a demo its
 * maker handed over).
 */
import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { call, prettyPhone, rep, repLink, type RepFact } from '../../services/rep';
import { useBizStore } from '../../stores/bizStore';
import { isWeb, T } from '../now/ui';
import { Action, B, Choice, CopyAction, Face, Facts, Field, H, Oops, Panel, Small, Tick } from './kit';

interface Peek { name: string; area: string; facts: RepFact[]; host: string | null; own_site: boolean; code_ok: boolean; asked: number; mark: string | null }
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** "slug" or "slug.code" from the address bar. */
export function claimInUrl(): string | null {
  if (!isWeb || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('claim');
}
/** The code in the link opens the page, so it doesn't stay in the address bar or the history. */
export function dropClaimFromUrl(): void {
  if (isWeb && typeof window !== 'undefined') window.history.replaceState(null, '', window.location.pathname);
}

/** A secret of this browser. The mark the owner puts on the site is made from it. */
function siteToken(slug: string): string {
  const k = `one_claim_${slug}`;
  const make = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join('');
  try {
    const t = localStorage.getItem(k) ?? make();
    localStorage.setItem(k, t);
    return t;
  } catch { return make(); }
}

export function Claim({ link, onDone, onBack }: { link: string; onDone: (slug: string) => void; onBack: () => void }) {
  const [slug, code = ''] = link.split('.');
  const add = useBizStore((s) => s.add);
  const [token] = useState(() => siteToken(slug));
  const [p, setP] = useState<Peek | null>(null);
  const [facts, setFacts] = useState<RepFact[]>([]);
  const [way, setWay] = useState<'site' | 'call'>('call');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    let on = true;
    rep<Peek>({ action: 'peek', slug, code, token })
      .then((x) => { if (on) { setP(x); setFacts(x.facts); setWay(x.own_site ? 'site' : 'call'); } })
      .catch((e) => { if (on) setErr(said(e)); });
    return () => { on = false; };
  }, [slug, code, token]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await job(); } catch (e) { haptic.warning(); setErr(said(e)); }
    setBusy(false);
  };
  const take = () => run(async () => {
    const r = await rep<{ slug: string; name: string; key: string }>({ action: 'claim', slug, code, token, facts, phone, authorized: sure });
    add({ slug: r.slug, key: r.key, name: r.name });
    // now that it's theirs: the cover from their own home page. Nice to have, so a failure is silent.
    if (p?.own_site) await call('media', { action: 'pull', slug: r.slug, key: r.key }).catch(() => undefined);
    haptic.success();
    onDone(r.slug);
  });
  const ask = () => run(async () => {
    await rep({ action: 'claimask', slug, name, phone, note });
    haptic.success();
    setAsked(true);
  });

  if (!p) {
    return (
      <View style={{ gap: 14 }}>
        {err ? <Oops text={err} /> : <Small>טוען…</Small>}
        <Action kind="text" label="ל-ONE לעסקים" onPress={onBack} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  const review = p.code_ok || way === 'site';
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Face color="#4A5763" />
        <View style={{ flex: 1 }}>
          <H size={24}>לקחת את הדף של {p.name}</H>
          {!!p.host && <Small>נבנה אוטומטית מתוך {p.host}</Small>}
        </View>
      </View>
      <T style={{ color: B.soft, fontSize: 17, lineHeight: 27 }}>
        אחרי הלקיחה זה הנציג שלך: הוא מדבר בשם העסק, שואל אותך כשהוא לא יודע, ושולח אליך לקוחות שרוצים להתקדם. 14 יום ללא עלות, בלי כרטיס.
      </T>
      {p.asked > 0 && (
        <Panel style={{ borderWidth: 1, borderColor: '#EBCF8E' }}>
          <T w="500" style={{ color: B.ink }}>{p.asked === 1 ? 'שאלה אחת של לקוח כבר מחכה לתשובה' : `${p.asked} שאלות של לקוחות כבר מחכות לתשובה`}</T>
        </Panel>
      )}
      <Action kind="side" label="לראות איך הוא עונה עכשיו" onPress={() => { void Linking.openURL(repLink(slug)); }} />

      {!p.code_ok && (
        <View style={{ gap: 10 }}>
          <H size={19}>איך לוודא שזה העסק שלך?</H>
          {p.own_site && <Choice value={way} onChange={(v) => { setWay(v); setErr(null); }} options={[{ v: 'site', label: 'דרך האתר, עכשיו' }, { v: 'call', label: 'ש-ONE תבדוק איתי' }]} />}
          {way === 'site' && !!p.mark && (
            <Panel style={{ gap: 10 }}>
              <Small>להוסיף את הטקסט הזה בכל מקום בדף הבית של {p.host}, גם בתחתית. אפשר למחוק אותו אחרי הלקיחה.</Small>
              <T w="500" selectable style={{ color: B.green, fontSize: 16 }}>{p.mark}</T>
              <CopyAction value={p.mark} label="להעתיק" style={{ alignSelf: 'flex-start' }} />
              <Small>הטקסט מתאים רק לדפדפן הזה, אז כדאי לסיים כאן.</Small>
            </Panel>
          )}
        </View>
      )}

      {!review ? (
        asked ? (
          <Panel style={{ gap: 6 }}><H size={18}>הבקשה נשלחה</H><Small>ONE תבדוק מול הטלפון שהעסק מפרסם, ותשלח קישור ללקיחת הדף.</Small></Panel>
        ) : (
          <Panel style={{ gap: 12 }}>
            <Field label="השם שלך" value={name} onChangeText={setName} maxLength={60} />
            <Field label="טלפון" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="050-1234567" />
            <Field label="משהו שכדאי לדעת (לא חובה)" value={note} onChangeText={setNote} maxLength={200} />
            <Oops text={err} />
            <Action label={busy ? 'שולח…' : 'לשלוח בקשה'} disabled={busy || !name.trim() || !phone.trim()} onPress={() => { void ask(); }} />
          </Panel>
        )
      ) : (
        <>
          <View style={{ gap: 4 }}>
            <H size={19}>זה מה שהוא יודע. לבדוק ולתקן.</H>
            <Small>מכאן והלאה הוא יענה רק מזה.</Small>
          </View>
          <Facts facts={facts} onChange={setFacts} />
          <Field label="וואטסאפ לקבלת לידים" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={prettyPhone('972501234567')}
            hint="לקוח שמוכן להתקדם ישלח לך לכאן סיכום מסודר. המספר ייחשף רק בשלב הזה." />
          <Tick on={sure} onChange={setSure} label="העסק שלי או שמותר לי לפעול בשמו, והפרטים כאן נכונים." />
          <Oops text={err} />
          <Action label={busy ? 'בודק…' : 'לקחת את הדף'} disabled={busy || !sure || !phone.trim() || facts.length === 0} onPress={() => { void take(); }} />
        </>
      )}
      <Action kind="text" label="לא עכשיו" onPress={onBack} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}
