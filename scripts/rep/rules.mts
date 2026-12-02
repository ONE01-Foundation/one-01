// Rule checks for the digital representative (no network).
// node --experimental-strip-types scripts/rep/rules.mts
const c = await import(new URL('../../supabase/functions/rep/core.ts', import.meta.url).href);
const ok = (n: string, v: boolean) => console.log((v ? 'ok   ' : 'FAIL ') + n);
const p = { id: 1, slug: 'x', kind: 'business', status: 'live', name: 'סטודיו נועם', tagline: '', greeting: '', phone: '972501234567', accent: '', suggestions: [], plan_until: '', facts: [
  { id: '1', topic: 'מחיר שיעור', text: 'שיעור ניסיון עולה 1,250 ש"ח', tier: 'open' },
  { id: '2', topic: 'שעות', text: 'פתוח 09:00-19:30', tier: 'open' },
  { id: '3', topic: 'הנחות', text: 'עד 15% לוותיקים', tier: 'ask' }] };
const j = (reply: string, t = 'כמה עולה?') => c.judge(JSON.stringify({ text: reply, facts: ['1'] }), p, [{ role: 'customer', body: t }], 'יום רביעי 2.12, 18:00');
ok('approved price passes, comma or not', !j('השיעור עולה 1250 ש"ח').missing && !j('1,250 ש"ח').missing);
ok('invented price is replaced and becomes an owner question', j('השיעור עולה 900 ש"ח').missing && j('900').missing === 'כמה עולה?' && j('900').text === '');
ok('hours: 9:00 = 09:00 = 9, 19:30 ok, 20:00 blocked', !j('פתוח מ-9:00 עד 19:30').missing && !j('מ-9').missing && j('עד 20:00').missing);
ok('a number only in an "ask first" fact is blocked', j('יש 15% הנחה').missing);
ok('the customer may be quoted back', !j('רשמתי 4 משתתפים', 'אנחנו 4').missing);
ok('computed totals are blocked', j('שניים יעלו 2500').missing);
ok('phones: many writings, one form', ['050-123-4567', '+972 50 123 4567', '0501234567'].every((x) => c.normalizePhone(x) === '972501234567') && c.normalizePhone('12345') === null && c.normalizePhone('03-1234567') === '97231234567');
ok('phone found in a sentence; dropped in demo', c.findPhone('תחזרו אליי 052-7654321 בבקשה') === '972527654321' && !/\d/.test(c.dropPhones('תחזרו אליי 052-7654321')));
ok('a price is not a phone', c.findPhone('זה 1250 שקל') === null);
ok('slug: latin kept, hebrew neutral, valid', /^[a-z0-9][a-z0-9-]{2,39}$/.test(c.makeSlug('Studio Noam!', 'ab12cd')) && c.makeSlug('סטודיו', 'ab12cd') === 'one-ab12cd');
ok('facts cleaned: empty topic out, bare "ask" topic kept', c.cleanFacts([{ topic: 'a', text: 'b' }, { topic: '', text: 'x' }, { topic: 'זמינות', tier: 'ask' }]).length === 2);

const cit = c.judge(JSON.stringify({ text: 'x', facts: ['nope'] }), p, [{ role: 'customer', body: 'q' }], '');
ok('citing a fact that does not exist (or is "ask first") drops the text', cit.text === '' && cit.missing === 'q' && c.judge(JSON.stringify({ text: 'x', facts: ['3'] }), p, [{ role: 'customer', body: 'q' }], '').text === '');
const V = (parts: any) => c.isSupported(JSON.stringify({ parts }), 'עולה 60. מתאים למתחילים.');
ok('checker: a skipped part, an added part or a broken verdict all block', !V([{ part: 'עולה 60.', verdict: 'said' }]) && !V([{ part: 'עולה 60.', verdict: 'said' }, { part: 'מתאים למתחילים.', verdict: 'added' }]) && !V([]) && !c.isSupported('oops', 'x') && V([{ part: 'עולה 60.', verdict: 'said' }, { part: 'מתאים למתחילים.', verdict: 'said' }]));
ok('a booking request is a lead and not also a question', c.judge(JSON.stringify({ text: '', missing: 'יש מקום?', ready: true }), p, [{ role: 'customer', body: 'אני רוצה לקבוע' }], '').missing === null);
const K = { text: '', missing: null, ready: false, name: null, need: null };
ok('fixed sentences: language follows the customer', /owner/.test(c.compose({ ...K, missing: 'q' }, 'is there a shower?', {})) && /владельцу/.test(c.compose({ ...K, missing: 'q' }, 'есть душ?', {})) && /בעלים/.test(c.compose(K, '?', {})));
ok('request: asks for the name once', c.compose({ ...K, ready: true }, 'לקבוע', { lead: false, name: false }).includes('איך קוראים') && !c.compose({ ...K, ready: true, name: 'דנה' }, 'לקבוע', { lead: false }).includes('איך קוראים'));

