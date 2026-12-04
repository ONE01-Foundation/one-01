// Another time for the same appointment: the customer (from this browser, or from the reminder link) and the owner.
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/move-flow.mts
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
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['08:00', '20:00']]])), step: 30, notice: 120 } });
  return { ...me, items: (await shop({ action: 'items', ...me, items: [{ name: 'צבע', price: 20000, minutes: 60 }] })).items };
};
const hhmm = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
try {
  const a = await barber('מספרה דמה להזזת תורים'), other = await barber('מספרה דמה אחרת');
  const own = { slug: a.slug, key: a.key };
  const lines = [{ id: a.items[0].id }];
  const day = (await shop({ action: 'slots', slug: a.slug, lines })).days[1].date;
  const free = async (t: string) => ((await shop({ action: 'slots', slug: a.slug, lines })).days.find((x: any) => x.date === day)?.slots ?? []).includes(t);
  const place = (time: string, phone: string) => shop({ action: 'place', slug: a.slug, lines, date: day, time, name: 'לקוח', phone });

  const first = await place('10:00', '052-000-0021');
  const ref = first.ref;
  ok('a customer booked 10:00-11:00', !!ref && first.order.status === 'new');
  ok('09:30 is not free while it is there', !(await free('09:30')));
  const t = await shop({ action: 'times', slug: a.slug, ref });
  const mine = t.days?.find((x: any) => x.date === day)?.slots ?? [];
  ok('its own times: its own hour does not count as taken, so it can shift by half an hour', t.minutes === 60 && mine.includes('10:00') && mine.includes('10:30'), t);
  const moved = await shop({ action: 'move', slug: a.slug, ref, date: day, time: '10:30' });
  ok('moved to 10:30, over part of its own old hour', hhmm(moved.order?.starts_at) === '10:30' && hhmm(moved.order?.ends_at) === '11:30' && moved.order.status === 'new', moved);
  ok('it says where it was and that the customer moved it', hhmm(moved.order.moved_from) === '10:00' && !!moved.order.moved_at);
  ok('the old hour is free again (09:30 fits now)', await free('09:30'));
  ok('and the new one is not', !(await free('11:00')));

  await place('13:00', '052-000-0022');
  ok('not onto somebody else', (await shop({ action: 'move', slug: a.slug, ref, date: day, time: '13:00' })).error === 'taken');
  ok('not outside the hours', (await shop({ action: 'move', slug: a.slug, ref, date: day, time: '20:00' })).error === 'taken');
  ok('not with a wrong ref', (await shop({ action: 'move', slug: a.slug, ref: 'x'.repeat(40), date: day, time: '15:00' })).error === 'late');
  ok('not through another business', (await shop({ action: 'times', slug: other.slug, ref })).error === 'late');

  let b = await shop({ action: 'board', ...own });
  const row = b.next.find((o: any) => o.id === first.order.id);
  ok('the owner sees it moved, from where, still waiting for approval', row?.status === 'new' && !!row.moved_at && hhmm(row.moved_from) === '10:00' && hhmm(row.starts_at) === '10:30', row);

  await shop({ action: 'decide', ...own, id: first.order.id, status: 'confirmed' });
  b = await shop({ action: 'board', ...own });
  const here = b.next.find((o: any) => o.id === first.order.id).here;
  await shop({ action: 'here', slug: a.slug, code: here, answer: 'yes' });
  const ht = await shop({ action: 'here', slug: a.slug, code: here, answer: 'times' });
  ok('the reminder link offers times too', (ht.days?.find((x: any) => x.date === day)?.slots ?? []).includes('15:00'), ht);
  const hm = await shop({ action: 'here', slug: a.slug, code: here, answer: 'move', date: day, time: '15:00' });
  ok('moved from the link: confirmed stays confirmed, "I\'ll come" was for the old hour', hhmm(hm.starts_at) === '15:00' && hm.status === 'confirmed' && hm.coming_at === null && hm.can === true, hm);

  const ot = await shop({ action: 'shift', ...own, id: first.order.id, date: day });
  ok('the owner sees free times of a day for it, its own hour included', ot.minutes === 60 && ot.times.includes('15:00') && !ot.times.includes('13:00'), ot);
  ok('the owner cannot move it onto another appointment', (await shop({ action: 'shift', ...own, id: first.order.id, date: day, time: '12:30' })).error === 'taken');
  ok('another business cannot move it', (await shop({ action: 'shift', ...other, id: first.order.id, date: day, time: '16:00' })).error === 'late');
  const om = await shop({ action: 'shift', ...own, id: first.order.id, date: day, time: '20:00' });
  ok('the owner may write an hour outside the hours; it is not "the customer moved it"', hhmm(om.order?.starts_at) === '20:00' && om.order.moved_at === null && hhmm(om.order.moved_from) === '15:00', om);
  const same = await shop({ action: 'shift', ...own, id: first.order.id, date: day, time: '20:00' });
  ok('the same time changes nothing', hhmm(same.order?.starts_at) === '20:00' && hhmm(same.order.moved_from) === '15:00');

  await shop({ action: 'cancel', ref });
  ok('a cancelled appointment cannot move', (await shop({ action: 'times', slug: a.slug, ref })).error === 'late' && (await shop({ action: 'shift', ...own, id: first.order.id, date: day, time: '16:00' })).error === 'late');
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
