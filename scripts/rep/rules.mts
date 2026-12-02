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
