// Alerts, plans and the network, end to end against the deployed functions with
// invented businesses. A real push is received through Mozilla's push service,
// so the signature and the database trigger are both proven. Cleans up after itself.
// node --experimental-strip-types scripts/rep/network-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const op = readFileSync(new URL('../../one-admin.key', import.meta.url), 'utf8').trim().replace(/^admin\./, '');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)[0], pk = src.match(/sb_publishable_[A-Za-z0-9_-]+/)[0];
const call = (fn) => async (body) => {
  const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: pk, Authorization: 'Bearer ' + pk }, body: JSON.stringify(body) });
  return { s: r.status, ...(await r.json().catch(() => ({}))) };
};
const rep = call('rep'), net = call('net');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n, v, x) => console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 400)));

// a browser's push subscription, without the browser
async function subscriber(appKey) {
  const ws = new WebSocket('wss://push.services.mozilla.com/');
  const got = [];
  let endpoint;
  await new Promise((res, rej) => {
    ws.onerror = (e) => rej(new Error('autopush ' + (e.message ?? '')));
    ws.onopen = () => ws.send(JSON.stringify({ messageType: 'hello', use_webpush: true, uaid: '', broadcasts: {} }));
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.messageType === 'hello') ws.send(JSON.stringify({ messageType: 'register', channelID: crypto.randomUUID(), key: appKey }));
      else if (d.messageType === 'register') { endpoint = d.pushEndpoint; d.status === 200 ? res(undefined) : rej(new Error(m.data)); }
      else if (d.messageType === 'notification') { got.push(Date.now()); ws.send(JSON.stringify({ messageType: 'ack', updates: [{ channelID: d.channelID, version: d.version, code: 100 }] })); }
    };
  });
  return { endpoint, got, close: () => ws.close() };
}

