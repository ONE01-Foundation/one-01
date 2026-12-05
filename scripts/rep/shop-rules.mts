// Rule checks for the catalog, prices and calendar (no network).
// node --experimental-strip-types scripts/rep/shop-rules.mts
const r = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
const ok = (n: string, v: boolean, x?: unknown) => console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x)));
const item = (o: object) => ({ id: 1, kind: 'product', section: '', name: 'פיצה', about: '', price: 5900, minutes: null, options: [], state: 'on', ...o });
const size = { name: 'גודל', min: 1, max: 1, choices: [{ name: 'אישית', add: 0 }, { name: 'משפחתית', add: 2000 }] };
const tops = { name: 'תוספות', min: 0, max: 2, choices: [{ name: 'זיתים', add: 500 }, { name: 'תירס', add: 500 }, { name: 'בצל', add: 300 }] };
const pizza = item({ options: [size, tops] });

const p = r.priceLines([{ id: 1, qty: 2, picks: [[1], [0, 2]] }], [pizza]);
ok('price: base + size + toppings, times quantity', p[0].each === 8700 && p[0].sum === 17400 && p[0].picks.join() === 'משפחתית,זיתים,בצל' && r.total(p).sum === 17400, p);
ok('a price sent by the customer is ignored', r.priceLines([{ id: 1, qty: 1, picks: [[0], []], price: 1, each: 1, sum: 1 }], [pizza])[0].sum === 5900);
ok('required option missing, too many toppings, unknown choice', r.priceLines([{ id: 1, qty: 1, picks: [[], []] }], [pizza]) === 'options' && r.priceLines([{ id: 1, picks: [[0], [0, 1, 2]] }], [pizza]) === 'options' && r.priceLines([{ id: 1, picks: [[9]] }], [pizza]) === 'options');
ok('the same topping twice counts once', r.priceLines([{ id: 1, qty: 1, picks: [[0], [0, 0]] }], [pizza])[0].sum === 6400);
ok('hidden, sold out, unknown, empty', r.priceLines([{ id: 1 }], [item({ state: 'off' })]) === 'item_gone' && r.priceLines([{ id: 1 }], [item({ state: 'out' })]) === 'item_out' && r.priceLines([{ id: 7 }], [pizza]) === 'item_gone' && r.priceLines([], [pizza]) === 'empty');
ok('silly quantities are held', r.priceLines([{ id: 1, qty: -5 }], [item({})])[0].qty === 1 && r.priceLines([{ id: 1, qty: 9999 }], [item({})])[0].qty === 50);
ok('no fixed price: the sum says it is not final', (() => { const t = r.total(r.priceLines([{ id: 1 }, { id: 2 }], [item({}), item({ id: 2, price: null })])); return t.sum === 5900 && t.open; })());
ok('money: whole and half shekels', r.money(5900) === '59 ₪' && r.money(590) === '5.90 ₪');

const winter = r.instant('2026-12-03', 9 * 60), summer = r.instant('2026-07-03', 9 * 60);
ok('Israeli clock: winter +2, summer +3', winter.toISOString() === '2026-12-03T07:00:00.000Z' && summer.toISOString() === '2026-07-03T06:00:00.000Z', [winter, summer]);
ok('the hour the clock skips does not exist', r.instant('2026-03-27', 2 * 60 + 30) === null && r.instant('2026-03-27', 3 * 60 + 30) !== null);
ok('wall and back, every half hour of a year', (() => { for (let d = 0; d < 366; d++) { const date = r.addDays('2026-01-01', d); for (let m = 0; m < 1440; m += 30) { const t = r.instant(date, m); if (t) { const w = r.wall(t); if (w.date !== date || w.min !== m) return false; } } } return true; })());

const shop = r.cleanShop({ hours: { 4: [['09:00', '12:00'], ['11:00', '13:00'], ['16:00', '17:00']], 5: [['9:00', '12:00'], ['25:00', '26:00']], 6: 'x' }, step: 30, notice: 60, seats: 1 });
ok('hours: overlaps, bad times and junk dropped', JSON.stringify(shop.hours) === '{"4":[["09:00","12:00"],["16:00","17:00"]]}', shop.hours);
const now = new Date('2026-12-03T07:10:00Z'); // Thursday 09:10 in Israel
const S = (len: number, busy: object[] = [], s = shop) => r.slotsOn('2026-12-03', s, len, busy, now);
ok('slots: notice kept, the whole length fits before closing', S(60).join() === '10:30,11:00,16:00', S(60));
const busy = [{ starts_at: '2026-12-03T09:00:00Z', ends_at: '2026-12-03T09:30:00Z', seat: 1 }]; // 11:00-11:30
ok('slots: a taken time blocks what touches it, not what ends as it starts', S(30, busy).join() === '10:30,11:30,16:00,16:30', S(30, busy));
ok('two chairs: still room until both are taken', S(30, busy, { ...shop, seats: 2 }).includes('11:00') && !S(30, [...busy, { ...busy[0], seat: 2 }], { ...shop, seats: 2 }).includes('11:00'));
ok('closed days have no slots; days list skips them', r.slotsOn('2026-12-05', shop, 30, [], now).length === 0 && r.days(shop, 30, [], now).every((d: any) => new Date(d.date + 'T12:00Z').getUTCDay() === 4));
ok('open now', r.openNow(shop, now) && !r.openNow(shop, new Date('2026-12-03T12:00:00Z')));
ok('items cleaned: services get a length, products do not, junk options vanish', r.cleanItem({ name: 'תספורת', price: 9000 }, 'service').minutes === 30 && r.cleanItem({ name: 'x', minutes: 20 }, 'product').minutes === null && r.cleanItem({ name: '' }, 'service') === null && r.cleanItem({ name: 'x', options: [{ name: 'a', choices: [] }, 5] }, 'product').options.length === 0);

