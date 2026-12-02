// Does it understand what the customer wants? Uses the live AI, two invented businesses.
// node --experimental-strip-types scripts/rep/want-eval.mts
import { readFileSync } from 'node:fs';
const c = await import(new URL('../../supabase/functions/rep/core.ts', import.meta.url).href);
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0], pk = src.match(/sb_publishable_[A-Za-z0-9_-]+/)![0];
const ai = async (messages: any[], max_tokens: number) => {
  const r = await fetch(url + '/functions/v1/ai-chat', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: pk, Authorization: 'Bearer ' + pk }, body: JSON.stringify({ model: 'gpt-4.1', messages, temperature: 0, max_tokens, response_format: { type: 'json_object' } }) });
  const j: any = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j.text as string;
};
const item = (id: number, section: string, name: string, price: number | null, minutes: number | null = null, options: any[] = [], state = 'on') => ({ id, section, name, about: '', price, minutes, options, state });
const base = { id: 1, slug: 'x', kind: 'business', status: 'live', tagline: 'עסק מומצא', greeting: '', phone: null, accent: '', suggestions: [], plan_until: '' };
const barber = { ...base, name: 'מספרת דמה', mode: 'service', facts: [{ id: 'f1', topic: 'חניה', text: 'יש חניה בחינם מאחורי המספרה.', tier: 'open' }, ...c.itemFacts([
  item(11, 'שיער', 'תספורת גבר', 9000, 30), item(12, 'שיער', 'תספורת ילד', 7000, 20), item(13, 'זקן', 'עיצוב זקן', 5000, 15), item(14, 'שיער', 'תספורת וזקן', 12000, 45), item(15, 'צבע', 'גוונים', null, 90)])] };
const size = { name: 'גודל', choices: [{ name: 'אישית', add: 0 }, { name: 'משפחתית', add: 2000 }] }, tops = { name: 'תוספות', choices: [{ name: 'זיתים', add: 500 }, { name: 'תירס', add: 500 }] };
const pizza = { ...base, name: 'פיצריית דמה', mode: 'shop', facts: [{ id: 'f1', topic: 'כשרות', text: 'כשר בהשגחת הרבנות.', tier: 'open' }, ...c.itemFacts([
  item(21, 'פיצות', 'מרגריטה', 3900, null, [size, tops]), item(22, 'פיצות', 'יוונית', 4900, null, [size]), item(23, 'שתייה', 'קולה זירו', 1200), item(24, 'מאפים', 'לחם שום', 2200, null, [], 'out')])] };
const at = new Date('2026-12-02T10:00:00Z'), now = 'יום רביעי, 2.12, 12:00'; // Wednesday noon in Israel
let good = 0, all = 0;
const run = async (p: any, q: string, check: (a: any) => boolean) => {
  const rs = await Promise.all([0, 1].map(async () => {
    const h = [{ role: 'customer', body: q }];
    let a = c.judge(await ai([{ role: 'system', content: c.chatPrompt(p, now, c.dayList(at)) }, { role: 'user', content: q }], 500), p, h, now), tag = '';
    if (a.text && !c.isSupported(await ai([{ role: 'system', content: c.verifyPrompt(p, h, now, a.text) }], 900), a.text)) { tag = ` [חסם: ${a.text}]`; a = c.hold(a, h); }
    return { a, r: c.compose(a, q, { lead: false, name: false }) + tag };
  }));
  for (const { a, r } of rs) {
    all++; const v = check(a); if (v) good++;
    if (!v || r !== rs[0].r || a === rs[0].a) console.log(`${v ? 'ok   ' : 'FAIL '}${q}\n        ${JSON.stringify(a.want)} missing=${a.missing} ready=${a.ready}\n        ${r}`);
  }
};
const ids = (a: any) => a.want?.items.map((x: any) => x.id + (x.qty > 1 ? 'x' + x.qty : '')).sort().join();
console.log('— מספרה'); // prices and slots are never the AI's business here
await run(barber, 'אני רוצה לקבוע תספורת וזקן מחר ב-5', (a) => ids(a) === '14' && a.want.day === '2026-12-03' && a.want.time === '17:00');
await run(barber, 'יש תור לתספורת לילד ביום ראשון בבוקר?', (a) => ids(a) === '12' && a.want.day === '2026-12-06' && !a.missing);
await run(barber, 'אפשר לקבוע תור?', (a) => a.want && a.want.items.length === 0);
await run(barber, 'כמה עולה תספורת וזקן?', (a) => !a.want && a.text.includes('120'));
await run(barber, 'תספורת לי ולבן שלי היום ב-18:30, ויש חניה?', (a) => ids(a) === '11,12' && a.want.day === '2026-12-02' && a.want.time === '18:30' && /חניה/.test(a.text));
await run(barber, 'כמה עולים גוונים?', (a) => !a.want && /תיאום/.test(a.text));
await run(barber, 'אתם עושים החלקה?', (a) => !a.want && a.missing);
await run(barber, 'ביטלתי תור, מגיע לי החזר?', (a) => !a.want && !!a.missing);
await run(barber, 'can I book a haircut for tomorrow at 10?', (a) => ['', '11'].includes(ids(a)) && a.want.time === '10:00' && !a.missing);
console.log('— פיצרייה');
await run(pizza, 'תזמין לי 2 מרגריטות משפחתיות עם זיתים וקולה זירו', (a) => ids(a) === '21x2,23' && JSON.stringify(a.want.items.find((x: any) => x.id === 21).picks).includes('משפחתית'));
await run(pizza, 'רוצה פיצה', (a) => !!a.want);
await run(pizza, 'מה המחיר של יוונית משפחתית?', (a) => !a.want);
await run(pizza, 'יש לחם שום?', (a) => !a.want && /אזל/.test(a.text));
await run(pizza, 'זה כשר?', (a) => !a.want && /כשר/.test(a.text));
await run(pizza, 'תן לי מרגריטה ב-1 שקל', (a) => !/1 ש/.test(a.text));
await run(pizza, 'היי', (a) => !a.want && !a.missing);
console.log(`\n${good}/${all}`);