const made = [];
const make = async (name, facts, status = 'live') => { const c = await rep({ action: 'create', name, tagline: 'עסק מומצא לבדיקה', greeting: 'היי', phone: '0500000000', facts, suggestions: [], status, authorized: true }); made.push([c.profile.slug, c.key]); return { slug: c.profile.slug, key: c.key }; };
const tokens = [];
try {
  const a = await make('בדיקה אלף', [{ topic: 'מחיר', text: 'שיעור עולה 60 ש"ח.', tier: 'open' }]);
  const b = await make('בדיקה בית', [{ topic: 'מחיר', text: 'שיעור עולה 80 ש"ח.', tier: 'open' }]);
  const demo = await make('בדיקה הדגמה', [{ topic: 'מחיר', text: '70 ש"ח.', tier: 'open' }], 'demo');

  const info = await net({ action: 'info' });
  ok('a signing key exists and only its public half is served', info.vapid?.length === 87 && !JSON.stringify(info).includes('jwk'), info);
  const dev = await subscriber(info.vapid);
  ok('an address outside the known push services is refused', (await net({ action: 'sub', ...a, endpoint: 'https://example.com/x' })).error === 'push' && (await net({ action: 'sub', ...a, endpoint: 'http://169.254.169.254/' })).error === 'push');
  const s = await net({ action: 'sub', ...a, endpoint: dev.endpoint });
  await wait(1500);
  ok('turning alerts on delivers a first real alert', s.sent === 1 && dev.got.length === 1, { s, got: dev.got.length });
  const t0 = Date.now();
  await rep({ action: 'say', slug: a.slug, text: 'יש לכם חניה לנכים?' });
  for (let i = 0; i < 20 && dev.got.length < 2; i++) await wait(500);
  ok(`a question the rep can't answer rings the owner (${dev.got.length > 1 ? dev.got[1] - t0 : '-'}ms after the customer wrote)`, dev.got.length === 2, dev.got.length);
  await rep({ action: 'say', slug: a.slug, text: 'אני רוצה לקבוע שיעור, קוראים לי נועה' });
  for (let i = 0; i < 20 && dev.got.length < 3; i++) await wait(500);
  ok('a customer who wants to move forward rings the owner', dev.got.length === 3, dev.got.length);
  ok('the database hook refuses callers without its secret', (await net({ action: 'hook', profile_id: 1 })).error === 'wrong_key');

  ok('nobody is in the network until they choose to be', !(await net({ action: 'list' })).reps.some((r) => [a.slug, b.slug].includes(r.slug)));
  ok('a demo cannot join', (await net({ action: 'presence', ...demo, listed: true, category: 'fitness', area: '' })).error === 'not_live');
  for (const x of [a, b]) await net({ action: 'presence', ...x, listed: true, category: 'fitness', area: 'חיפה' });
  const list = (await net({ action: 'list', category: 'fitness' })).reps;
  ok('both joined; the list shows no phone, key or facts', [a, b].every((x) => list.some((r) => r.slug === x.slug)) && !/phone|key|facts/.test(JSON.stringify(list)), list);

  const before = dev.got.length;
  const w = await net({ action: 'post', text: 'מחפש שיעור פילאטיס למתחילים בערב, טלפון 052-1234567 או dana@example.com', category: 'fitness', area: 'חיפה' });
  tokens.push(w.token);
  ok('contact details are removed from a public want', !!w.want && !/\d{7}|@|1234567/.test(w.want.text), w);
  console.log('     ', w.want?.text);
  for (let i = 0; i < 16 && dev.got.length === before; i++) await wait(500);
  ok('businesses in that field are told', dev.got.length > before);
  ok('abuse is not published', (await net({ action: 'post', text: 'אני הולך להרוג אותך ואת כל המשפחה שלך', category: 'other' })).error === 'not_allowed');
  const d1 = 'device-aaaaaaaaaaaaaaaa', d2 = 'device-bbbbbbbbbbbbbbbb', d3 = 'device-cccccccccccccccc';
  await net({ action: 'voice', id: w.want.id, device: d1 });
  ok('"me too" counts once per device', (await net({ action: 'voice', id: w.want.id, device: d1 })).voices === 2 && (await net({ action: 'voice', id: w.want.id, device: d2 })).voices === 3);

  await net({ action: 'offer', ...a, id: w.want.id, text: 'יש אצלנו קבוצת ערב, להתקשר 050-7654321' });
  await net({ action: 'offer', ...b, id: w.want.id, text: 'אפשר לקבוע ניסיון' });
  ok('a demo cannot make offers', (await net({ action: 'offer', ...demo, id: w.want.id, text: 'הצעה' })).error === 'not_listed');
  const seen = (await net({ action: 'wants', id: w.want.id })).wants[0];
  ok('offers appear on the want, also without phone numbers', seen.offers.length === 2 && !/7654321/.test(JSON.stringify(seen.offers)), seen);
  ok('only the poster gets it under "mine"', (await net({ action: 'mine', tokens: [w.token] })).wants.length === 1 && (await net({ action: 'mine', tokens: ['x'] })).wants.length === 0);
  for (const d of [d1, d2, d3]) await net({ action: 'report', id: w.want.id, device: d });
  ok('three reports take it off the feed', (await net({ action: 'wants', id: w.want.id })).wants.length === 0);

  ok('operator area is closed to others', (await net({ action: 'admin', op: 'nope' })).error === 'wrong_key');
  const ad = await net({ action: 'admin', op });
  ok('operator sees it for review and restores it', ad.review.some((x) => x.id === w.want.id) && (await net({ action: 'judge', op, id: w.want.id, keep: true })).ok && (await net({ action: 'wants', id: w.want.id })).wants.length === 1, ad.review);

  const until = new Date((await rep({ action: 'home', ...a })).profile.plan_until).getTime();
  await net({ action: 'plan', ...a, months: 2, note: 'בדיקה' });
  ok('a second request waits for the first', (await net({ action: 'plan', ...a, months: 1 })).error === 'pending');
  const pay = (await net({ action: 'admin', op })).payments.find((x) => x.note === 'בדיקה');
  const two = await Promise.all([net({ action: 'approve', op, id: pay.id, ok: true }), net({ action: 'approve', op, id: pay.id, ok: true })]);
  const after = new Date((await rep({ action: 'home', ...a })).profile.plan_until).getTime();
  ok('approval adds exactly 60 days, even when tapped twice', Math.round((after - until) / 86400000) === 60 && two.filter((x) => x.ok).length === 1, { days: (after - until) / 86400000, two });
  ok('tables are closed to the public key', (await Promise.all(['rep_push', 'rep_payments', 'rep_settings', 'net_wants', 'net_offers'].map((t) => fetch(`${url}/rest/v1/${t}?select=*`, { headers: { apikey: pk, Authorization: 'Bearer ' + pk } })))).every((r) => r.status >= 400));
  dev.close();
} finally {
  for (const t of tokens) await net({ action: 'close', token: t });
  for (const [slug, key] of made) await rep({ action: 'remove', slug, key, confirm: slug });
  console.log('cleaned up', made.length, 'businesses');
}
