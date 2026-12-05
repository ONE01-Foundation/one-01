// Batch 6 together: the waitlist per person (only hours that opened since joining), a deposit through the
// business's own link, customers imported from an old system, and the weekly numbers on the board.
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/batch6-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const every = (h: [string, string][]) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, h]));
const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + n * 864e5));
const who = (n: number) => ({ name: 'לקוח ' + n, phone: '052-000-00' + (70 + n) });
const PAY = 'https://pay.example.com/one-test';
try {
  const c = await rep({ action: 'create', name: 'מספרה דמה לבאץ׳ 6', greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const own = { slug: c.profile.slug, key: c.key }; made.push(own);
  await shop({ action: 'setup', ...own, mode: 'service', shop: {} });
  const [cut, color] = (await shop({ action: 'items', ...own, items: [{ name: 'תספורת', price: 9000, minutes: 30 }, { name: 'צבע', price: 25000, minutes: 60 }] })).items;
  const rules = { hours: every([['09:00', '18:00']]), step: 30, notice: 0, ahead: 21, deposit: 5000, pay: PAY, staff: [
    { seat: 1, name: 'Dana', not: [], hours: null },
    { seat: 2, name: 'Yossi', not: [color.id], hours: every([['14:00', '18:00']]) },
  ] };
  ok('setup with a deposit and a payment link', (await shop({ action: 'setup', ...own, mode: 'service', shop: rules })).ok === true);
  const place = (item: any, date: string, time: string, n: number, seat?: number) => shop({ action: 'place', slug: own.slug, lines: [{ id: item.id }], date, time, ...who(n), seat });

  /* ── the waitlist ── */
  const D = day(3);
  const taken = await place(cut, D, '10:00', 1, 1);
  ok('Dana has 10:00 on that day', !!taken.order && taken.order.seat === 1, taken);
  const w = await shop({ action: 'wait', slug: own.slug, lines: [{ id: cut.id }], date: D, seat: 1, ...who(5) });
  ok('waiting for Dana on that day', w.ok === true && !!w.ref, w);
  ok('waiting for Yossi for color, which he doesn\'t do, is refused', (await shop({ action: 'wait', slug: own.slug, lines: [{ id: color.id }], date: D, seat: 2, ...who(6) })).error === 'staff');
  let b = await shop({ action: 'board', ...own });
  let mine = b.waits?.find((x: any) => x.phone === '972520000075');
  ok('on the board with the person, and nothing opened yet', mine?.seat === 1 && Array.isArray(mine.free) && mine.free.length === 0 && !mine.had?.split(',').includes('10:00') && mine.had?.split(',').includes('10:30'), mine);
  ok('cancelled by the customer', (await shop({ action: 'cancel', ref: taken.ref })).ok === true);
  b = await shop({ action: 'board', ...own });
  mine = b.waits?.find((x: any) => x.phone === '972520000075');
  ok('now exactly the hour that opened is offered', mine?.free?.join() === '10:00', mine?.free);
  ok('the customer can leave the list', (await shop({ action: 'leave', ref: w.ref })).ok === true && !(await shop({ action: 'board', ...own })).waits?.some((x: any) => x.phone === '972520000075'));

  /* ── the deposit ── */
  ok('the catalog says a deposit is asked (not the link)', (await shop({ action: 'catalog', slug: own.slug })).shop?.deposit === 5000 && !JSON.stringify(await shop({ action: 'catalog', slug: own.slug })).includes(PAY));
  const dep = await place(cut, day(4), '11:00', 2);
  ok('a new appointment carries the deposit', dep.order?.deposit === 5000 && dep.order.deposit_said_at === null, dep.order);
  let m = (await shop({ action: 'mine', refs: [dep.ref] })).orders?.[0];
  ok('the customer gets the business\'s own link', m?.pay === PAY && m.deposit === 5000, m);
  ok('"I paid"', (await shop({ action: 'paid', ref: dep.ref })).ok === true);
  ok('...once', (await shop({ action: 'paid', ref: dep.ref })).error === 'late');
  b = await shop({ action: 'board', ...own });
  ok('the owner sees that the customer said so, not that it arrived', !!b.recent.find((o: any) => o.id === dep.order.id)?.deposit_said_at && !b.recent.find((o: any) => o.id === dep.order.id)?.deposit_at);
  ok('only the owner marks it arrived, with the key', (await shop({ action: 'deposit', slug: own.slug, key: 'nope', id: dep.order.id })).error === 'wrong_key' && !!(await shop({ action: 'deposit', ...own, id: dep.order.id })).deposit_at);
  m = (await shop({ action: 'mine', refs: [dep.ref] })).orders?.[0];
  ok('then the link isn\'t offered any more', !!m?.deposit_at && m.pay === null, m);
  ok('a mark taken back', (await shop({ action: 'deposit', ...own, id: dep.order.id, got: false })).deposit_at === null);
  const byPhone = await shop({ action: 'book', ...own, lines: [{ id: cut.id }], date: day(4), time: '12:00', name: 'בטלפון', phone: '0520000099' });
  ok('an appointment the owner made has no deposit to mark', (await shop({ action: 'deposit', ...own, id: byPhone.made?.[0]?.id })).error === 'late');
  await shop({ action: 'setup', ...own, mode: 'service', shop: { ...rules, pay: '' } });
  const nolink = await place(cut, day(4), '13:00', 3);
  ok('no link = no deposit asked', (await shop({ action: 'catalog', slug: own.slug })).shop?.deposit === 0 && nolink.order?.deposit === 0);
  await shop({ action: 'setup', ...own, mode: 'service', shop: { ...rules, pay: 'http://not-https.example.com/x' } });
  ok('a link that isn\'t https is dropped', (await shop({ action: 'board', ...own })).shop?.pay === '');

  /* ── import ── */
  const im = await shop({ action: 'import', ...own, contacts: [
    { name: 'יבוא אחד', phone: '050-111-2233', note: 'מעדיפה בוקר' }, { name: 'בלי טלפון', phone: '12' }, { name: 'יבוא שתיים', phone: '0501112244' }, { name: 'שוב אחד', phone: '0501112233' },
  ] });
  ok('names and phones kept, a bad phone and a repeat left out', im.added === 2 && im.bad === 1 && im.known === 0 && im.notes === 1, im);
  const again = await shop({ action: 'import', ...own, contacts: [{ name: 'שם אחר', phone: '0501112233', note: 'אחרת' }] });
  ok('importing again changes nothing that is there', again.added === 0 && again.known === 1 && again.notes === 0, again);
  const cs = await shop({ action: 'customers', ...own });
  const one = cs.contacts?.find((x: any) => x.phone === '972501112233');
  ok('the customer list has them, the first name and note kept', cs.contacts?.length === 2 && one?.name === 'יבוא אחד' && cs.notes?.['972501112233'] === 'מעדיפה בוקר', cs.contacts);
  ok('only with the key', (await shop({ action: 'import', slug: own.slug, key: 'nope', contacts: [{ name: 'x', phone: '0501112255' }] })).error === 'wrong_key');

  /* ── the week ── */
  const wk = b.weekly ?? (await shop({ action: 'board', ...own })).weekly;
  const today = day(0);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const sunday = new Date(Date.parse(`${today}T12:00:00Z`) - dow * 864e5).toISOString().slice(0, 10);
  ok('the week runs Sunday to Saturday, and last week before it', wk?.now?.from === sunday && wk.last.to < sunday && wk.last.from < wk.last.to, wk);
  ok('a new business: nothing took place last week', wk?.last?.n === 0 && wk.last.sum === 0 && wk.last.fresh === 0 && wk.last.noshow === 0);
  ok('the room left this week is counted from the hours', typeof wk?.now?.free === 'number' && wk.now.free >= 0, wk?.now);
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
