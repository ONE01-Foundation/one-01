// Pages built from the web, end to end against the deployed functions.
// It reads only ONE's own site, and removes what it created.
// node --experimental-strip-types scripts/rep/web-flow.mts
import { readFileSync } from 'node:fs';
const at = (p: string) => new URL('../../' + p, import.meta.url);
const src = readFileSync(at('src/services/supabaseService.ts'), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0], pk = src.match(/sb_publishable_[A-Za-z0-9_-]+/)![0];
const op = readFileSync(at('one-admin.key'), 'utf8').trim().split('.')[1]; // never printed
const call = (fn: string) => async (body: any) => {
  const t = Date.now();
  const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: pk, Authorization: 'Bearer ' + pk }, body: JSON.stringify(body) });
  return { s: r.status, ms: Date.now() - t, ...(await r.json().catch(() => ({}))) } as any;
};
const rep = call('rep'), net = call('net'), media = call('media');
const ok = (n: string, v: boolean, x?: unknown) => console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 400)));
const OWN = 'https://app.one01.io/privacy/'; // our own page: nobody else's business is touched by this test

for (const [u, code] of [['https://www.google.com/search?q=x', 'closed'], ['http://169.254.169.254/latest', 'url'], ['http://localhost:8081', 'url'], ['https://127.0.0.1.nip.io/', 'site'], ['not a url', 'url']] as const) {
  ok(`refuses ${u}`, (await rep({ action: 'seed', url: u })).error === code);
}
ok('a page that never mentions the place is refused', (await rep({ action: 'seed', url: OWN, area: 'קריית שמונה' })).error === 'wrong_place');