const menu = 'פיצות מיוחדות\nפיצה מרגריטה 59.00 ₪\nפיצה יוונית 69.00 ₪\nקולה זירו גדול 18.00 ₪\nלחם שום';
const parsed = r.parsedItems(JSON.stringify({ items: [{ name: 'פיצה מרגריטה', price: 59 }, { name: 'פיצה יוונית', price: 65 }, { name: 'פיצה טונה', price: 59 }, { name: 'לחם שום', price: null }] }), menu, 'product');
ok('menu import: invented item dropped, invented price removed and hidden until the owner writes one', parsed.items.length === 3 && parsed.items[0].price === 5900 && parsed.items[1].price === null && parsed.items[1].state === 'off' && parsed.unpriced === 2, parsed);
const cal = r.ics('סטודיו', [{ id: 1, starts_at: '2026-12-03T07:00:00Z', ends_at: '2026-12-03T07:30:00Z', title: 'תספורת; דנה, ' + 'א'.repeat(80), text: 'א\nב' }]);
ok('calendar file: escaped, folded, real line ends', cal.includes('DTSTART:20261203T070000Z') && cal.includes('תספורת\\; דנה\\,') && cal.split('\r\n').every((l: string) => new TextEncoder().encode(l).length <= 75));

/* ── an hour nobody got, and the same service at a partner ── */
{
  const m = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
  const shop = m.cleanShop({ hours: { 4: [['09:00', '19:00']], 5: [['09:00', '14:00']] }, step: 15, notice: 60 });
  const now = new Date('2026-12-03T08:00:00Z'); // Thursday 10:00 in Israel
  const why = (date: string, time: string | null, slots: string[], len = 30) => m.missing(shop, date, time, slots, len, now);
  ok('a free hour, or one next to it, is not missed', why('2026-12-03', '17:00', ['17:00']) === null && why('2026-12-03', '17:10', ['17:00']) === null && why('2026-12-03', null, ['11:00']) === null);
  ok('taken is full; after closing, or on a closed day, is closed', why('2026-12-03', '17:00', ['11:00']) === 'full' && why('2026-12-04', '17:00', ['09:00']) === 'closed' && why('2026-12-05', null, []) === 'closed' && why('2026-12-03', null, []) === 'full');
  ok('too long to fit before closing is closed, too late to ask is nothing', why('2026-12-03', '18:45', [], 30) === 'closed' && why('2026-12-03', '10:15', ['12:00']) === null && why('2026-12-01', '10:00', []) === null);
  ok('a business without written hours is never told it was closed', m.missing(m.cleanShop({}), '2026-12-04', '17:00', [], 30, now) === null);
  const sum = m.missed([{ kind: 'closed', date: '2026-12-04', time: '17:00', price: 9000, status: 'open' }, { kind: 'closed', date: '2026-12-11', time: '16:30', price: 9000, status: 'sent' }, { kind: 'full', date: '2026-12-03', time: '10:00', price: 5000, status: 'open' }]);
  ok('missed hours are grouped by day and part of day, biggest first', sum.n === 3 && sum.sum === 23000 && sum.sent === 1 && sum.groups[0].dow === 5 && sum.groups[0].part === 'pm' && sum.groups[0].n === 2 && sum.groups.length === 2, sum);
  ok('the same service under a close name, and nothing else', m.alike('תספורת גבר', 'תספורת גברים') && m.alike('תספורת וזקן', 'תספורת וזקן') && !m.alike('תספורת גבר', 'תספורת') && !m.alike('תספורת גבר', 'תספורת ילד') && !m.alike('צבע', 'צבע וגוונים') && !m.alike('תספורת גבר', 'תספורת גברת') && m.alike('טיפול פנים', 'טיפולים פנים'));
  const it = (name: string, x: object = {}) => ({ id: 1, kind: 'service', section: '', name, about: '', price: 1, minutes: 30, options: [], state: 'on', ...x });
  ok('a partner that needs a choice, or sold out, is not offered', m.twin(['תספורת גבר'], [it('תספורת גברים')])?.length === 1 && m.twin(['תספורת גבר'], [it('תספורת גבר', { options: [{ name: 'אורך', min: 1, max: 1, choices: [] }] })]) === null && m.twin(['תספורת גבר', 'צבע'], [it('תספורת גבר')]) === null);
  ok('the nearest free times, in order', m.closest(['09:00', '16:30', '17:15', '18:00'], '17:00').join() === '16:30,17:15,18:00');
}

