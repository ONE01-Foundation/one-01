// After the visit: asking everybody served for a review (once per phone), and the customer list.
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/review-customers-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const HOURS = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['08:00', '20:00']]]));
const barber = async (name: string) => {
  const c = await rep({ action: 'create', name, greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const me = { slug: c.profile.slug, key: c.key }; made.push(me);
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: HOURS, step: 30, notice: 120 } });
  return { ...me, items: (await shop({ action: 'items', ...me, items: [{ name: 'צבע', price: 20000, minutes: 60 }] })).items };
};
// a wall time in Israel, some hours from now
const at = (hours: number) => {
  const d = new Date(Date.now() + hours * 3600_000);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return { date, time };
};
try {
  const a = await barber('מספרה דמה לביקורות'), other = await barber('מספרה דמה אחרת');
  const own = { slug: a.slug, key: a.key };
  const lines = [{ id: a.items[0].id }];
  const book = async (hours: number, name: string, phone: string) => {
    const r = await shop({ action: 'book', ...own, lines, ...at(hours), name, phone });
    if (!r.made?.[0]) throw new Error('book ' + JSON.stringify(r));
    return r.made[0].id as number;
  };
  const A1 = await book(-5, 'אורית', '052-000-0031');
  const A2 = await book(-3, 'אורית', '052-000-0031');
  const B = await book(-7, 'בני', '052-000-0032');
  const D = await book(-9, 'דנה', '052-000-0033');
  const E = await book(-11, 'עדי', '052-000-0034');
  const C = await book(48, 'כרמל', '052-000-0035');
  const F = await book(72, 'פז', '052-000-0036');
  for (const id of [A1, A2, D]) await shop({ action: 'decide', ...own, id, status: 'done' });
  await shop({ action: 'decide', ...own, id: E, status: 'noshow' });
  await shop({ action: 'unbook', ...own, id: F });

  let b = await shop({ action: 'board', ...own });
  const ask = b.reviews?.ask ?? [];
  const phones = ask.map((x: any) => x.phone);
  ok('served people are offered, once per phone, newest visit', phones.filter((p: string) => p === '972520000031').length === 1 && ask.find((x: any) => x.phone === '972520000031')?.id === A2, b.reviews);
  ok('marked "came" counts', phones.includes('972520000033'));
  ok('an unmarked appointment counts only a day and a half later', !phones.includes('972520000032'));
  ok('not a no-show, not a future or cancelled one', !phones.includes('972520000034') && !phones.includes('972520000035') && !phones.includes('972520000036'));
  ok('it says what was done', ask.find((x: any) => x.id === A2)?.what === 'צבע' && b.reviews.sent === 0);

  ok('another business cannot mark it', (await shop({ action: 'review', ...other, id: A2 })).error === 'late');
  ok('opened in WhatsApp', (await shop({ action: 'review', ...own, id: A2 })).ok === true);
  ok('not twice', (await shop({ action: 'review', ...own, id: A2 })).error === 'late');
  ok('skipped', (await shop({ action: 'review', ...own, id: D, skip: true })).ok === true);
  b = await shop({ action: 'board', ...own });
  const left = (b.reviews?.ask ?? []).map((x: any) => x.phone);
  ok('neither is offered again, and the earlier visit of the same phone is not offered either', !left.includes('972520000031') && !left.includes('972520000033'), b.reviews);
  ok('only what was opened is counted as sent', b.reviews.sent === 1, b.reviews);

  await shop({ action: 'setup', ...own, mode: 'service', shop: { ...b.shop, review: 'https://g.page/r/demo-review/review' } });
  ok('the review link is kept', (await shop({ action: 'board', ...own })).shop.review === 'https://g.page/r/demo-review/review');
  for (const bad of ['javascript:alert(1)', 'http://example.com/review', 'https://a b']) {
    await shop({ action: 'setup', ...own, mode: 'service', shop: { ...b.shop, review: bad } });
    ok('not kept: ' + bad, (await shop({ action: 'board', ...own })).shop.review === '');
  }

  const cs = await shop({ action: 'customers', ...own });
  const by = (ph: string) => cs.customers?.find((x: any) => x.phone === ph);
  ok('one line per phone', cs.customers?.length === 6, cs);
  ok('two visits, what was paid then, the newest name', by('972520000031')?.visits === 2 && by('972520000031').spent === 40000 && by('972520000031').history.length === 2, by('972520000031'));
  ok('an unmarked appointment that started counts as a visit', by('972520000032')?.visits === 1);
  ok('a no-show is counted and is not a visit', by('972520000034')?.noshow === 1 && by('972520000034').visits === 0 && by('972520000034').spent === 0);
  ok('what is next', !!by('972520000035')?.next && by('972520000035').visits === 0 && by('972520000035').last === null);
  ok('a cancelled one', by('972520000036')?.cancelled === 1 && by('972520000036').next === null);
  ok('who comes next is first', cs.customers?.[0]?.phone === '972520000035', cs.customers?.map((x: any) => x.phone));
  ok('another business key does not open it', (await shop({ action: 'customers', slug: a.slug, key: other.key })).error === 'wrong_key');
  ok('another business sees only its own', (await shop({ action: 'customers', ...other })).customers?.length === 0);
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