const items = [{ id: 12, section: 'תספורות', name: 'תספורת וזקן', about: '', price: 12000, minutes: 45, state: 'on', options: [] }, { id: 13, section: 'פיצות', name: 'מרגריטה', about: 'גבינה', price: 5990, minutes: null, state: 'out', options: [{ name: 'גודל', choices: [{ name: 'גדולה', add: 1000 }] }] }];
const shop = { ...p, mode: 'service', facts: [...p.facts, ...c.itemFacts(items)] };
ok('catalog as facts: price, length, options, sold out', c.itemFacts(items)[0].text === 'תספורת וזקן: 120 ₪. 45 דקות' && c.itemFacts(items)[1].text === 'מרגריטה: 59.90 ₪. גבינה. גודל: גדולה (תוספת 10 ₪). אזל כרגע');
const w = (want: object, text = '') => c.judge(JSON.stringify({ text, facts: [], ready: true, want }), shop, [{ role: 'customer', body: 'תור לתספורת וזקן מחר ב-5' }], '');
const full = w({ items: [{ id: 'i12', qty: 1, picks: [] }, { id: 'i99', qty: 1 }, { id: '1' }], day: '2026-12-03', time: '17:00' });
ok('want: unknown items dropped, date and time kept, no "owner will approve" next to a card', full.want.items.length === 1 && full.want.items[0].id === 12 && full.want.time === '17:00' && full.ready === false && full.missing === null);
ok('want: nonsense date and time vanish', w({ items: [], day: 'מחר', time: '5' }).want.day === null && w({ items: [], day: 'מחר', time: '5' }).want.time === null);
ok('want only where the business sells', c.judge(JSON.stringify({ want: { items: [] } }), p, [{ role: 'customer', body: 'x' }], '').want === null && !c.chatPrompt(p, '').includes('want') && c.chatPrompt(shop, '', 'D').includes('want'));
ok('want: fixed sentence, and a held text does not become an owner question', c.compose(full, 'תור', { lead: false, name: false }).includes('למטה') && !c.compose(full, 'תור', { lead: false, name: false }).includes('לאישור') && c.hold(full, [{ role: 'customer', body: 'יש מקום?' }]).missing === null);
ok('an invented price for a catalog item is still blocked', c.judge(JSON.stringify({ text: 'תספורת וזקן עולה 90 ₪', facts: ['i12'] }), shop, [{ role: 'customer', body: 'כמה?' }], '').text === '' && c.judge(JSON.stringify({ text: 'תספורת וזקן עולה 120 ₪', facts: ['i12'] }), shop, [{ role: 'customer', body: 'כמה?' }], '').text !== '');
ok('dates are handed over, not worked out', c.dayList(new Date('2026-12-02T20:00:00Z')).startsWith('היום, יום רביעי=2026-12-02 | מחר, יום חמישי=2026-12-03'));