/* ── after the appointment: who came, and who is due again ── */
{
  const m = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
  const now = new Date('2026-12-04T10:00:00Z');
  const ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
  let id = 0;
  const v = (phone: string, d: number, x: object = {}) => ({ id: ++id, phone, name: 'n' + phone, lines: [{ id: 7, name: 'cut' }], total: 6000, starts_at: ago(d), created_at: ago(d + 3), status: 'done', reminded_at: null, again_ok: false, invited_at: null, ...x });

  const month = [v('1', 2, { status: 'noshow' }), v('1', 5, { reminded_at: ago(6) }), v('2', 10, { status: 'confirmed' }), v('3', 40, { status: 'noshow' }), v('4', -2, { status: 'confirmed' }), v('5', 3, { status: 'cancelled' })];
  const s = m.shows(month, now);
  ok('no-shows: 30 days, started only, only what the owner marked', s.n === 3 && s.missed === 1 && s.missed_sum === 6000 && s.reminded.n === 1 && s.reminded.missed === 0 && s.not.n === 2 && s.not.missed === 1, s);

  const h = m.history([v('1', 30), v('1', 60), v('1', 90, { status: 'noshow' }), v('1', -1, { status: 'new' }), v('2', 5, { status: 'cancelled' })], ['1', '2'], now);
  ok('history: earlier visits and no-shows, nothing upcoming or cancelled', h['1'].visits === 2 && h['1'].noshow === 1 && h['2'].visits === 0 && h['2'].noshow === 0, h);

  const p = m.passed([v('1', 0.5, { status: 'confirmed' }), v('2', 0.2, { status: 'confirmed' }), v('3', 2, { status: 'confirmed' }), v('4', 0.3, { status: 'done' }), v('5', -0.1, { status: 'confirmed' })], now);
  ok('to mark: started in the last 36 hours, not marked, oldest first', p.length === 2 && p[0].phone === '1' && p[1].phone === '2' && p[0].what === 'cut', p);

  const D = (rows: object[]) => m.due(rows, now);
  ok('due: asked to hear, one visit, after the usual 4 weeks', D([v('1', 30, { again_ok: true })]).length === 1 && D([v('1', 20, { again_ok: true })]).length === 0);
  ok('due: never without asking, never twice, never after half a year', D([v('1', 30)]).length === 0 && D([v('1', 30, { again_ok: true, invited_at: ago(1) })]).length === 0 && D([v('1', 200, { again_ok: true })]).length === 0);
  ok('due: not when something is already booked', D([v('1', 30, { again_ok: true }), v('1', -3, { status: 'new' })]).length === 0);
  ok('due: the last visit decides', D([v('1', 60, { again_ok: true }), v('1', 30)]).length === 0);
  const own = D([v('1', 50), v('1', 36), v('1', 22), v('1', 15, { again_ok: true })]);
  ok('due: their own pace (median of their gaps), with what they had', own.length === 1 && own[0].gap === 14 && own[0].days === 15 && own[0].visits === 4 && own[0].what === 'cut' && own[0].ids.join() === '7', own);
  ok('due: a gap is never under a week', D([v('1', 8), v('1', 7, { again_ok: true })])[0]?.gap === 7 && D([v('1', 9), v('1', 6, { again_ok: true })]).length === 0);
  ok('due: a no-show is not a visit', D([v('1', 30, { again_ok: true }), v('1', 10, { status: 'noshow' })]).length === 1);

  const i = m.invites([v('1', 40, { invited_at: ago(10) }), v('1', -2, { status: 'new', created_at: ago(5) }), v('2', 40, { invited_at: ago(12) }), v('2', -1, { status: 'cancelled', created_at: ago(3) }), v('3', 40, { invited_at: ago(200) })], now);
  ok('invitations: 90 days, back = booked again after it', i.sent === 2 && i.back === 1 && i.sum === 6000, i);
}
{
  const m = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
  const now = new Date('2026-12-10T12:00:00Z');
  const ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
  let id = 0;
  const s = (phone: string, d: number, x: object = {}) => ({ id: ++id, kind: 'booking', name: 'n' + phone, phone, lines: [{ name: 'cut' }], starts_at: ago(d), created_at: ago(d + 2), status: 'done', review_at: null, ...x });
  const A = (rows: object[], asked: string[] = []) => m.toAsk(rows, new Set(asked), now);
  ok('reviews: served this week, newest first, one line per customer', (() => { const l = A([s('1', 3), s('2', 1), s('1', 5)]); return l.length === 2 && l[0].phone === '2' && l[1].phone === '1' && l[1].what === 'cut'; })());
  ok('reviews: never twice, never a no-show, a cancelled or a future one', A([s('1', 2)], ['1']).length === 0 && A([s('1', 2, { review_at: ago(1) })]).length === 0 && A([s('2', 2, { status: 'noshow' }), s('3', 2, { status: 'cancelled' }), s('4', -1)]).length === 0);
  ok('reviews: unmarked counts only after a day and a half; older than a week is too late', A([s('1', 1, { status: 'confirmed' })]).length === 0 && A([s('1', 2, { status: 'confirmed' })]).length === 1 && A([s('1', 8)]).length === 0);
  ok('reviews: an order counts when it is done, by when it was made', A([s('1', 0, { kind: 'order', starts_at: null, created_at: ago(1) })]).length === 1 && A([s('1', 0, { kind: 'order', status: 'confirmed', starts_at: null, created_at: ago(3) })]).length === 0);
  const c = m.cleanShop({ review: 'https://g.page/r/abc/review' }), bad = m.cleanShop({ review: 'javascript:alert(1)' });
  ok('review link: only an https address', c.review === 'https://g.page/r/abc/review' && bad.review === '' && m.cleanShop({}).review === '');
}
{
  const m = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
  const now = new Date('2026-12-10T12:00:00Z');
  const ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
  let id = 0;
  const o = (phone: string, d: number, x: object = {}) => ({ id: ++id, kind: 'booking', name: 'n' + phone, phone, lines: [{ name: 'cut' }], total: 8000, starts_at: ago(d), created_at: ago(d + 2), status: 'done', again_ok: false, ...x });
  const c = m.customers([
    o('1', 40), o('1', 10, { status: 'confirmed', name: 'new name' }), o('1', 20, { status: 'noshow' }), o('1', -5, { status: 'confirmed', again_ok: true }), o('1', 30, { status: 'cancelled' }),
    o('2', 60, { kind: 'order', starts_at: null, total: 5000 }), o('2', 59, { kind: 'order', starts_at: null, status: 'confirmed' }),
  ], now);
  const a = c.find((x: any) => x.phone === '1'), b = c.find((x: any) => x.phone === '2');
  ok('customers: one line a phone, came = done or an appointment that started', c.length === 2 && a.visits === 2 && a.spent === 16000 && a.noshow === 1 && a.cancelled === 1, a);
  ok('customers: the newest name, the next appointment, the last visit, their own "tell me again"', a.name === 'n1' && Date.parse(a.next) === Date.parse(ago(-5)) && Date.parse(a.last) === Date.parse(ago(10)) && a.again === true, a);
  ok('customers: an order counts once it is done; most recent first', b.visits === 1 && b.spent === 5000 && c[0].phone === '1' && a.history.length === 5, b);
}
{
  const m = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
  const now = new Date('2026-12-10T12:00:00Z');
  const ago = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
  let id = 0;
  const v = (d: number, x: object = {}) => ({ id: ++id, phone: '9725', lines: [{ id: 7, name: 'cut' }], starts_at: ago(d), status: 'done', ...x });
  const card = (x: object = {}) => ({ id: 1, phone: '9725', name: 'n', items: [7], what: 'cut', total: 3, price: 24000, manual: 0, until: null, created_at: ago(20), closed_at: null, ...x });
  const P = (c: object, rows: object[]) => m.punches(c, rows, now);
  ok('cards: visits after it opened that took place (marked or started), one a visit', P(card(), [v(25), v(15), v(10, { status: 'confirmed' }), v(5, { status: 'noshow' }), v(-2, { status: 'confirmed' })]).used === 2);
  ok('cards: only covered services, only this phone', P(card(), [v(10, { lines: [{ id: 8 }] }), v(10, { phone: '9726' }), v(9, { lines: [{ id: 8 }, { id: 7 }] })]).used === 1);
  ok('cards: the owner\'s corrections, never below zero', P(card({ manual: 1 }), [v(10)]).used === 2 && P(card({ manual: -3 }), [v(10)]).used === 0);
  const full = P(card(), [v(15), v(12), v(10), v(8)]);
  ok('cards: past the end is counted apart, and it says it ended', full.used === 3 && full.over === 1 && full.ended === true && full.ids.length === 4);
  ok('cards: not after it closed or after its last day', P(card({ closed_at: ago(11) }), [v(15), v(10)]).used === 1 && P(card({ until: ago(11).slice(0, 10) }), [v(15), v(10)]).used === 1 && P(card({ until: ago(11).slice(0, 10) }), []).ended === true);
  ok('cards: does an appointment use it', m.covers(card(), v(1)) && !m.covers(card(), v(1, { lines: [{ name: 'x' }] })));
}
{
  const m = await import(new URL('../../supabase/functions/shop/rules.ts', import.meta.url).href);
  const now = new Date('2026-12-03T07:10:00Z'); // Thursday 09:10 in Israel
  const team = m.cleanShop({ hours: { 4: [['09:00', '18:00']] }, step: 30, notice: 0, seats: 5, staff: [
    { seat: 2, name: 'Dana', not: [], hours: null },
    { seat: 1, name: 'Yossi', not: [8, 'x', -1], hours: { 4: [['14:00', '18:00']], 5: [['25:00', '26:00']] } },
    { seat: 2, name: 'twice', not: [] }, { seat: 0, name: 'no chair' }, { seat: 3, name: '  ' },
  ] });
  ok('team: chairs kept, doubles and nameless dropped, seats follow the team', team.staff.length === 2 && team.staff[0].seat === 1 && team.seats === 2 && m.seatsOf(team).join() === '1,2' && team.staff[0].not.join() === '8' && JSON.stringify(team.staff[0].hours) === '{"4":[["14:00","18:00"]]}' && team.staff[1].hours === null, team);
  ok('team: who does what, and one person by name', m.chairs(team, [8]).map((c: any) => c.seat).join() === '2' && m.chairs(team, [7]).length === 2 && m.chairs(team, [], 1).length === 1 && m.chairs(team, [8], 1).length === 0 && m.staffName(team, 1) === 'Yossi' && m.staffName(team, 9) === null);
  const busy = [{ starts_at: '2026-12-03T08:00:00Z', ends_at: '2026-12-03T09:00:00Z', seat: 2 }]; // Dana 10:00-11:00
  const S = (who: object[], b: object[] = []) => m.slotsOn('2026-12-03', team, 60, b, now, who);
  ok('team: each person in their own hours', S(m.chairs(team, [], 1))[0] === '14:00' && S(m.chairs(team, [], 2))[0] === '09:30' && S(m.chairs(team, [], 1)).at(-1) === '17:00');
  ok('team: anybody = any one of them free, each time once', S(m.chairs(team), busy).includes('14:00') && !S(m.chairs(team), busy).includes('10:00') && new Set(S(m.chairs(team))).size === S(m.chairs(team)).length && S(m.chairs(team)).join() === S(m.chairs(team, [], 2)).join());
  ok('team: a busy person is not free, the other may be', !S(m.chairs(team, [], 2), busy).includes('10:30') && S(m.chairs(team, [], 1), busy).length === S(m.chairs(team, [], 1)).length);
  ok('team: free now = inside their hours and nothing holds them; the least booked first', m.freeAt(m.chairs(team), busy, '2026-12-03', '14:00', 60).join() === '1,2' && m.freeAt(m.chairs(team), busy, '2026-12-03', '10:00', 60).length === 0 && m.freeAt(m.chairs(team), [], '2026-12-03', '13:30', 60).join() === '2' && m.freeAt(m.chairs(team), [], '2026-12-03', '17:30', 60).length === 0);
  ok('team: the owner\'s check is only "nothing holds it"', m.freeSeats(busy, [1, 2], Date.parse('2026-12-03T08:00:00Z'), Date.parse('2026-12-03T08:30:00Z')).join() === '1');
  const plain = m.cleanShop({ hours: { 4: [['09:00', '18:00']] }, seats: 3 });
  ok('no team: numbered chairs in the business hours, as before', plain.staff.length === 0 && m.chairs(plain).length === 3 && m.chairs(plain, [8]).length === 3 && m.seatsOf(plain).join() === '1,2,3' && m.staffName(plain, 1) === null);
}

