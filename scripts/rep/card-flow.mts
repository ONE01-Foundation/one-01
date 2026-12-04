// Punch cards: sold by hand, used counted from the calendar, the owner's corrections, the customer's reminder link.
// Against the deployed functions, no AI. Waits about a minute for a visit to start. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/card-flow.mts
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
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['08:00', '20:00']]])), step: 30, notice: 120, seats: 2 } });
  return { ...me, items: (await shop({ action: 'items', ...me, items: [{ name: 'תספורת', price: 9000, minutes: 30 }, { name: 'צבע', price: 25000, minutes: 60 }] })).items };
};
const at = (ms: number) => {
  const d = new Date(Date.now() + ms);
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d),
  };
};
const H = 3600_000;
try {
  const a = await barber('מספרה דמה לכרטיסיות'), other = await barber('מספרה דמה אחרת');
  const own = { slug: a.slug, key: a.key };
  const [cut, color] = a.items;
  const book = async (ms: number, item: any, phone: string) => {
    const r = await shop({ action: 'book', ...own, lines: [{ id: item.id }], ...at(ms), name: 'מאיה', phone });
    if (!r.made?.[0]) throw new Error('book ' + JSON.stringify(r));
    return r.made[0] as { id: number; starts_at: string };
  };
  await book(-5 * H, cut, '052-000-0051'); // before the card: not on it

  ok('a card needs a real number of visits', (await shop({ action: 'card', ...own, phone: '052-000-0051', name: 'מאיה', items: [cut.id], total: 0 })).error === 'total');
  ok('only this business\'s services', (await shop({ action: 'card', ...own, phone: '052-000-0051', name: 'מאיה', items: [other.items[0].id], total: 3 })).error === 'item_gone');
  ok('a real phone', (await shop({ action: 'card', ...own, phone: '123', name: 'מאיה', items: [cut.id], total: 3 })).error === 'phone');
  ok('a last day that has not passed', (await shop({ action: 'card', ...own, phone: '052-000-0051', name: 'מאיה', items: [cut.id], total: 3, until: '2020-01-01' })).error === 'time');
  const sold = await shop({ action: 'card', ...own, phone: '052-000-0051', name: 'מאיה', items: [cut.id], total: 3, price: 24000 });
  ok('sold: 3 haircuts, 240 ₪', sold.card?.total === 3 && sold.card.price === 24000 && sold.card.what === 'תספורת' && sold.card.phone === '972520000051', sold);
  let b = await shop({ action: 'board', ...own });
  ok('on the board, nothing used yet (the visit before it does not count)', b.cards?.length === 1 && b.cards[0].used === 0 && b.cards[0].ended === false, b.cards);

  const soon = await book(60_000, cut, '052-000-0051'); // starts at the next minute
  await book(2 * 60_000, cut, '052-000-0052'); // somebody else
  const later = await book(30 * H, cut, '052-000-0051');
  const paint = await book(26 * H, color, '052-000-0051');

  ok('+1 by hand (a visit that is not in the calendar)', (await shop({ action: 'punch', ...own, id: sold.card.id })).ok === true);
  b = await shop({ action: 'board', ...own });
  ok('counted', b.cards[0].used === 1 && b.cards[0].manual === 1);
  ok('-1 back', (await shop({ action: 'punch', ...own, id: sold.card.id, delta: -1 })).ok === true);
  ok('another business cannot touch it', (await shop({ action: 'punch', ...other, id: sold.card.id })).error === 'late' && (await shop({ action: 'uncard', ...other, id: sold.card.id })).error === 'late');

  const wait = Date.parse(soon.starts_at) - Date.now() + 4000;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  b = await shop({ action: 'board', ...own });
  ok('the visit that started after it opened is on it; somebody else\'s is not', b.cards[0].used === 1 && b.cards[0].ids.length === 1 && b.cards[0].ids[0] === soon.id, b.cards[0]);

  const code = (id: number) => b.next.find((o: any) => o.id === id)?.here;
  const h1 = await shop({ action: 'here', slug: a.slug, code: code(later.id) });
  ok('the reminder link of a haircut shows the card: 1 of 3', h1.card?.used === 1 && h1.card.total === 3 && h1.card.what === 'תספורת' && !('phone' in h1.card), h1);
  const h2 = await shop({ action: 'here', slug: a.slug, code: code(paint.id) });
  ok('not on a service the card does not cover', h2.card === null, h2);

  const cs = await shop({ action: 'customers', ...own });
  ok('the customer list has it, with what it used', cs.cards?.length === 1 && cs.cards[0].used === 1, cs.cards);

  const again = await shop({ action: 'card', ...own, phone: '0520000051', name: 'מאיה', items: [cut.id, color.id], total: 10, price: 80000 });
  b = await shop({ action: 'board', ...own });
  ok('a new card for the same phone closes the old one', b.cards.length === 1 && b.cards[0].id === again.card.id && b.cards[0].used === 0 && again.card.what === 'תספורת / צבע', b.cards);
  ok('and the old one stays in the customer list', (await shop({ action: 'customers', ...own })).cards?.length === 2);
  ok('closed', (await shop({ action: 'uncard', ...own, id: again.card.id })).ok === true);
  ok('not twice, and no corrections on a closed card', (await shop({ action: 'uncard', ...own, id: again.card.id })).error === 'late' && (await shop({ action: 'punch', ...own, id: again.card.id })).error === 'late');
  ok('the board has no open card now', (await shop({ action: 'board', ...own })).cards?.length === 0);
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
