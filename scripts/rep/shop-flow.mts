// Catalog, appointments and orders against the deployed functions, with two
// invented businesses. Cleans up after itself.
// node --experimental-strip-types scripts/rep/shop-flow.mts [--no-ai]
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0], pk = src.match(/sb_publishable_[A-Za-z0-9_-]+/)![0];
const call = (fn: string) => async (body: any) => {
  const t = Date.now();
  const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: pk, Authorization: 'Bearer ' + pk }, body: JSON.stringify(body) });
  return { s: r.status, ms: Date.now() - t, ...(await r.json().catch(() => ({}))) } as any;
};
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 500)));
const make = async (name: string, facts: any[], status = 'live') => { const c = await rep({ action: 'create', name, tagline: 'עסק מומצא לבדיקה', greeting: 'היי', phone: '0500000000', facts, suggestions: [], status, authorized: true }); made.push({ slug: c.profile.slug, key: c.key }); return made.at(-1)!; };
const AI = !process.argv.includes('--no-ai'); // prices, times and orders don't need it
const made: { slug: string; key: string }[] = [];
const week = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['00:00', '24:00']]])); // always open, so the test runs at any hour
const who = { name: 'דנה', phone: '052-000-0000' };

try {
  /* ── appointments ── */
  const b = await make('מספרת דמה', [{ topic: 'חניה', text: 'יש חניה בחינם.', tier: 'open' }]);
  ok('nothing is sold before the owner turns it on', (await shop({ action: 'catalog', slug: b.slug })).mode === null && (await shop({ action: 'slots', slug: b.slug, lines: [] })).error === 'inactive');
  await shop({ action: 'setup', ...b, mode: 'service', shop: { hours: week, step: 30, notice: 0, seats: 1 } });
  const its = (await shop({ action: 'items', ...b, items: [{ name: 'תספורת', price: 9000, minutes: 30, section: 'שיער' }, { name: 'תספורת וזקן', price: 12000, minutes: 45, section: 'שיער' }, { name: 'סודי', price: 100, state: 'off' }] })).items;
  ok('services saved, the hidden one is not shown', its.length === 3 && (await shop({ action: 'catalog', slug: b.slug })).items.length === 2, its);
  ok('a stranger cannot edit', (await shop({ action: 'item', slug: b.slug, key: 'x', item: { name: 'פריצה', price: 1 } })).error === 'wrong_key');
  const [cut, both] = [its[0].id, its[1].id];

  const s = await rep({ action: 'say', slug: b.slug, text: 'אני רוצה לקבוע תספורת וזקן מחר ב-5' });
  if (AI) ok(`chat understands (${s.ms}ms): "${s.reply}"`, s.want?.items[0]?.id === both && s.want.time === '17:00' && s.offer === null && s.priced?.[0]?.price === 12000, s);
  const day = s.want?.day ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + 86400000));
  const slots = await shop({ action: 'slots', slug: b.slug, lines: [{ id: both }] });
  ok('real free times, with the real length', slots.minutes === 45 && slots.days.find((d: any) => d.date === day)?.slots.includes('17:00'), slots.days?.[0]);
  ok('details are required', (await shop({ action: 'place', slug: b.slug, lines: [{ id: both }], date: day, time: '17:00', name: 'דנה', phone: '123' })).error === 'phone');
  const race = await Promise.all([0, 1, 2].map((i) => shop({ action: 'place', slug: b.slug, token: i === 0 ? s.token : undefined, lines: [{ id: both, price: 1 }], date: day, time: '17:00', ...who })));
  ok('three people, one chair, same second: exactly one gets it', race.filter((x) => x.ref).length === 1 && race.filter((x) => x.error === 'taken').length === 2, race);
  const won = race.find((x) => x.ref)!;
  ok('the price is the catalog\'s, not the one the browser sent', won.order.total === 12000 && won.order.status === 'new');
  ok('what touches the taken time is gone; the rest is there', await (async () => { const d = (await shop({ action: 'slots', slug: b.slug, lines: [{ id: cut }] })).days.find((x: any) => x.date === day).slots; return !d.includes('17:00') && !d.includes('17:30') && d.includes('16:30') && d.includes('18:00'); })());
  const board = await shop({ action: 'board', ...b });
  ok('the owner sees it with name and phone', board.next.some((o: any) => o.name === 'דנה' && o.phone === '972520000000' && o.lines[0].name === 'תספורת וזקן'), board.next);
  await shop({ action: 'decide', ...b, id: won.order.id, status: 'confirmed', reply: 'נתראה' });
  const mine = await shop({ action: 'mine', refs: [won.ref] });
  ok('the customer sees the approval', mine.orders[0].status === 'confirmed' && mine.orders[0].reply === 'נתראה' && mine.orders[0].business === 'מספרת דמה', mine);
  ok('nobody else sees it', (await shop({ action: 'mine', refs: ['0'.repeat(40)] })).orders.length === 0);
  const cal = await fetch(board.cal), file = await cal.text();
  ok('the calendar link works, and only with its secret', cal.headers.get('content-type')!.startsWith('text/calendar') && file.includes('BEGIN:VEVENT') && (await fetch(board.cal.slice(0, -2) + 'zz')).status === 403, file.slice(0, 200));
  ok('the owner blocks an hour', (await shop({ action: 'block', ...b, date: day, from: '10:00', to: '11:00', note: 'הפסקה' })).made === 1 && !(await shop({ action: 'slots', slug: b.slug, lines: [{ id: cut }] })).days.find((x: any) => x.date === day).slots.includes('10:30'));
  ok('cancelling frees the time', (await shop({ action: 'cancel', ref: won.ref })).ok === true && (await shop({ action: 'slots', slug: b.slug, lines: [{ id: cut }] })).days.find((x: any) => x.date === day).slots.includes('17:00'));
  ok('a cancelled request cannot be approved', (await shop({ action: 'decide', ...b, id: won.order.id, status: 'confirmed' })).error === 'late');

  /* ── a full day, and the week in numbers ── */
  ok('a live business shows its WhatsApp, to prove the number without an SMS', mine.orders[0].business_phone === '972500000000', mine.orders[0]);
  const w1 = await shop({ action: 'wait', slug: b.slug, lines: [{ id: both }], date: day, ...who }), w2 = await shop({ action: 'wait', slug: b.slug, lines: [{ id: cut }], date: day, name: 'נועם', phone: '0530000000' });
  ok('waiting needs a real day and a phone', (await shop({ action: 'wait', slug: b.slug, lines: [{ id: cut }], date: '2020-01-01', ...who })).error === 'time' && (await shop({ action: 'wait', slug: b.slug, lines: [{ id: cut }], date: day, name: 'x', phone: '1' })).error === 'phone');
  const full = await shop({ action: 'board', ...b });
  ok('the owner sees who waits, next to the hour that opened', full.waits.length === 2 && full.waits[0].what === 'תספורת וזקן' && full.recent.some((o: any) => o.status === 'cancelled' && o.starts_at), full.waits);
  await shop({ action: 'leave', ref: w1.ref }); await shop({ action: 'unwait', ...b, id: full.waits.find((x: any) => x.name === 'נועם').id });
  ok('both sides can take a name off the list', !!w2.ref && (await shop({ action: 'board', ...b })).waits.length === 0);
  const again = await shop({ action: 'place', slug: b.slug, lines: [{ id: cut }], date: day, time: '12:00', ...who });
  ok('a cancelled request is not counted in the week', (await shop({ action: 'board', ...b })).week.n === 1 && (await shop({ action: 'board', ...b })).week.sum === 9000 && !!again.ref);

  /* ── an order ── */
  const p = await make('פיצריית דמה', [{ topic: 'כשרות', text: 'כשר.', tier: 'open' }]);
  await shop({ action: 'setup', ...p, mode: 'shop', shop: { hours: week, notice: 0, delivery: true, pickup: true, fee: 1500, min: 5000 } });
  const size = { name: 'גודל', min: 1, max: 1, choices: [{ name: 'אישית', add: 0 }, { name: 'משפחתית', add: 2000 }] };
  const [pizza, cola] = (await shop({ action: 'items', ...p, items: [{ name: 'מרגריטה', price: 3900, section: 'פיצות', options: [size] }, { name: 'קולה', price: 1200, section: 'שתייה' }] })).items;
  const t = AI ? await rep({ action: 'say', slug: p.slug, text: 'תזמינו לי 2 מרגריטות משפחתיות וקולה' }) : {};
  if (AI) ok(`chat builds the basket: "${t.reply}"`, t.want?.items.length === 2 && t.want.items.find((x: any) => x.id === pizza.id)?.qty === 2, t);
  const price = AI ? await rep({ action: 'say', slug: p.slug, token: t.token, text: 'כמה עולה קולה?' }) : {};
  if (AI) ok(`a price question stays a question: "${price.reply}"`, !price.want && price.reply.includes('12'), price);
  ok('delivery under the minimum is refused', (await shop({ action: 'place', slug: p.slug, lines: [{ id: cola.id, qty: 1 }], how: 'delivery', address: 'הדוגמה 1', ...who })).error === 'min');
  ok('a missing size is refused', (await shop({ action: 'place', slug: p.slug, lines: [{ id: pizza.id, qty: 1 }], how: 'pickup', ...who })).error === 'options');
  const o = await shop({ action: 'place', slug: p.slug, lines: [{ id: pizza.id, qty: 2, picks: [[1]] }, { id: cola.id, qty: 1 }], how: 'delivery', address: 'הדוגמה 1, חיפה', ...who, note: 'בלי פעמון' });
  ok('order: 2×59 + 12 + 15 delivery = 145', o.order?.total === 14500 && o.order.lines.length === 3 && o.order.status === 'new', o);
  await shop({ action: 'item', ...p, item: { ...cola, price: 9900, state: 'out' } });
  ok('raising a price later does not change an old order; sold out stops new ones', (await shop({ action: 'mine', refs: [o.ref] })).orders[0].total === 14500 && (await shop({ action: 'place', slug: p.slug, lines: [{ id: cola.id, qty: 1 }], how: 'pickup', ...who })).error === 'item_out');
  await shop({ action: 'setup', ...p, mode: 'shop', shop: { hours: {}, pickup: true } });
  const wk = (await shop({ action: 'board', ...p })).week;
  ok('no opening hours, so nothing is called "while closed"', wk.n === 1 && wk.sum === 14500 && wk.closed === 0, wk);
  ok('closed means closed', (await shop({ action: 'place', slug: p.slug, lines: [{ id: pizza.id, qty: 1, picks: [[0]] }], how: 'pickup', ...who })).error === 'closed_now');
  const menu = !AI ? {} : await shop({ action: 'parse', ...p, text: 'פיצות מיוחדות\nפיצה מרגריטה 59.00 ₪ רוטב עגבניות ומוצרלה\nפיצה יוונית 69.00 ₪\nשתייה\nקולה זירו גדול 18.00 ₪\nדמי משלוח 10 ₪' });
  if (AI) ok(`menu text becomes ${menu.items?.length} items (${menu.ms}ms)`, menu.items?.length === 3 && menu.items[1].price === 6900 && menu.items[2].section === 'שתייה', menu);

  /* ── a demo keeps nobody's details ── */
  const d = await make('הדגמת דמה', [{ topic: 'א', text: 'ב', tier: 'open' }], 'demo');
  await shop({ action: 'setup', ...d, mode: 'service', shop: { hours: week, notice: 0 } });
  const di = (await shop({ action: 'item', ...d, item: { name: 'תספורת', price: 100, minutes: 30 } })).items[0];
  const ds = (await shop({ action: 'slots', slug: d.slug, lines: [{ id: di.id }] })).days[1];
  const dd = await shop({ action: 'place', slug: d.slug, lines: [{ id: di.id }], date: ds.date, time: ds.slots[0], ...who, note: 'סוד' });
  ok('demo: the flow works, no name, phone or note is kept', !!dd.ref && dd.order.phone === null && dd.order.name === 'ניסיון' && dd.order.note === '', dd);

  ok('demo: waiting keeps nothing', (await shop({ action: 'wait', slug: d.slug, lines: [{ id: di.id }], date: ds.date, ...who })).demo === true && (await shop({ action: 'board', ...d })).waits.length === 0);

  const rest = await Promise.all(['rep_orders', 'rep_items', 'rep_waits', 'rep_art'].map((x) => fetch(`${url}/rest/v1/${x}?select=*`, { headers: { apikey: pk, Authorization: 'Bearer ' + pk } })));
  ok('tables are closed to the public key', rest.every((r) => r.status >= 400));
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
