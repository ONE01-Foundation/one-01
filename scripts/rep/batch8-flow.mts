// Batch 8 together: a health declaration before an appointment (asked for some services, answered from the page or
// the reminder link, read only by the business), and gift vouchers (asked for on the page and turned on by the
// business, or sold at the counter; booked with, used, in the month).
// Against the deployed functions, no AI. Cleans up after itself.
//   node --experimental-strip-types scripts/rep/batch8-flow.mts
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const made: { slug: string; key: string }[] = [];
const every = (h: [string, string][]) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, h]));
const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(Date.now() + n * 864e5));
try {
  const c = await rep({ action: 'create', name: 'קליניקה דמה לבאץ׳ 8', greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const own = { slug: c.profile.slug, key: c.key }; made.push(own);
  await shop({ action: 'setup', ...own, mode: 'service', shop: {} });
  const [cut, face] = (await shop({ action: 'items', ...own, items: [{ name: 'תספורת', price: 9000, minutes: 30 }, { name: 'טיפול פנים', price: 25000, minutes: 60 }] })).items;
  const rules = { hours: every([['09:00', '18:00']]), step: 30, notice: 0, ahead: 21, auto: true, pay: 'https://pay.example.com/one-test',
    health: { q: ['יש אלרגיה ידועה?', 'נלקחות תרופות באופן קבוע?'], items: [face.id], days: 365 }, gifts: { on: true, amounts: [10000, 20000] } };
  ok('the rules are kept', (await shop({ action: 'setup', ...own, mode: 'service', shop: rules })).ok === true);
  const cat = await shop({ action: 'catalog', slug: own.slug });
  ok('the page knows the questions and the voucher sums, not more', cat.shop?.health?.q?.length === 2 && cat.shop.health.items?.[0] === face.id && cat.shop.gifts?.amounts?.join() === '10000,20000' && cat.shop.gifts.pay === true && !JSON.stringify(cat).includes('pay.example'), cat.shop);

  /* ── a health declaration ── */
  const D = day(2);
  const A = { name: 'לקוחה א', phone: '052-000-0061' }, Bp = { name: 'לקוח ב', phone: '052-000-0062' };
  const p1 = await shop({ action: 'place', slug: own.slug, lines: [{ id: face.id }], date: D, time: '10:00', ...A });
  const p2 = await shop({ action: 'place', slug: own.slug, lines: [{ id: cut.id }], date: D, time: '12:00', ...A });
  ok('the facial asks for a declaration, the haircut doesn\'t', p1.health === true && p2.health === false, [p1.health, p2.health, p1.error, p2.error]);
  let mine = await shop({ action: 'mine', refs: [p1.ref, p2.ref] });
  const m1 = () => mine.orders?.find((o: any) => o.id === p1.order.id), m2 = () => mine.orders?.find((o: any) => o.id === p2.order.id);
  ok('the customer\'s page: needed, with the questions; nothing for the haircut', m1()?.health === 'need' && m1().health_q?.length === 2 && m2()?.health === null && m2().health_q === undefined, [m1()?.health, m2()?.health]);
  const yes = [{ yes: true, more: 'פניצילין' }, { yes: false }];
  ok('an answer missing', (await shop({ action: 'declare', ref: p1.ref, answers: [{ yes: true }], name: 'לקוחה א', agree: true })).error === 'answers');
  ok('without saying it is true', (await shop({ action: 'declare', ref: p1.ref, answers: yes, name: 'לקוחה א' })).error === 'agree');
  ok('without a name', (await shop({ action: 'declare', ref: p1.ref, answers: yes, name: 'א', agree: true })).error === 'name');
  ok('a wrong link', (await shop({ action: 'declare', ref: 'f'.repeat(40), answers: yes, name: 'לקוחה א', agree: true })).error === 'late');
  ok('declared from the page', (await shop({ action: 'declare', ref: p1.ref, answers: yes, more: 'עור רגיש', name: 'לקוחה א', agree: true })).ok === true);
  mine = await shop({ action: 'mine', refs: [p1.ref] });
  ok('the page now says it was done, and never shows the answers back', m1()?.health === 'done' && !m1().health_q && !JSON.stringify(mine).includes('פניצילין'), m1());
  let b = await shop({ action: 'board', ...own });
  const r1 = () => b.next?.find((o: any) => o.id === p1.order.id), r2 = () => b.next?.find((o: any) => o.id === p2.order.id);
  ok('the business sees there is one, with something in it, and when', r1()?.health === 'flag' && !!r1().health_at && r2()?.health === undefined, [r1()?.health, r2()?.health]);
  const hs = await shop({ action: 'health', ...own, phone: A.phone });
  ok('the business reads it: the question as asked, the yes, the details, the name', hs.list?.length === 1 && hs.list[0].answers[0].q === 'יש אלרגיה ידועה?' && hs.list[0].answers[0].more === 'פניצילין' && hs.list[0].answers[1].yes === false && hs.list[0].more === 'עור רגיש' && hs.list[0].name === 'לקוחה א', hs);
  ok('...only with the key', (await shop({ action: 'health', slug: own.slug, key: 'nope', phone: A.phone })).error === 'wrong_key');
  ok('the business deletes it when asked', (await shop({ action: 'unhealth', ...own, id: hs.list?.[0]?.id })).ok === true && (await shop({ action: 'unhealth', ...own, id: hs.list?.[0]?.id })).error === 'late');
  b = await shop({ action: 'board', ...own });
  ok('then it is needed again', r1()?.health === 'need' && r1().health_at === null, r1()?.health);
  // by phone: the owner books, the reminder link carries the form
  const byPhone = await shop({ action: 'book', ...own, lines: [{ id: face.id }], date: D, time: '14:00', ...Bp });
  const code = byPhone.made?.[0]?.here;
  let here = await shop({ action: 'here', slug: own.slug, code });
  ok('the reminder link asks for it, with the questions', here.health === 'need' && here.health_q?.length === 2, [here.health, here.error]);
  ok('a link of another business doesn\'t open it', (await shop({ action: 'declare', slug: own.slug, code: '1.abc', answers: [{ yes: false }, { yes: false }], name: 'לקוח ב', agree: true })).error === 'not_found');
  ok('declared from the reminder link', (await shop({ action: 'declare', slug: own.slug, code, answers: [{ yes: false, more: 'x' }, { yes: false }], name: 'לקוח ב', agree: true })).ok === true);
  here = await shop({ action: 'here', slug: own.slug, code });
  b = await shop({ action: 'board', ...own });
  ok('done there, and all "no" is just "there"', here.health === 'done' && b.next?.find((o: any) => o.id === byPhone.made[0].id)?.health === 'ok', [here.health]);
  ok('a cancelled appointment takes no declaration', (await shop({ action: 'cancel', ref: p2.ref })).ok === true && (await shop({ action: 'declare', ref: p2.ref, answers: yes, name: 'לקוחה א', agree: true })).error === 'late');
  await shop({ action: 'setup', ...own, mode: 'service', shop: { ...rules, health: { q: ['רק שאלה אחת?'], items: [face.id], days: 365 } } });
  ok('when the questions change, an old form is refused', (await shop({ action: 'declare', ref: p1.ref, answers: yes, name: 'לקוחה א', agree: true })).error === 'answers');
  await shop({ action: 'setup', ...own, mode: 'service', shop: rules });

  /* ── gift vouchers ── */
  ok('a sum the business doesn\'t offer', (await shop({ action: 'giftask', slug: own.slug, amount: 15000, ...A, to: 'דנה', from: 'א' })).error === 'amount');
  ok('without a phone', (await shop({ action: 'giftask', slug: own.slug, amount: 20000, name: 'א', to: 'דנה' })).error === 'phone');
  const g1 = await shop({ action: 'giftask', slug: own.slug, amount: 20000, ...A, to: 'דנה', from: 'אמא', greeting: 'מזל טוב!' });
  const g2 = await shop({ action: 'giftask', slug: own.slug, item: face.id, ...A, to: 'רוני', from: 'אמא' });
  ok('asked for: a sum, and a service at its price; no link yet', g1.gift?.state === 'asked' && g1.gift.code === null && g1.gift.amount === 20000 && g2.gift?.amount === 25000 && g2.gift.what === 'טיפול פנים', [g1, g2]);
  let mg = await shop({ action: 'mygifts', refs: [g1.ref, g2.ref] });
  const mg1 = () => mg.gifts?.find((x: any) => x.ref === g1.ref);
  ok('the buyer\'s page: waiting, with the business\'s own payment link', mg.gifts?.length === 2 && mg1()?.state === 'asked' && mg1().pay === rules.pay && mg1().code === null, mg.gifts);
  ok('"I paid" once', (await shop({ action: 'giftpaid', ref: g1.ref })).ok === true && (await shop({ action: 'giftpaid', ref: g1.ref })).error === 'late');
  mg = await shop({ action: 'mygifts', refs: [g1.ref] });
  ok('then no payment link, and it says they paid', mg1()?.pay === null && !!mg1().paid_said_at);
  b = await shop({ action: 'board', ...own });
  const bg = (ref: any) => b.gifts?.find((x: any) => x.id === ref);
  const id1 = b.gifts?.find((x: any) => x.amount === 20000)?.id, id2 = b.gifts?.find((x: any) => x.amount === 25000)?.id;
  ok('the business sees both requests, the buyer, and who said they paid', b.gifts?.length === 2 && bg(id1)?.status === 'asked' && !!bg(id1).paid_said_at && bg(id1).buyer_phone === '972520000061' && bg(id2)?.paid_said_at === null, b.gifts);
  const on = await shop({ action: 'giftok', ...own, id: id1 });
  ok('the business turns it on: good for five years', on.gift?.status === 'active' && on.gift.until === `${Number(day(0).slice(0, 4)) + 5}${day(0).slice(4)}` && !!on.gift.active_at, on.gift);
  mg = await shop({ action: 'mygifts', refs: [g1.ref] });
  const code1 = mg1()?.code;
  ok('now the buyer has the link to send', mg1()?.state === 'active' && /^[a-km-np-z2-9]{10}$/.test(code1 ?? ''), mg1());
  const view = await shop({ action: 'gift', slug: own.slug, code: code1 });
  ok('the one who gets it sees what, from whom, until when; no buyer, no phone', view.state === 'active' && view.amount === 20000 && view.to === 'דנה' && view.from === 'אמא' && view.greeting === 'מזל טוב!' && !JSON.stringify(view).includes('0061') && !JSON.stringify(view).includes('לקוחה'), view);
  ok('a made-up code opens nothing', (await shop({ action: 'gift', slug: own.slug, code: 'abcdefghjk' })).error === 'not_found' && (await shop({ action: 'gift', slug: own.slug, code: 'x' })).error === 'not_found');
  const withGift = await shop({ action: 'place', slug: own.slug, lines: [{ id: cut.id }], date: D, time: '15:00', ...Bp, gift: code1 });
  const bogus = await shop({ action: 'place', slug: own.slug, lines: [{ id: cut.id }], date: D, time: '16:00', ...Bp, gift: 'abcdefghjk' });
  ok('booked with the voucher: the business sees which; a wrong code is just ignored', withGift.order?.gift_id === id1 && bogus.order?.gift_id === null, [withGift.order?.gift_id, bogus.order?.gift_id, withGift.error, bogus.error]);
  ok('used at the business', (await shop({ action: 'giftuse', ...own, id: id1 })).gift?.status === 'used' && (await shop({ action: 'gift', slug: own.slug, code: code1 })).state === 'used');
  ok('used once', (await shop({ action: 'giftuse', ...own, id: id1 })).error === 'late');
  ok('a mistake taken back, and used again', (await shop({ action: 'giftuse', ...own, id: id1, used: false })).gift?.status === 'active' && (await shop({ action: 'giftuse', ...own, id: id1 })).gift?.status === 'used');
  ok('a voucher that was used can\'t be booked with', (await shop({ action: 'place', slug: own.slug, lines: [{ id: cut.id }], date: D, time: '16:30', ...Bp, gift: code1 })).order?.gift_id === null);
  ok('the business won\'t sell the other one', (await shop({ action: 'giftvoid', ...own, id: id2 })).gift?.status === 'void' && (await shop({ action: 'giftok', ...own, id: id2 })).error === 'late');
  mg = await shop({ action: 'mygifts', refs: [g2.ref] });
  ok('the buyer sees it won\'t happen', mg.gifts?.[0]?.state === 'void' && mg.gifts[0].code === null);
  const sold = await shop({ action: 'sellgift', ...own, amount: 5000, to: 'יעל', from: 'הצוות' });
  ok('sold at the counter: good at once, any sum, no phone needed', sold.gift?.status === 'active' && sold.gift.by_owner === true && /^[a-km-np-z2-9]{10}$/.test(sold.gift.code) && sold.gift.buyer_phone === null, sold);
  ok('a sum too small, a wrong phone, a service that isn\'t there', (await shop({ action: 'sellgift', ...own, amount: 5 })).error === 'amount' && (await shop({ action: 'sellgift', ...own, amount: 5000, phone: '12' })).error === 'phone' && (await shop({ action: 'sellgift', ...own, item: 1 })).error === 'item_gone');
  ok('only with the key', (await shop({ action: 'sellgift', slug: own.slug, key: 'nope', amount: 5000 })).error === 'wrong_key');
  const mo = await shop({ action: 'month', ...own, month: day(0).slice(0, 7) });
  ok('the month: two vouchers became good, one was used; the one never paid isn\'t there', mo.gifts?.sold?.length === 2 && mo.gifts.sold.some((x: any) => x.amount === 5000) && mo.gifts.used?.length === 1 && mo.gifts.used[0].amount === 20000 && !mo.gifts.sold.some((x: any) => x.amount === 25000), mo.gifts);
  await shop({ action: 'setup', ...own, mode: 'service', shop: { ...rules, gifts: { on: false, amounts: [] } } });
  ok('turned off: nobody can ask on the page', (await shop({ action: 'giftask', slug: own.slug, amount: 20000, ...A })).error === 'no_gifts' && (await shop({ action: 'catalog', slug: own.slug })).shop?.gifts === null);
  ok('...but a voucher already sold still opens', (await shop({ action: 'gift', slug: own.slug, code: sold.gift?.code })).state === 'active');
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
