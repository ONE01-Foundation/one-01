// Batch 7 together: group classes (sessions with places, joining, the last place, cancelling a class), free time
// today and tomorrow on the board, and the month for the accountant.
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/batch7-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const every = (h: [string, string][]) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, h]));
const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + n * 864e5));
const wallAt = (t: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const who = (n: number) => ({ name: 'לקוח ' + n, phone: '052-000-00' + (70 + n) });
try {
  const c = await rep({ action: 'create', name: 'סטודיו דמה לבאץ׳ 7', greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const own = { slug: c.profile.slug, key: c.key }; made.push(own);
  await shop({ action: 'setup', ...own, mode: 'service', shop: {} });
  const items = (await shop({ action: 'items', ...own, items: [{ name: 'תספורת', price: 9000, minutes: 30 }, { name: 'יוגה', price: 5000, minutes: 60, cap: 3, options: [{ name: 'x', min: 1, max: 1, choices: [{ name: 'y', add: 0 }] }] }] })).items;
  const [cut, yoga] = items;
  ok('a class keeps its places and drops choices', yoga?.cap === 3 && yoga.options.length === 0 && cut?.cap === null, items);
  await shop({ action: 'setup', ...own, mode: 'service', shop: { hours: every([['09:00', '18:00']]), step: 30, notice: 0, ahead: 21, staff: [
    { seat: 1, name: 'Dana', not: [], hours: null },
    { seat: 2, name: 'Yossi', not: [yoga.id], hours: null },
  ] } });
  ok('the catalog shows the class with its places', (await shop({ action: 'catalog', slug: own.slug })).items?.find((x: any) => x.id === yoga.id)?.cap === 3);

  /* ── a class isn't a time of its own ── */
  const D = day(3);
  ok('a class can\'t be booked as an appointment', (await shop({ action: 'place', slug: own.slug, lines: [{ id: yoga.id }], date: D, time: '12:00', ...who(9) })).error === 'class');
  ok('...or asked for free times', (await shop({ action: 'slots', slug: own.slug, lines: [{ id: yoga.id }] })).error === 'class');
  ok('...or booked by the owner as one', (await shop({ action: 'book', ...own, lines: [{ id: yoga.id }], date: D, time: '12:00', name: 'x' })).error === 'class');
  ok('an ordinary service can\'t open sessions', (await shop({ action: 'class', ...own, item: cut.id, date: D, time: '10:00' })).error === 'not_class');
  // yoga isn't on Yossi's list for customers, but the owner may still put him in as a substitute, as with an appointment
  const sub = await shop({ action: 'class', ...own, item: yoga.id, date: day(5), time: '10:00', seat: 2 });
  ok('the owner can put in a substitute', sub.made?.[0]?.seat === 2 && sub.series === null, sub);
  const subGone = await shop({ action: 'unclass', ...own, id: sub.made?.[0]?.id });
  ok('...and cancel one session nobody joined', subGone.n === 1 && subGone.people?.length === 0, subGone);
  ok('someone not on the team can\'t teach', (await shop({ action: 'class', ...own, item: yoga.id, date: D, time: '10:00', seat: 7 })).error === 'staff');

  /* ── sessions ── */
  const open = await shop({ action: 'class', ...own, item: yoga.id, date: D, time: '10:00', seat: 1, every: 1, count: 2 });
  ok('two weekly sessions with Dana', open.made?.length === 2 && open.made.every((m: any) => m.seat === 1) && !!open.series, open);
  const [S1, S2] = open.made.map((m: any) => m.id);
  ok('the same hour for Dana can\'t be opened twice', (await shop({ action: 'class', ...own, item: yoga.id, date: D, time: '10:30', seat: 1 })).error === 'taken');
  const s1 = await shop({ action: 'slots', slug: own.slug, lines: [{ id: cut.id }], seat: 1 });
  const s0 = await shop({ action: 'slots', slug: own.slug, lines: [{ id: cut.id }] });
  const on = (r: any) => r.days?.find((x: any) => x.date === D)?.slots ?? [];
  ok('Dana is busy for the class, Yossi still free then', !on(s1).includes('10:00') && !on(s1).includes('10:30') && on(s1).includes('11:00') && on(s0).includes('10:00'), [on(s1).slice(0, 6), on(s0).slice(0, 4)]);
  let cl = await shop({ action: 'classes', slug: own.slug, item: yoga.id });
  ok('customers see the sessions, places left and the person, no names', cl.classes?.length === 2 && cl.classes[0].left === 3 && cl.classes[0].who === 'Dana' && cl.classes[0].price === 5000 && !JSON.stringify(cl).includes('לקוח'), cl);

  /* ── places ── */
  const j = [];
  for (const n of [1, 2, 3]) j.push(await shop({ action: 'join', slug: own.slug, id: S1, ...who(n), again: n === 1 }));
  ok('three people in, each waiting for the business', j.every((x) => x.order?.class_id === S1 && x.order.status === 'new' && x.order.kind === 'booking' && !!x.ref), j.map((x) => x.error ?? x.order?.status));
  ok('the fourth: full', (await shop({ action: 'join', slug: own.slug, id: S1, ...who(4) })).error === 'full');
  cl = await shop({ action: 'classes', slug: own.slug });
  ok('no places left in the first, three in the second', cl.classes?.find((x: any) => x.id === S1)?.left === 0 && cl.classes?.find((x: any) => x.id === S2)?.left === 3);
  ok('one place per phone in a session', (await shop({ action: 'join', slug: own.slug, id: S2, ...who(1) })).order?.class_id === S2 && (await shop({ action: 'join', slug: own.slug, id: S2, ...who(1) })).error === 'already');
  ok('fewer places, not fewer than the people in it', (await shop({ action: 'recap', ...own, id: S2, cap: 2 })).cap === 2);
  const race = await Promise.all([5, 6].map((n) => shop({ action: 'join', slug: own.slug, id: S2, ...who(n) })));
  ok('two at once for the last place: one gets it', race.filter((x) => x.order).length === 1 && race.filter((x) => x.error === 'full').length === 1, race.map((x) => x.error ?? 'in'));
  ok('joining something that isn\'t a session', (await shop({ action: 'join', slug: own.slug, id: 1, ...who(7) })).error === 'gone');

  /* ── a place doesn't move ── */
  ok('the customer can\'t move a place to another hour', (await shop({ action: 'times', slug: own.slug, ref: j[0].ref })).error === 'class');
  let b = await shop({ action: 'board', ...own });
  const p1 = b.next?.find((o: any) => o.id === j[0].order.id);
  ok('the board has the session with its places, and the people pointing at it', b.next?.some((o: any) => o.id === S1 && o.kind === 'class' && o.cap === 3) && p1?.class_id === S1 && !!p1?.here);
  ok('...nor through the reminder link', (await shop({ action: 'here', slug: own.slug, code: p1?.here, answer: 'times' })).error === 'class');
  ok('...nor the owner', (await shop({ action: 'shift', ...own, id: p1?.id, date: D })).error === 'class');
  ok('the link says it is a class', (await shop({ action: 'here', slug: own.slug, code: p1?.here })).class === true);
  ok('the customer cancels, and the place opens', (await shop({ action: 'cancel', ref: j[1].ref })).ok === true && (await shop({ action: 'classes', slug: own.slug })).classes?.find((x: any) => x.id === S1)?.left === 1);
  ok('the business confirms a place', (await shop({ action: 'decide', ...own, id: j[0].order.id, status: 'confirmed' })).ok === true);
  const walk = await shop({ action: 'enroll', ...own, id: S1, name: 'הגיעה בלי טלפון' });
  ok('the owner gives the last place, phone optional', walk.order?.status === 'confirmed' && walk.order.by_owner === true && walk.order.phone === null && !!walk.here, walk);
  ok('...and then it is full for the owner too', (await shop({ action: 'enroll', ...own, id: S1, name: 'עוד אחת' })).error === 'full');
  ok('a wrong phone is refused', (await shop({ action: 'enroll', ...own, id: S2, name: 'x', phone: '12' })).error === 'phone');
  ok('not fewer places than people', (await shop({ action: 'recap', ...own, id: S1, cap: 2 })).error === 'cap_low' && (await shop({ action: 'recap', ...own, id: S1, cap: 5 })).cap === 5);
  ok('more places, more room', (await shop({ action: 'classes', slug: own.slug })).classes?.find((x: any) => x.id === S1)?.left === 2);
  ok('the customer\'s own list knows it is a class', (await shop({ action: 'mine', refs: [j[0].ref] })).orders?.[0]?.class_id === S1);

  /* ── free time today and tomorrow ── */
  const T = day(1);
  await shop({ action: 'book', ...own, lines: [{ id: cut.id }], date: T, time: '12:00', name: 'מחר', seat: 1 });
  const S3 = (await shop({ action: 'class', ...own, item: yoga.id, date: T, time: '15:00', seat: 1 })).made?.[0]?.id;
  b = await shop({ action: 'board', ...own });
  const dana = (b.gaps ?? []).filter((g: any) => g.date === T && g.seat === 1).map((g: any) => `${g.from}-${g.to}`).join();
  ok('Dana tomorrow: the hours around the appointment and the class', dana === '09:00-12:00,12:30-15:00,16:00-18:00', b.gaps);
  ok('Yossi tomorrow: the whole day', (b.gaps ?? []).some((g: any) => g.date === T && g.seat === 2 && g.from === '09:00' && g.to === '18:00' && g.minutes === 540 && Array.isArray(g.who)));
  ok('only today and tomorrow, at least the shortest service', (b.gaps ?? []).every((g: any) => [day(0), T].includes(g.date) && g.minutes >= 30));

  /* ── the calendar: a class is one event with its people ── */
  const ics = (await (await fetch(b.cal)).text()).replace(/\r\n /g, '');
  const ev = ics.split('BEGIN:VEVENT').slice(1);
  ok('one event per session, with the names inside, not one each', ev.filter((e) => e.includes('SUMMARY:שיעור: יוגה')).length === 3 && !ev.some((e) => /SUMMARY:[^\r\n]*לקוח 1/.test(e)) && ev.some((e) => /SUMMARY:שיעור: יוגה\\, 3 מתוך 5/.test(e) && e.includes('לקוח 1') && e.includes('הגיעה בלי טלפון')), ev.map((e) => e.match(/SUMMARY:[^\r\n]*/)?.[0]));

  /* ── the month ── */
  const a = wallAt(Date.now() - 3 * 36e5), z = wallAt(Date.now() - 4 * 36e5);
  const past1 = await shop({ action: 'book', ...own, lines: [{ id: cut.id }], date: a.date, time: a.time, name: 'עבר אחד', phone: '0520000081', seat: 1 });
  const past2 = await shop({ action: 'book', ...own, lines: [{ id: cut.id }], date: z.date, time: z.time, name: 'עבר שתיים', phone: '0520000082', seat: 2 });
  ok('two that already passed, booked by the owner', !!past1.made?.[0] && !!past2.made?.[0], [past1, past2]);
  ok('one of them didn\'t come', (await shop({ action: 'decide', ...own, id: past2.made?.[0]?.id, status: 'noshow' })).ok === true);
  await shop({ action: 'card', ...own, phone: '0520000083', name: 'כרטיסייה', items: [cut.id], total: 10, price: 80000 });
  const M = a.date.slice(0, 7);
  const mo = await shop({ action: 'month', ...own, month: M });
  const r1 = mo.rows?.find((r: any) => r.id === past1.made?.[0]?.id);
  const r2 = mo.rows?.find((r: any) => r.id === past2.made?.[0]?.id);
  ok('what took place, from the calendar and the price list', r1?.came === true && r1.total === 9000 && r1.what === 'תספורת' && r1.who === 'Dana' && r1.by_owner === true && r1.date === a.date && r1.time === a.time, r1);
  ok('"didn\'t come" stays in, marked', z.date.slice(0, 7) !== M || (r2?.came === false && r2.who === 'Yossi'), r2);
  ok('nothing that hasn\'t happened yet, and nothing cancelled', !mo.rows?.some((r: any) => r.date > day(0) || r.name === 'לקוח 2'), mo.rows?.map((r: any) => r.name));
  ok('the card sold this month is listed', mo.cards?.length === 1 && mo.cards[0].price === 80000 && mo.cards[0].total === 10, mo.cards);
  ok('a month that doesn\'t exist', (await shop({ action: 'month', ...own, month: '2026-13' })).error === 'time');
  ok('only with the key', (await shop({ action: 'month', slug: own.slug, key: 'nope', month: M })).error === 'wrong_key');

  /* ── the business cancels a class ── */
  const gone = await shop({ action: 'unclass', ...own, id: S1, all: true });
  ok('this session and the next one in the series, with everybody who had a place', gone.n === 2 && gone.people?.length === 5 && gone.people.some((x: any) => x.name === 'לקוח 1' && x.phone === '972520000071'), gone);
  ok('a cancelled class can\'t be cancelled again', (await shop({ action: 'unclass', ...own, id: S1 })).error === 'late');
  cl = await shop({ action: 'classes', slug: own.slug });
  ok('customers see only the session left', cl.classes?.length === 1 && cl.classes[0].id === S3, cl.classes);
  ok('the customer sees the business cancelled', (await shop({ action: 'mine', refs: [j[0].ref] })).orders?.[0]?.status === 'cancelled');
  ok('a place in a cancelled session can\'t be taken', (await shop({ action: 'enroll', ...own, id: S2, name: 'מאוחר' })).error === 'gone');
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
