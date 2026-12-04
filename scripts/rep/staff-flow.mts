// A team ("אצל מי"): each person's hours and services, "anybody", a person by name, moves that keep the person,
// the owner handing an appointment to someone else, one person's time off, a calendar per person, and leaving the team.
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/staff-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const every = (h: [string, string][]) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, h]));
const business = async (name: string, rules: object) => {
  const c = await rep({ action: 'create', name, greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const me = { slug: c.profile.slug, key: c.key }; made.push(me);
  await shop({ action: 'setup', ...me, mode: 'service', shop: {} }); // services first, so the items get a length
  const items =(await shop({ action: 'items', ...me, items: [{ name: 'תספורת', price: 9000, minutes: 30 }, { name: 'צבע', price: 25000, minutes: 60 }] })).items;
  const set = await shop({ action: 'setup', ...me, mode: 'service', shop: typeof rules === 'function' ? (rules as (i: any[]) => object)(items) : rules });
  if (!set.ok) throw new Error('setup ' + JSON.stringify(set));
  return { ...me, items };
};
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + 864e5)); // tomorrow
const slotsOf = (r: any) => r.days?.find((d: any) => d.date === day)?.slots ?? [];
try {
  const a = await business('מספרה דמה לצוות', (items: any[]) => ({ hours: every([['08:00', '20:00']]), step: 30, notice: 120, staff: [
    { seat: 1, name: 'Dana', not: [], hours: null },
    { seat: 2, name: 'Yossi', not: [items[1].id], hours: every([['14:00', '20:00']]) },
  ] }));
  const own = { slug: a.slug, key: a.key };
  const [cut, color] = a.items;
  const who = (n: number) => ({ name: 'לקוח ' + n, phone: '052-000-00' + (60 + n) });
  const place = (item: any, time: string, n: number, seat?: number) => shop({ action: 'place', slug: a.slug, lines: [{ id: item.id }], date: day, time, ...who(n), seat });

  const cat = await shop({ action: 'catalog', slug: a.slug });
  ok('the catalog shows the names and what each one does, not their hours', cat.staff?.length === 2 && cat.staff[1].name === 'Yossi' && cat.staff[1].not.includes(color.id) && !('hours' in cat.staff[0]), cat.staff);
  ok('color only with Dana: with Yossi nobody, with anybody Dana\'s times', (await shop({ action: 'slots', slug: a.slug, lines: [{ id: color.id }], seat: 2 })).nobody === true && slotsOf(await shop({ action: 'slots', slug: a.slug, lines: [{ id: color.id }] }))[0] === '08:00');
  const yossi = slotsOf(await shop({ action: 'slots', slug: a.slug, lines: [{ id: cut.id }], seat: 2 }));
  ok('Yossi\'s own hours', yossi[0] === '14:00' && yossi.at(-1) === '19:30', yossi);

  const p1 = await place(cut, '09:00', 1);
  ok('anybody at 09:00: only Dana works then', p1.order?.seat === 1, p1);
  const p2 = await place(cut, '14:00', 2);
  ok('anybody at 14:00: the one with less booked that day (Yossi)', p2.order?.seat === 2, p2);
  const p3 = await place(cut, '15:00', 3, 1);
  ok('by name: Dana', p3.order?.seat === 1, p3);
  ok('Yossi doesn\'t do color', (await place(color, '15:00', 4, 2)).error === 'staff');
  ok('Yossi isn\'t there at 10:00', (await place(cut, '10:00', 4, 2)).error === 'taken');
  ok('a chair that isn\'t on the team', (await place(cut, '16:00', 4, 7)).error === 'staff');
  const any = slotsOf(await shop({ action: 'slots', slug: a.slug, lines: [{ id: cut.id }] }));
  ok('anybody: 14:00 still free (Dana), 09:00 not', any.includes('14:00') && !any.includes('09:00'), any);

  let b = await shop({ action: 'board', ...own });
  const code = (id: number) => b.next.find((o: any) => o.id === id)?.here;
  const h = await shop({ action: 'here', slug: a.slug, code: code(p2.order.id) });
  ok('the reminder link says with whom', h.who === 'Yossi' && !('phone' in h), h);
  const t = await shop({ action: 'here', slug: a.slug, code: code(p2.order.id), answer: 'times' });
  ok('another time: only Yossi\'s times', t.who === 'Yossi' && slotsOf(t)[0] === '14:00' && !slotsOf(t).includes('09:30'), t);
  const mv = await shop({ action: 'here', slug: a.slug, code: code(p2.order.id), answer: 'move', date: day, time: '16:00' });
  b = await shop({ action: 'board', ...own });
  const moved = b.next.find((o: any) => o.id === p2.order.id);
  ok('the customer\'s move keeps the person', mv.who === 'Yossi' && moved.seat === 2 && moved.moved_from === p2.order.starts_at, moved);

  const hand = await shop({ action: 'shift', ...own, id: p3.order.id, date: day, time: '15:00', seat: 2 });
  ok('the owner hands Dana\'s 15:00 to Yossi: same hour, not a move', hand.order?.seat === 2 && hand.order.starts_at === p3.order.starts_at && !hand.order.moved_from, hand);
  ok('the owner may book a person outside their hours', (await shop({ action: 'book', ...own, lines: [{ id: cut.id }], date: day, time: '10:00', name: 'בטלפון', seat: 2 })).made?.[0]?.seat === 2);
  ok('the owner\'s times for one person', (await shop({ action: 'book', ...own, lines: [{ id: cut.id }], date: day, seat: 2 })).times?.[0] === '14:00');

  ok('time off for Dana only', (await shop({ action: 'block', ...own, date: day, from: '18:00', to: '19:00', seat: 1 })).made === 1);
  ok('Dana is off at 18:00, Yossi isn\'t', !slotsOf(await shop({ action: 'slots', slug: a.slug, lines: [{ id: cut.id }], seat: 1 })).includes('18:00') && slotsOf(await shop({ action: 'slots', slug: a.slug, lines: [{ id: cut.id }], seat: 2 })).includes('18:00'));

  b = await shop({ action: 'board', ...own });
  ok('a calendar link for each person', b.cals?.length === 2 && b.cals[1].name === 'Yossi' && b.cals[0].url !== b.cals[1].url && b.cals[1].url.endsWith('.2'), b.cals);
  const ics = async (u: string) => { const r = await fetch(u); return { s: r.status, text: await r.text() }; };
  const yc = await ics(b.cals[1].url), all = await ics(b.cal);
  const flat = (s: string) => s.replace(/\r\n /g, '');
  ok('Yossi\'s calendar: only his appointments', yc.s === 200 && (flat(yc.text).match(/BEGIN:VEVENT/g) ?? []).length === 3 && !flat(yc.text).includes('לקוח 1') && flat(yc.text).includes('לקוח 3'), flat(yc.text).slice(0, 400));
  ok('the whole calendar says with whom', all.s === 200 && flat(all.text).includes('(אצל Yossi)') && flat(all.text).includes('(אצל Dana)'));
  ok('one person\'s link does not open another\'s', (await ics(b.cals[1].url.replace(/\.2$/, '.1'))).s === 403);

  const left = { hours: every([['08:00', '20:00']]), step: 30, notice: 120, staff: [{ seat: 1, name: 'Dana', not: [], hours: null }] };
  ok('Yossi can\'t leave with appointments ahead', (await shop({ action: 'setup', ...own, mode: 'service', shop: left })).error === 'staff_busy');
  for (const o of b.next.filter((x: any) => x.kind === 'booking' && x.seat === 2)) await shop({ action: 'unbook', ...own, id: o.id });
  ok('after they are cancelled, he can', (await shop({ action: 'setup', ...own, mode: 'service', shop: left })).ok === true);
  b = await shop({ action: 'board', ...own });
  ok('one person left, with Dana\'s time off kept', b.shop.staff.length === 1 && b.shop.seats === 1 && b.cals.length === 1 && b.next.some((o: any) => o.kind === 'block' && o.seat === 1));

  const plain = await business('מספרה דמה בלי צוות', { hours: every([['08:00', '20:00']]), step: 30, notice: 120, seats: 2 });
  const pp = (n: number) => shop({ action: 'place', slug: plain.slug, lines: [{ id: plain.items[0].id }], date: day, time: '11:00', ...who(n) });
  const [x1, x2, x3] = [await pp(7), await pp(8), await pp(9)];
  ok('no team: two chairs, as before', x1.order?.seat === 1 && x2.order?.seat === 2 && x3.error === 'taken' && (await shop({ action: 'catalog', slug: plain.slug })).staff?.length === 0, [x1.order?.seat, x2.order?.seat, x3]);
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