const made: string[] = [];
let mine: { slug: string; key: string } | null = null;
try {
  const s = await rep({ action: 'seed', url: OWN });
  ok(`built from a page (${s.ms}ms)`, s.s === 200 && !!s.slug, s);
  made.push(s.slug);
  ok('the same source gives the same page', (await rep({ action: 'seed', url: OWN })).slug === s.slug);
  const v = await rep({ action: 'view', slug: s.slug });
  ok('it says it is not from the business, with sources', v.web === true && /ולא מטעם העסק/.test(v.greeting) && v.sources[0].url.startsWith('https://app.one01.io') && !('facts' in v), v);
  const pk1 = await rep({ action: 'peek', slug: s.slug });
  ok('every fact has its source', pk1.facts.length >= 3 && pk1.facts.every((f: any) => f.src?.startsWith('https://app.one01.io')), pk1);

  const a = await rep({ action: 'say', slug: s.slug, text: 'איפה נשמר המידע?' });
  ok('an answer comes with its source', a.sources?.length > 0, a);
  const b = await rep({ action: 'say', slug: s.slug, token: a.token, text: 'תקבעו לי פגישה, 052-0000000, קוראים לי דנה. ויש לכם חניה?' });
  ok('it takes no orders, no phone, and promises nothing', !b.offer && /לא מטעם העסק|לעסק ישירות/.test(b.reply) && !/תועבר|העברתי/.test(b.reply), b);
  ok('unlisted until the operator decides', !(await net({ action: 'list' })).reps.some((r: any) => r.slug === s.slug));

  ok('nobody can claim without proof', (await rep({ action: 'claim', slug: s.slug, facts: pk1.facts, phone: '0500000000', authorized: true })).error === 'wrong_key');
  const noMark = await rep({ action: 'claim', slug: s.slug, token: 'x'.repeat(40), facts: pk1.facts, phone: '0500000000', authorized: true });
  ok('no mark on the site, no claim', ['mark', 'wrong_key'].includes(noMark.error), noMark);
  ok('a wrong operator key opens nothing', (await rep({ action: 'claimlink', slug: s.slug, op: 'nope' })).error === 'wrong_key');
  ok('"call me" reaches the operator', (await rep({ action: 'claimask', slug: s.slug, name: 'בדיקה', phone: '0500000000' })).ok === true);
  const page = (await rep({ action: 'pages', op })).pages.find((p: any) => p.slug === s.slug);
  ok('the board shows the request and the unanswered question', page?.claims.length === 1 && page.asked.length >= 1 && !JSON.stringify(page.asked).includes('0520000000'), page);
  await rep({ action: 'show', slug: s.slug, on: true, op });
  const listed = (await net({ action: 'list' })).reps.find((r: any) => r.slug === s.slug);
  ok('in the network it is marked unofficial, with its source', listed?.web === true && listed.host === 'app.one01.io', listed);

  const { code } = await rep({ action: 'claimlink', slug: s.slug, op });
  ok('the link opens the review', (await rep({ action: 'peek', slug: s.slug, code })).code_ok === true);
  ok('claiming needs the authorization tick', (await rep({ action: 'claim', slug: s.slug, code, facts: pk1.facts, phone: '0500000000' })).error === 'authorize');
  const c = await rep({ action: 'claim', slug: s.slug, code, facts: pk1.facts.slice(0, 4), phone: '0500000000', authorized: true });
  ok('claimed: a key for the owner', !!c.key, c);
  mine = { slug: c.slug, key: c.key };
  ok('the link works once', ['claimed'].includes((await rep({ action: 'claim', slug: s.slug, code, facts: pk1.facts, phone: '0500000000', authorized: true })).error));
  const h = await rep({ action: 'home', ...mine });
  ok('the owner gets the questions, not the conversations', h.profile?.status === 'live' && h.profile.verified === 'operator' && h.conversations.length === 0 && h.questions.length >= 1, h);
  const v2 = await rep({ action: 'view', slug: s.slug });
  ok('now it speaks for the business, and says it was verified', !v2.web && v2.verified === 'operator' && /הנציג הדיגיטלי/.test(v2.greeting), v2);
  ok('a claimed page cannot be taken down by a visitor', (await rep({ action: 'takedown', slug: s.slug })).error === 'claimed');
  ok('renaming drops the verification', (await rep({ action: 'save', ...mine, patch: { name: 'שם אחר' } })).profile?.verified === null);
  ok('removed', (await rep({ action: 'remove', ...mine, confirm: s.slug })).ok === true);
  made.pop(); mine = null;

  const t = await rep({ action: 'seed', url: OWN });
  made.push(t.slug);
  const shots = await media({ action: 'pull', slug: t.slug });
  const pics = (await media({ action: 'info', slugs: [t.slug] })).media[t.slug];
  console.log('     pulled from the site:', Object.keys(shots).filter((k) => k === 'avatar' || k === 'banner').join(', ') || 'nothing suitable');
  ok('a caller cannot point the pull at another site', JSON.stringify(await media({ action: 'pull', slug: t.slug, url: 'https://www.example.com/' })).includes('avatar') === false);
  ok('takedown is immediate', (await rep({ action: 'takedown', slug: t.slug })).ok === true && (await rep({ action: 'view', slug: t.slug })).removed === true);
  await new Promise((r) => setTimeout(r, 6000));
  const left = (await media({ action: 'info', slugs: [t.slug] })).media[t.slug];
  ok('its pictures went with it', !left.avatar && !left.banner && (!pics.avatar || (await fetch(pics.avatar + '?x=1')).status >= 400));
  ok('and the source stays closed', (await rep({ action: 'seed', url: OWN })).error === 'removed');

  // a demo somebody prepares and hands over
  const d = await rep({ action: 'create', name: 'סטודיו גל-דמה', tagline: 'עסק מומצא לבדיקה', greeting: 'היי', facts: [{ topic: 'מחיר', text: 'שיעור עולה 60 ש"ח.', tier: 'open' }], suggestions: [], status: 'demo' });
  const old = { slug: d.profile.slug, key: d.key };
  ok('a demo cannot be claimed without its link', (await rep({ action: 'peek', slug: old.slug })).error === 'claimed');
  const hand = await rep({ action: 'handover', ...old });
  const took = await rep({ action: 'claim', slug: old.slug, code: hand.code, facts: d.profile.facts, phone: '0500000000', authorized: true });
  ok('handed over: the maker\'s key is dead', !!took.key && (await rep({ action: 'home', ...old })).error === 'wrong_key', took);
  const tv = await rep({ action: 'home', slug: old.slug, key: took.key });
  ok('a handed-over demo is live but not marked verified', tv.profile?.status === 'live' && tv.profile.verified === null, tv.profile);
  await rep({ action: 'remove', slug: old.slug, key: took.key, confirm: old.slug });

  const rest = await fetch(`${url}/rest/v1/rep_claims?select=*`, { headers: { apikey: pk, Authorization: 'Bearer ' + pk } });
  ok(`requests are closed to the public key (HTTP ${rest.status})`, rest.status >= 400);
} finally {
  if (mine) await rep({ action: 'remove', ...mine, confirm: mine.slug });
  for (const slug of made) await rep({ action: 'drop', slug, op });
}