{ // cancellation policy, and a vacation as whole days
  const m = r;
  const pol = m.cleanShop({ cutoff: 24 });
  const b = (status: string, h: number) => ({ kind: 'booking', status, starts_at: new Date(Date.parse('2026-12-10T10:00:00Z') + h * 36e5).toISOString() });
  const at = new Date('2026-12-10T10:00:00Z');
  ok('policy: cleaned to 0..72 hours, none by default', pol.cutoff === 24 && m.cleanShop({ cutoff: 500 }).cutoff === 72 && m.cleanShop({}).cutoff === 0 && m.cleanShop({ cutoff: -3 }).cutoff === 0);
  ok('policy: a confirmed appointment locks that many hours before', m.lockAt(pol, b('confirmed', 30)) === '2026-12-10T16:00:00.000Z' && m.locked(pol, b('confirmed', 23), at) && !m.locked(pol, b('confirmed', 25), at));
  ok('policy: a request not answered yet, an order, or no policy never lock', !m.locked(pol, b('new', 1), at) && m.lockAt(pol, { ...b('confirmed', 1), kind: 'order' }) === null && m.lockAt(m.cleanShop({}), b('confirmed', 1)) === null);
  ok('vacation: whole days, both ends, at most 31', m.spanDays('2026-12-24', '2026-12-26')?.join() === '2026-12-24,2026-12-25,2026-12-26' && m.spanDays('2026-12-24', '2026-12-24')?.length === 1 && m.spanDays('2026-12-26', '2026-12-24') === null && m.spanDays('2026-12-01', '2027-01-15') === null && m.spanDays('2026-02-30', '2026-03-02') === null && m.spanDays('2026-12-31', '2027-01-02')?.length === 3);
}