/* ── answers without the AI ── */
const cat = [{ id: 12, section: '', name: 'תספורת וזקן', about: '', price: 12000, minutes: 45, state: 'on', options: [] }, { id: 13, section: '', name: 'מרגריטה', about: '', price: 3900, minutes: null, state: 'on', options: [{ name: 'גודל', choices: [{ name: 'משפחתית', add: 2000 }] }] }, { id: 14, section: '', name: 'גוונים', about: '', price: null, minutes: 90, state: 'out', options: [] }];
const pr = (q: string, f: any[] = []) => c.priceOf(q, cat, f)?.text ?? null;
ok('price without AI: exact catalog name, real price', pr('כמה עולה תספורת וזקן?') === 'תספורת וזקן: 120 ₪, 45 דקות.' && pr('מה המחיר של מרגריטה') === 'מרגריטה: 39 ₪, לפני תוספות.' && pr('היי, כמה עולים הגוונים') === 'גוונים: המחיר בתיאום, 90 דקות (אזל כרגע).');
ok('a price question that fits several items gets all of them', pr('כמה עולה תספורת?') === 'תספורת וזקן: 120 ₪, 45 דקות.' && c.priceOf('כמה עולה תספורת לילד', [...cat, { ...cat[0], id: 15, name: 'תספורת ילד', price: 7000, minutes: 20 }], []).text === 'תספורת ילד: 70 ₪, 20 דקות.' && c.priceOf('כמה עולה תספורת', [...cat, { ...cat[0], id: 15, name: 'תספורת ילד', price: 7000, minutes: 20 }], []).text === 'תספורת וזקן: 120 ₪, 45 דקות.\nתספורת ילד: 70 ₪, 20 דקות.' && c.priceOf('כמה עולות הפיצות', [{ ...cat[1], section: 'פיצות' }], []).text.startsWith('מרגריטה: 39'));
ok('one word that does not fit, and it goes the long way', [pr('כמה עולה תספורת וזקן ויש חניה?'), pr('כמה עולה לי אם אני סטודנט'), pr('כמה עולה מרגריטה משפחתית'), pr('תספורת וזקן'), pr('כמה עולה?')].every((x) => x === null));
ok('a sale or a condition in the facts is never skipped', pr('כמה עולה מרגריטה?', [{ id: 'f1', topic: 'מבצע', text: 'ביום ראשון מרגריטה ב-29 ש"ח', tier: 'open' }]) === null);
ok('only a bare hello or thanks is small talk', c.smallTalk('היי!!')?.text === 'היי, במה אפשר לעזור?' && c.smallTalk('Thank you')?.text === "You're welcome." && c.smallTalk('היי, כמה עולה?') === null && c.smallTalk('אוקיי') === null);
const qp = { ...p, facts: [{ id: 'f1', topic: 'חניה', text: 'אין חניה ברחוב. יש חניון בתשלום ליד.', tier: 'open' }] };
ok('only a whole fact is a quote, never one sentence of it', c.isQuote('אין חניה ברחוב, יש חניון בתשלום ליד', qp) && c.isQuote('חניה: אין חניה ברחוב. יש חניון בתשלום ליד.', qp) && !c.isQuote('יש חניון בתשלום ליד.', qp) && !c.isQuote('חניה ברחוב', qp));
const A = (text: string, x: object = {}) => ({ text, cited: [], missing: null, ready: false, name: null, need: null, want: null, ...x });
ok('kept for the next person: a plain fact', c.keepable(A('יש חניה חינם.'), 'יש חניה?') && c.keepable(A('א-ה 9-19.'), 'מתי פתוחים?') && c.keepable(A('', { want: { items: [], day: null, time: null } }), 'אני רוצה לקבוע תור'));
ok('never kept: what depends on now, on who asks, or on an open question', !c.keepable(A('כן, עד 21:00.'), 'אתם פתוחים?') && !c.keepable(A('היום עד 19:00.'), 'מתי פתוחים?') && !c.keepable(A('בשמחה', { name: 'דנה' }), 'x') && !c.keepable(A('x'), 'קוראים לי דנה, יש חניה?') && !c.keepable(A('x', { missing: 'y' }), 'x') && !c.keepable(A('', { want: { items: [], day: '2026-12-04', time: null } }), 'תור') && !c.keepable(A('', { want: { items: [], day: null, time: null } }), 'תור עכשיו') && !c.keepable(A('x'), 'אפשר לחזור אליי ל-0520000000'));
ok('any change in the facts changes the key', c.basis(qp) !== c.basis({ ...qp, facts: [{ ...qp.facts[0], text: 'יש חניה.' }] }) && c.askKey('יש חניה?') === c.askKey(' יש  חניה '));
const rd = (parts: object[], t: string) => c.reading(JSON.stringify({ parts }), t);
ok('a lone "yes" asks for a slower look, an invention is out at once', rd([{ part: 'כן,', verdict: 'added' }, { part: 'יש חניה', verdict: 'said' }], 'כן, יש חניה') === 'yes' && rd([{ part: 'כן', verdict: 'added' }], 'כן') === 'no' && rd([{ part: 'יש חניה', verdict: 'said' }, { part: 'והיא זולה', verdict: 'added' }], 'יש חניה והיא זולה') === 'no');
ok('"tomorrow at 5" is ready for one date only', c.keepable(A('', { want: { items: [], day: '2026-12-04', time: '17:00' } }), 'תספורת מחר ב-5') && c.dayBound('תספורת מחר ב-5') && c.dayBound('ביום ראשון') && !c.dayBound('יש חניה?') && !c.keepable(A('יש מקום', { want: { items: [], day: '2026-12-04', time: null } }), 'מחר?'));
