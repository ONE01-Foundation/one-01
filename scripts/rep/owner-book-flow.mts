// Appointments the owner made by phone or in person, once or as a regular, and cancelling from the business side.
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/owner-book-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const barber = async (name: string) => {
  const c = await rep({ action: 'create', name, greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const me = { slug: c.profile.slug, key: c.key }; made.push(me);
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['00:00', '24:00']]])), step: 30, notice: 120 } });
  return { ...me, items: (await shop({ action: 'items', ...me, items: [{ name: 'תספורת גבר', price: 8000, minutes: 30 }] })).items };
};
const plus = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
try {
  const a = await barber('מספרת דמה לתורים בטלפון'), other = await barber('מספרת דמה שכנה');
  const own = { slug: a.slug, key: a.key };
  const lines = [{ id: a.items[0].id }];
  const day = (await shop({ action: 'slots', slug: a.slug, lines })).days[1].date;
  const free = async (t: string, d = day) => ((await shop({ action: 'slots', slug: a.slug, lines })).days.find((x: any) => x.date === d)?.slots ?? []).includes(t);

  const times = await shop({ action: 'book', ...own, lines, date: day });
  ok('without a time: the free times of that day', times.minutes === 30 && times.times.includes('10:00') && times.times.length === 48, times);
  ok('a stranger cannot book', (await shop({ action: 'book', slug: a.slug, key: 'x', lines, date: day, time: '10:00', name: 'א' })).error === 'wrong_key');
  ok('a name is needed, and a phone must be a phone', (await shop({ action: 'book', ...own, lines, date: day, time: '10:00' })).error === 'name' && (await shop({ action: 'book', ...own, lines, date: day, time: '10:00', name: 'א', phone: '123' })).error === 'phone');
  ok('not on a day long gone', (await shop({ action: 'book', ...own, lines, date: plus(day, -5), time: '10:00', name: 'א' })).error === 'time');

  const one = await shop({ action: 'book', ...own, lines, date: day, time: '10:00', name: 'דנה', phone: '052-000-0007' });
  ok('booked by the owner: one, with a reminder link', one.made?.length === 1 && /^\d+\.[0-9a-f]{20}$/.test(one.made[0].here) && one.series === null, one);
  ok('customers can no longer take that hour', !(await free('10:00')));
  ok('and a customer who tries is told it is taken', (await shop({ action: 'place', slug: a.slug, lines, date: day, time: '10:00', name: 'ב', phone: '052-000-0008' })).error === 'taken');
  ok('the owner cannot book it twice either', (await shop({ action: 'book', ...own, lines, date: day, time: '10:00', name: 'ג' })).error === 'taken');
  let b = await shop({ action: 'board', ...own });
  const row = b.next.find((o: any) => o.id === one.made[0].id);
  ok('on the board, confirmed, marked as the owner\'s', row?.status === 'confirmed' && row?.by_owner === true && row?.phone === '972520000007', row);
  ok('never counted as a request through ONE', b.week.n === 0, b.week);

  const here = await shop({ action: 'here', slug: a.slug, code: one.made[0].here });
  ok('the reminder link works, and offers the "next time" box unticked', here.what === 'תספורת גבר' && here.again_ok === false && here.can_again === true, here);
  ok('the customer ticks it from the link', (await shop({ action: 'here', slug: a.slug, code: one.made[0].here, answer: 'again' })).again_ok === true);
  ok('and can untick it', (await shop({ action: 'here', slug: a.slug, code: one.made[0].here, answer: 'noagain' })).again_ok === false);

  const nophone = await shop({ action: 'book', ...own, lines, date: day, time: '11:00', name: 'בלי טלפון' });
  ok('a phone is not required, but then there is nothing to remind', nophone.made?.length === 1 && (await shop({ action: 'here', slug: a.slug, code: nophone.made[0].here })).can_again === false);

  await shop({ action: 'block', ...own, date: plus(day, 14), from: '12:00', to: '12:30' });
  const reg = await shop({ action: 'book', ...own, lines, date: day, time: '12:00', name: 'קבוע', phone: '052-000-0009', every: 2, count: 4 });
  ok('a regular every two weeks: the taken date is skipped, the rest booked together', reg.made?.length === 3 && reg.skipped?.length === 1 && reg.skipped[0].date === plus(day, 14) && reg.skipped[0].why === 'taken' && !!reg.series, reg);
  ok('two weeks apart, the same hour', reg.made.map((m: any) => Math.round((Date.parse(m.starts_at) - Date.parse(reg.made[0].starts_at)) / 864e5)).join() === '0,28,42', reg.made);
  ok('no more than 12 in a row', (await shop({ action: 'book', ...own, lines, date: plus(day, 1), time: '15:00', name: 'הרבה', every: 1, count: 50 })).made?.length === 12);

  ok('another business cannot cancel it', (await shop({ action: 'unbook', ...other, id: one.made[0].id })).error === 'late');
  ok('the business cancels one', (await shop({ action: 'unbook', ...own, id: one.made[0].id })).n === 1);
  ok('the hour is free again', await free('10:00'));
  b = await shop({ action: 'board', ...own });
  ok('the list says the business cancelled it', b.recent.find((o: any) => o.id === one.made[0].id)?.cancelled_by === 'business');
  ok('the link says cancelled, and the customer cannot change it', (await shop({ action: 'here', slug: a.slug, code: one.made[0].here })).status === 'cancelled');

  const cut = await shop({ action: 'unbook', ...own, id: reg.made[1].id, all: true });
  b = await shop({ action: 'board', ...own });
  const left = reg.made.map((m: any) => b.next.find((o: any) => o.id === m.id)?.status ?? b.recent.find((o: any) => o.id === m.id)?.status);
  ok('a regular stops: this one and the ones after it, not the earlier one', cut.n === 2 && b.next.some((o: any) => o.id === reg.made[0].id && o.status === 'confirmed') && !b.next.some((o: any) => o.id === reg.made[1].id || o.id === reg.made[2].id), [cut, left]);
  ok('a customer cancel is still marked as the customer\'s', (await (async () => {
    const p = await shop({ action: 'place', slug: a.slug, lines, date: day, time: '16:00', name: 'ד', phone: '052-000-0006' });
    await shop({ action: 'cancel', ref: p.ref });
    return (await shop({ action: 'board', ...own })).recent.find((o: any) => o.id === p.order.id)?.cancelled_by === 'customer';
  })()));
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