{ // batch 6: the waitlist per person, the week, the deposit
  const m = r;
  const now = new Date('2026-12-03T07:10:00Z'); // Thursday 09:10 in Israel
  const team = m.cleanShop({ hours: { 4: [['09:00', '18:00']] }, step: 30, notice: 0, staff: [{ seat: 1, name: 'Yossi', not: [], hours: { 4: [['14:00', '18:00']] } }, { seat: 2, name: 'Dana', not: [] }] });
  const dana = [{ starts_at: '2026-12-03T08:00:00Z', ends_at: '2026-12-03T10:00:00Z', seat: 2 }]; // Dana 10:00-12:00
  const had = m.slotsOn('2026-12-03', team, 60, dana, now, m.waitWho(team, { ids: '', seat: 2 })).join();
  const w = { id: 1, ids: '', minutes: 60, date: '2026-12-03', seat: 2, had };
  ok('wait: nothing opened, nothing to offer', m.opened(team, w, dana, now).length === 0);
  ok('wait: only the hours that opened since they joined', m.opened(team, w, [], now).join() === '09:30,10:00,10:30,11:00,11:30', m.opened(team, w, [], now));
  ok('wait: their person only; somebody who left the team = anybody', m.waitWho(team, { ids: '', seat: 2 }).map((c: any) => c.seat).join() === '2' && m.waitWho(team, { ids: '', seat: 7 }).length === 2 && m.waitWho(team, { ids: '', seat: 0 }).length === 2);
  ok('week: Sunday to Saturday', m.weekOf('2026-12-03').join() === '2026-11-29,2026-12-05' && m.weekOf('2026-11-29').join() === '2026-11-29,2026-12-05' && m.weekOf('2026-12-05').join() === '2026-11-29,2026-12-05');
  const plain = m.cleanShop({ hours: { 4: [['09:00', '18:00']] }, seats: 1 });
  const held = [{ starts_at: '2026-12-03T08:00:00Z', ends_at: '2026-12-03T09:00:00Z', seat: 1 }, { starts_at: '2026-12-03T08:30:00Z', ends_at: '2026-12-03T09:30:00Z', seat: 1 }];
  ok('free minutes: from now to the end, overlaps counted once', m.freeMinutes(plain, held, now, new Date('2026-12-06T00:00:00Z')) === 530 - 90, m.freeMinutes(plain, held, now, new Date('2026-12-06T00:00:00Z')));
  const row = (o: object) => ({ phone: '972501111111', kind: 'booking', total: 0, open_total: false, starts_at: null, created_at: '2026-11-01T00:00:00Z', status: 'confirmed', ...o });
  const rows = [
    row({ phone: '972500000001', total: 10000, status: 'done', starts_at: '2026-11-24T08:00:00Z' }),
    row({ phone: '972500000002', total: 5000, starts_at: '2026-11-25T08:00:00Z' }),
    row({ phone: '972500000003', total: 9000, status: 'noshow', starts_at: '2026-11-26T08:00:00Z' }),
    row({ phone: '972500000004', total: 9000, status: 'cancelled', starts_at: '2026-11-26T09:00:00Z' }),
    row({ phone: '972500000005', kind: 'order', total: 3000, open_total: true, status: 'done', created_at: '2026-11-23T10:00:00Z' }),
    row({ phone: '972500000006', total: 7000, starts_at: '2026-12-04T08:00:00Z' }),
    row({ phone: '972500000007', total: 7000, status: 'new', starts_at: '2026-12-06T08:00:00Z' }),
    row({ phone: '972500000008', total: 4000, starts_at: '2026-12-03T06:00:00Z' }), // this week, already over: not "ahead"
  ];
  const year = [{ phone: '972500000001', starts_at: '2026-10-01T08:00:00Z', status: 'done' }, { phone: '972500000002', starts_at: '2026-10-01T08:00:00Z', status: 'cancelled' }];
  const wk = m.weekly(rows, year, plain, held, now);
  ok('week: last week = what took place, its sum, the no-shows and who was new', wk.last.from === '2026-11-22' && wk.last.to === '2026-11-28' && wk.last.n === 3 && wk.last.sum === 18000 && wk.last.open && wk.last.noshow === 1 && wk.last.fresh === 2, wk.last);
  ok('week: this week = booked from now to Saturday, and the room left', wk.now.n === 1 && wk.now.sum === 7000 && !wk.now.open && wk.now.free === 440, wk.now);
  ok('week: no hours written = the room is not counted', m.weekly([], [], m.cleanShop({}), [], now).now.free === null);
  ok('deposit: only with an amount and an https link', m.depositOf(m.cleanShop({ deposit: 5000, pay: 'https://pay.example.com/x' })) === 5000 && m.depositOf(m.cleanShop({ deposit: 5000 })) === 0 && m.depositOf(m.cleanShop({ deposit: 5000, pay: 'http://pay.example.com/x' })) === 0 && m.depositOf(m.cleanShop({ pay: 'https://pay.example.com/x' })) === 0 && m.cleanShop({ deposit: 10 ** 9 }).deposit === 100000 && m.cleanShop({ pay: 'javascript:alert(1)' }).pay === '');
}
{ // batch 7: group classes, free time in the day, a month for the accountant
  const m = r;
  const now = new Date('2026-12-03T07:10:00Z'); // Thursday 09:10 in Israel
  const yoga = m.cleanItem({ name: 'Yoga', price: 6000, minutes: 60, cap: 12, options: [{ name: 'x', min: 1, max: 1, choices: [{ name: 'a' }] }] }, 'service');
  ok('class: places kept (2..200), no choices, never on a product', yoga.cap === 12 && yoga.options.length === 0 && m.cleanItem({ name: 'a', cap: 1 }, 'service').cap === null && m.cleanItem({ name: 'a', cap: 900 }, 'service').cap === 200 && m.cleanItem({ name: 'a', cap: 12 }, 'product').cap === null && m.cleanItem({ name: 'a' }, 'service').cap === null);
  const its = [{ ...yoga, id: 5 }, { ...m.cleanItem({ name: 'Cut', price: 9000, minutes: 30 }, 'service'), id: 6 }];
  ok('class: never booked as a time of its own, only as a place', m.priceLines([{ id: 5 }], its) === 'class' && m.priceLines([{ id: 6 }], its, true) === 'not_class' && m.priceLines([{ id: 5 }, { id: 5 }], its, true) === 'too_many' && m.priceLines([{ id: 5 }], its, true)[0].sum === 6000);
  ok('class: a partner\'s class is not "the same service"', m.twin(['Yoga'], [{ ...its[0], state: 'on' }]) === null);
  const day = m.cleanShop({ hours: { 4: [['09:00', '18:00']] }, step: 30, seats: 1 });
  const busy = [
    { starts_at: '2026-12-03T08:00:00Z', ends_at: '2026-12-03T09:00:00Z', seat: 1 }, // 10:00-11:00
    { starts_at: '2026-12-03T09:00:00Z', ends_at: '2026-12-03T09:30:00Z', seat: 1 }, // 11:00-11:30
    { starts_at: '2026-12-03T12:00:00Z', ends_at: '2026-12-03T13:00:00Z', seat: 1 }, // 14:00-15:00
  ];
  const g = (min: number) => m.gaps(day, busy, '2026-12-03', now, min).map((x: any) => `${x.from}-${x.to}`).join();
  ok('free time: from now (rounded up to the step), between what is held', g(30) === '09:30-10:00,11:30-14:00,15:00-18:00', g(30));
  ok('free time: only stretches long enough for the shortest service', g(60) === '11:30-14:00,15:00-18:00' && m.gaps(day, busy, '2026-12-03', now, 60)[0].minutes === 150);
  ok('free time: a closed day, a day that passed, and a day that ends at midnight', m.gaps(day, [], '2026-12-04', now, 30).length === 0 && m.gaps(day, [], '2026-12-02', now, 30).length === 0
    && m.gaps(m.cleanShop({ hours: { 4: [['20:00', '24:00']] }, step: 30 }), [], '2026-12-03', now, 30).map((x: any) => `${x.from}-${x.to}:${x.minutes}`).join() === '20:00-24:00:240');
  const team = m.cleanShop({ hours: { 4: [['09:00', '18:00']] }, step: 30, staff: [{ seat: 1, name: 'Yossi', not: [], hours: { 4: [['14:00', '18:00']] } }, { seat: 2, name: 'Dana', not: [] }] });
  const tg = m.gaps(team, [{ starts_at: '2026-12-03T07:30:00Z', ends_at: '2026-12-03T14:00:00Z', seat: 2 }], '2026-12-03', now, 30).map((x: any) => `${x.seat}:${x.from}-${x.to}`).join();
  ok('free time: each person in their own hours', tg === '2:16:00-18:00,1:14:00-18:00' || tg === '1:14:00-18:00,2:16:00-18:00', tg);
  const b = (o: object) => ({ id: 0, kind: 'booking', name: 'x', phone: '972501111111', lines: [{ id: 5, name: 'Yoga' }], total: 6000, open_total: false, starts_at: null, created_at: '2026-10-01T00:00:00Z', status: 'confirmed', seat: 1, by_owner: false, deposit: 0, deposit_at: null, class_id: null, ...o });
  const rows = [
    b({ id: 1, status: 'done', starts_at: '2026-11-10T08:00:00Z', deposit: 5000, deposit_at: '2026-11-09T10:00:00Z' }),
    b({ id: 2, starts_at: '2026-11-20T08:00:00Z', class_id: 77, deposit: 5000 }),
    b({ id: 3, status: 'noshow', starts_at: '2026-11-21T08:00:00Z', phone: '972502222222' }),
    b({ id: 4, status: 'new', starts_at: '2026-11-22T08:00:00Z' }),
    b({ id: 5, starts_at: '2026-12-01T08:00:00Z' }),
    b({ id: 6, kind: 'order', created_at: '2026-11-15T08:00:00Z' }),
    b({ id: 7, kind: 'order', status: 'done', created_at: '2026-11-16T08:00:00Z', open_total: true }),
    b({ id: 8, starts_at: '2026-11-30T23:30:00Z' }), // 1.12 at 01:30 in Israel
    b({ id: 9, starts_at: '2026-10-31T22:30:00Z' }), // 1.11 at 00:30 in Israel
  ];
  const card = { id: 1, phone: '972501111111', name: 'x', items: [5], what: 'Yoga x1', total: 1, price: 5000, manual: 0, until: null, created_at: '2026-10-30T00:00:00Z', closed_at: null };
  const mo = m.monthOf(rows, [card], rows.filter((x) => x.kind === 'booking'), '2026-11', now);
  ok('month: what took place in that month (Israeli dates), in order', mo.map((x: any) => x.id).join() === '9,1,7,2,3', mo.map((x: any) => x.id));
  ok('month: "didn\'t come" marked, a deposit only once it arrived, a class said', mo.find((x: any) => x.id === 3).came === false && mo.find((x: any) => x.id === 1).deposit === 5000 && mo.find((x: any) => x.id === 2).deposit === 0 && mo.find((x: any) => x.id === 2).class && mo.find((x: any) => x.id === 7).open);
  ok('month: the visits a punch card counted, and not past its end', mo.find((x: any) => x.id === 9).card === 'Yoga x1' && mo.find((x: any) => x.id === 1).card === null && mo.find((x: any) => x.id === 2).card === null, mo.map((x: any) => [x.id, x.card]));
  const paid = m.monthOf(rows, [], [], '2026-11', now, new Map([[1, 'abcd (200 ₪)']]));
  ok('month: a visit paid with a used voucher says so', paid.find((x: any) => x.id === 1).gift === 'abcd (200 ₪)' && paid.find((x: any) => x.id === 3).gift === null);
}

