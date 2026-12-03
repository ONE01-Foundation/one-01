// Two invented barbers that send each other customers, and the count of hours nobody got.
// Against the deployed functions, no AI. Cleans up after itself.
// node --experimental-strip-types scripts/rep/partner-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0], pk = src.match(/sb_publishable_[A-Za-z0-9_-]+/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const barber = async (name: string, hours: [string, string][], items: any[]) => {
  const c = await rep({ action: 'create', name, greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const me = { slug: c.profile.slug, key: c.key }; made.push(me);
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, hours])), step: 30, notice: 0, address: 'הדוגמה 1' } });
  return { ...me, items: (await shop({ action: 'items', ...me, items })).items };
};
const who = { name: 'דנה', phone: '052-000-0000' };
try {
  const a = await barber('מספרת דמה א', [['10:00', '11:00']], [{ name: 'תספורת גבר', price: 8000, minutes: 60 }, { name: 'החלקה', price: 40000, minutes: 60 }]);
  const b = await barber('מספרת דמה ב', [['10:00', '20:00']], [{ name: 'תספורת גברים', price: 9000, minutes: 30 }, { name: 'תספורת גברת', price: 15000, minutes: 60 }]);
  const day = (await shop({ action: 'slots', slug: a.slug, lines: [{ id: a.items[0].id }] })).days[1].date, cut = [{ id: a.items[0].id }];
  const ask = (time: string | undefined, lines = cut) => shop({ action: 'slots', slug: a.slug, lines, day, time });

  ok('a free time is not a miss', (await ask('10:00')).why === undefined);
  const alone = await ask('17:00');
  ok('after closing: counted, and nobody is offered without an agreement', alone.why === 'closed' && /^[0-9a-f]{32}$/.test(alone.miss) && alone.others.length === 0, alone);
  ok('the same person trying another hour is still one', (await ask('17:00')).miss === undefined && (await ask('17:30')).miss === undefined);

  ok('a stranger cannot make partners', (await shop({ action: 'partner', slug: a.slug, key: 'x', to: b.slug })).error === 'wrong_key');
  ok('only a real business that books', (await shop({ action: 'partner', ...a, to: 'https://app.one01.io/r/?barber-example' })).error === 'partner_kind' && (await shop({ action: 'partner', ...a, to: 'no-such-place' })).error === 'no_partner');
  await shop({ action: 'partner', slug: a.slug, key: a.key, to: `https://app.one01.io/r/?${b.slug}` });
  const asked = (await shop({ action: 'board', slug: b.slug, key: b.key })).partners[0], mine = (await shop({ action: 'board', slug: a.slug, key: a.key })).partners[0];
  ok('the other side sees the offer, and it is not on yet', asked?.status === 'asked' && asked.mine === false && asked.slug === a.slug && mine.mine === true && (await ask('17:30')).others.length === 0, [asked, mine]);
  ok('whoever asked cannot say yes for the other', (await shop({ action: 'partnered', slug: a.slug, key: a.key, id: mine.id, ok: true })).error === 'wrong_key');
  ok('the other side agrees', (await shop({ action: 'partnered', slug: b.slug, key: b.key, id: asked.id, ok: true })).ok === true);

  const away = await ask('18:00');
  ok('now the partner is offered: the same service, its own price, its nearest times', away.others.length === 1 && away.others[0].slug === b.slug && away.others[0].what === 'תספורת גברים' && away.others[0].price === 9000 && away.others[0].times.includes('18:00'), away.others);
  ok('a service the partner does not have is not replaced by another', (await ask('18:00', [{ id: a.items[1].id }])).others.length === 0);

  const o = away.others[0], lines = o.ids.map((id: number) => ({ id }));
  const there = await shop({ action: 'place', slug: b.slug, lines, date: o.date, time: '18:00', ...who, by: a.slug, miss: [alone.miss] });
  ok('booked at the partner, and it knows who sent', there.order?.via > 0 && there.order.total === 9000, there);
  const A = await shop({ action: 'board', slug: a.slug, key: a.key }), B = await shop({ action: 'board', slug: b.slug, key: b.key });
  ok('both sides see one customer passed, each from its side', A.partners[0].sent === 1 && A.partners[0].got === 0 && B.partners[0].got === 1 && B.partners[0].sent === 0, [A.partners, B.partners]);
  ok('the missed hours: how many, how much, and one that went to the partner', A.missed.n === 1 && A.missed.sum === 8000 && A.missed.sent === 1 && A.missed.groups[0].part === 'pm' && A.missed.groups[0].kind === 'closed', A.missed);

  const took = await shop({ action: 'place', slug: a.slug, lines: cut, date: day, time: '10:00', ...who });
  const lost = await shop({ action: 'slots', slug: b.slug, lines, day, time: '21:00' });
  const n = async () => (await shop({ action: 'board', slug: b.slug, key: b.key })).missed.n, before = await n();
  await shop({ action: 'place', slug: b.slug, lines, date: day, time: '13:00', ...who, miss: [lost.miss] });
  ok('who took another hour in the end is not counted as lost', before === 1 && (await n()) === 0, [lost.miss, before]);
  const full = await ask(undefined);
  ok('a full day is called full', full.why === 'full' && full.others.length === 1, full);
  const faked = await shop({ action: 'place', slug: b.slug, lines, date: o.date, time: '12:00', ...who, by: 'barber-example' });
  ok('a name in the link proves nothing', faked.order?.via === null, faked);
  ok('my orders still work, for both businesses together', (await shop({ action: 'mine', refs: [there.ref, took.ref] })).orders?.length === 2);

  ok('either side can end it, and the offers stop', (await shop({ action: 'partnered', slug: a.slug, key: a.key, id: mine.id, ok: false })).ok === true && (await ask('19:00')).others.length === 0);
  const rest = await Promise.all(['rep_partners', 'rep_misses'].map((x) => fetch(`${url}/rest/v1/${x}?select=*`, { headers: { apikey: pk, Authorization: 'Bearer ' + pk } })));
  ok('tables are closed to the public key', rest.every((r) => r.status >= 400));
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
