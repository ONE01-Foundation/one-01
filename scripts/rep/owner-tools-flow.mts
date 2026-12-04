// Four owner tools together: a cancellation policy (cutoff hours), moving to another person on the team,
// the owner's private note about a customer, and a vacation (whole days blocked at once).
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/owner-tools-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const every = (h: [string, string][]) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, h]));
const wall = (t: number) => ({
  date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(t)),
  time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)),
});
const day = (n: number) => wall(Date.now() + n * 864e5).date;
const who = (n: number) => ({ name: 'לקוח ' + n, phone: '052-000-00' + (70 + n) });
const intl = (n: number) => '97252000' + '00' + (70 + n);
try {
  const c = await rep({ action: 'create', name: 'מספרה דמה לכלים', greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const own = { slug: c.profile.slug, key: c.key }; made.push(own);
  await shop({ action: 'setup', ...own, mode: 'service', shop: {} });
  const [cut, color] = (await shop({ action: 'items', ...own, items: [{ name: 'תספורת', price: 9000, minutes: 30 }, { name: 'צבע', price: 25000, minutes: 60 }] })).items;
  const set = await shop({ action: 'setup', ...own, mode: 'service', shop: { hours: every([['00:00', '24:00']]), step: 30, notice: 0, cutoff: 24, staff: [
    { seat: 1, name: 'Dana', not: [], hours: null },
    { seat: 2, name: 'Yossi', not: [color.id], hours: every([['14:00', '20:00']]) },
  ] } });
  ok('setup with a 24-hour policy', set.ok === true, set);
  ok('the catalog tells customers the policy', (await shop({ action: 'catalog', slug: own.slug })).shop?.cutoff === 24);
  const place = (item: any, date: string, time: string, n: number, seat?: number) => shop({ action: 'place', slug: own.slug, lines: [{ id: item.id }], date, time, ...who(n), seat });
  const yes = (o: any) => shop({ action: 'decide', ...own, id: o.order.id, status: 'confirmed' });

  /* ── the policy ── */
  const soon = wall(Math.ceil((Date.now() + 2 * 36e5) / 18e5) * 18e5); // two hours from now, on a half hour
  const near = await place(cut, soon.date, soon.time, 1, 1);
  ok('a booking two hours ahead', !!near.order, near);
  ok('not answered yet: no lock, the customer can still take it back', (await shop({ action: 'mine', refs: [near.ref] })).orders?.[0]?.lock_at === null);
  const far = await place(cut, day(2), '15:00', 2, 1);
  await yes(near); await yes(far);
  const mine = await shop({ action: 'mine', refs: [near.ref, far.ref] });
  const m1 = mine.orders?.find((o: any) => o.ref === near.ref), m2 = mine.orders?.find((o: any) => o.ref === far.ref);
  ok('mine: until when, from the policy', !!m1?.lock_at && Date.parse(m1.lock_at) < Date.now() && !!m2?.lock_at && Date.parse(m2.lock_at) > Date.now(), mine.orders?.map((o: any) => o.lock_at));
  ok('confirmed and within 24 hours: no cancel by the customer', (await shop({ action: 'cancel', ref: near.ref })).error === 'cutoff');
  ok('...and no move', (await shop({ action: 'times', slug: own.slug, ref: near.ref })).error === 'cutoff');
  let b = await shop({ action: 'board', ...own });
  const code = b.next.find((o: any) => o.id === near.order.id)?.here;
  const h = await shop({ action: 'here', slug: own.slug, code });
  ok('the reminder link says it is locked, "I\'ll come" still works', h.locked === true && h.can === true && (await shop({ action: 'here', slug: own.slug, code, answer: 'cancel' })).error === 'cutoff' && !!(await shop({ action: 'here', slug: own.slug, code, answer: 'yes' })).coming_at, h);
  ok('the business itself can still cancel it', (await shop({ action: 'unbook', ...own, id: near.order.id })).n === 1);

  /* ── another person when moving ── */
  const t1 = await shop({ action: 'times', slug: own.slug, ref: far.ref });
  ok('another time: who does it, and with whom it is now', t1.seat === 1 && t1.was === 1 && t1.who === 'Dana' && t1.staff?.map((s: any) => s.name).join() === 'Dana,Yossi', t1);
  const t2 = await shop({ action: 'times', slug: own.slug, ref: far.ref, seat: 2 });
  const all2 = (t2.days ?? []).flatMap((d: any) => d.slots);
  ok('with Yossi: only his hours', t2.who === 'Yossi' && all2.length > 0 && all2.every((s: string) => s >= '14:00' && s <= '19:30'), t2);
  const mv = await shop({ action: 'move', slug: own.slug, ref: far.ref, date: day(2), time: '15:00', seat: 2 });
  ok('same hour, another person', mv.order?.seat === 2 && mv.order.starts_at === far.order.starts_at && !!mv.order.moved_at && mv.order.moved_from === far.order.starts_at, mv);
  const back = await shop({ action: 'move', slug: own.slug, ref: far.ref, date: day(2), time: '10:00', seat: 1 });
  ok('another hour and back to Dana', back.order?.seat === 1 && back.order.starts_at !== far.order.starts_at, back);
  const col = await place(color, day(3), '10:00', 3);
  ok('color can\'t move to Yossi, who doesn\'t do it', (await shop({ action: 'times', slug: own.slug, ref: col.ref, seat: 2 })).error === 'staff' && (await shop({ action: 'move', slug: own.slug, ref: col.ref, date: day(3), time: '15:00', seat: 2 })).error === 'staff');

  /* ── the owner's note ── */
  ok('a note about a customer', (await shop({ action: 'note', ...own, phone: who(2).phone, note: 'מעדיפה בהיר' })).ok === true);
  b = await shop({ action: 'board', ...own });
  const cs = await shop({ action: 'customers', ...own });
  ok('the board and the customer list show it', b.notes?.[intl(2)] === 'מעדיפה בהיר' && cs.notes?.[intl(2)] === 'מעדיפה בהיר', [b.notes, cs.notes]);
  const theirs = JSON.stringify(await shop({ action: 'mine', refs: [far.ref] })) + JSON.stringify(await shop({ action: 'here', slug: own.slug, code: b.next.find((o: any) => o.id === far.order.id)?.here })) + JSON.stringify(await shop({ action: 'catalog', slug: own.slug }));
  ok('the customer never sees it', !theirs.includes('מעדיפה'));
  ok('a wrong phone is refused, and only with the key', (await shop({ action: 'note', ...own, phone: '123', note: 'x' })).error === 'phone' && (await shop({ action: 'note', slug: own.slug, key: 'nope', phone: who(2).phone, note: 'x' })).error === 'wrong_key');
  await shop({ action: 'note', ...own, phone: who(2).phone, note: '' });
  ok('emptied = gone', !(await shop({ action: 'board', ...own })).notes?.[intl(2)]);

  /* ── a vacation ── */
  const v1 = await shop({ action: 'block', ...own, date: day(5), until: day(7), seat: 2 });
  ok('three days off for Yossi', v1.made === 3 && v1.busy?.length === 0, v1);
  const y = await shop({ action: 'slots', slug: own.slug, lines: [{ id: cut.id }], seat: 2 });
  const d = await shop({ action: 'slots', slug: own.slug, lines: [{ id: cut.id }], seat: 1 });
  ok('Yossi has no times on those days, Dana does', !y.days.some((x: any) => x.date === day(6)) && y.days.some((x: any) => x.date === day(8)) && d.days.some((x: any) => x.date === day(6)));
  const on9 = await place(cut, day(9), '11:00', 4, 1);
  const v2 = await shop({ action: 'block', ...own, date: day(8), until: day(10) });
  ok('everybody off, but a day with an appointment stays open and is named', !!on9.order && v2.made === 5 && v2.busy?.join() === day(9), v2);
  b = await shop({ action: 'board', ...own });
  ok('the days show as vacation blocks', b.next.filter((o: any) => o.kind === 'block' && o.note === 'חופשה').length === 8);
  ok('a wrong range is refused', (await shop({ action: 'block', ...own, date: day(10), until: day(8) })).error === 'time' && (await shop({ action: 'block', ...own, date: day(1), until: day(40) })).error === 'time' && (await shop({ action: 'block', ...own, date: day(-2), until: day(1) })).error === 'time');
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