/* ── batch 8: a health declaration, gift vouchers ── */
{
  const m = r;
  const now = new Date('2026-12-03T10:00:00Z');
  const h = m.cleanShop({ health: { q: ['  אלרגיה? ', '', 'x'.repeat(300), ...Array.from({ length: 20 }, (_, i) => `q${i}`)], items: [5, '5', -1, 2.5, 'x'], days: 9999 } }).health;
  ok('health: questions trimmed, empty ones dropped, at most 15, each at most 200; services cleaned; period held', h.q.length === 15 && h.q[0] === 'אלרגיה?' && h.q[1].length === 200 && h.items.join() === '5' && h.days === 1095, h);
  ok('health: no questions = not asked, and no services kept', (() => { const x = m.cleanShop({ health: { q: [], items: [5] } }).health; return x.q.length === 0 && x.items.length === 0 && x.days === 365; })());
  const sh = m.cleanShop({ health: { q: ['a', 'b'], items: [5], days: 365 } });
  ok('health: needed when there is none, for the services it is asked for only', m.healthDue(sh, [5], null, now) && !m.healthDue(sh, [6], null, now) && m.healthDue(m.cleanShop({ health: { q: ['a'] } }), [6], null, now));
  ok('health: one from this year holds, one older than the period does not', !m.healthDue(sh, [5], '2026-06-01T00:00:00Z', now) && m.healthDue(sh, [5], '2025-11-01T00:00:00Z', now));
  ok('health: a business that asks nothing never needs one', !m.healthDue(m.cleanShop({}), [5], null, now));
  const a = m.cleanAnswers(['a', 'b'], [{ yes: true, more: ' penicillin ' }, { yes: false, more: 'ignored' }]);
  ok('health: answers keep the question as asked, details only with a yes', a && a[0].q === 'a' && a[0].more === 'penicillin' && a[1].more === '' && a[1].yes === false, a);
  ok('health: a missing answer, an extra one, or a non-boolean is refused', m.cleanAnswers(['a', 'b'], [{ yes: true }]) === null && m.cleanAnswers(['a'], [{ yes: true }, { yes: false }]) === null && m.cleanAnswers(['a'], [{ yes: 'yes' }]) === null && m.cleanAnswers(['a'], 'x') === null && m.cleanAnswers([], []) === null);
  const g = m.cleanShop({ gifts: { on: true, amounts: [20000, 20000, 5, 10000, 'x', 99999999, 30000, 40000, 50000, 60000, 70000] } }).gifts;
  ok('gifts: sums kept once, sorted, between 10 and 10,000 shekels, at most 6', g.on === true && g.amounts.join() === '10000,20000,30000,40000,50000,60000', g);
  ok('gifts: off unless turned on', m.cleanShop({ gifts: { on: 'yes', amounts: [10000] } }).gifts.on === false);
  const codes = new Set(Array.from({ length: 2000 }, () => m.giftCode(crypto.getRandomValues(new Uint8Array(10)))));
  ok('gifts: codes are 10 letters and digits that can\'t be confused, and don\'t repeat', codes.size === 2000 && [...codes].every((c) => m.isGiftCode(c) && !/[01lo]/.test(c)));
  ok('gifts: anything else isn\'t a code', !m.isGiftCode('abc') && !m.isGiftCode('ABCDEFGHJK') && !m.isGiftCode('abcdefghj0') && !m.isGiftCode(null) && !m.isGiftCode('abcdefghjkm'));
  ok('gifts: good for five calendar years', m.giftUntil('2026-12-03') === '2031-12-03' && m.giftUntil('2028-02-29') === '2033-02-28' && m.giftUntil('2027-01-10') === '2032-01-10', m.giftUntil('2026-12-03'));
  ok('gifts: what the holder sees: expired after its last day, used, waiting', m.giftState({ status: 'active', until: '2026-12-02' }, '2026-12-03') === 'expired' && m.giftState({ status: 'active', until: '2026-12-03' }, '2026-12-03') === 'active' && m.giftState({ status: 'used', until: '2020-01-01' }, '2026-12-03') === 'used' && m.giftState({ status: 'asked', until: '2031-01-01' }, '2026-12-03') === 'asked');
  const v = (o: object) => ({ id: 1, code: 'abcdefghjk', amount: 20000, what: '', from_name: 'א', to_name: 'ב', buyer_name: 'ג', buyer_phone: '972501111111', status: 'active', by_owner: false, active_at: null, used_at: null, until: '2031-01-01', ...o });
  const mg = m.monthGifts([
    v({ id: 1, active_at: '2026-11-05T10:00:00Z' }),
    v({ id: 2, status: 'used', active_at: '2026-10-05T10:00:00Z', used_at: '2026-11-07T10:00:00Z' }),
    v({ id: 3, status: 'used', active_at: '2026-11-02T10:00:00Z', used_at: '2026-11-03T10:00:00Z' }),
    v({ id: 4, status: 'void', active_at: '2026-11-02T10:00:00Z' }),
    v({ id: 5, active_at: '2026-10-31T22:30:00Z' }), // 1.11 in Israel
    v({ id: 6, status: 'asked' }),
  ], '2026-11');
  ok('gifts: the month lists the ones that became good in it, and the ones used in it', mg.sold.length === 3 && mg.sold[0].date === '2026-11-01' && mg.used.length === 2 && mg.used.map((x: any) => x.date).join() === '2026-11-03,2026-11-07', mg);
}
