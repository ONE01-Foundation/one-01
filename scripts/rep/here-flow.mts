// The link in the owner's reminder: the customer sees the appointment (never a name or phone),
// says "I'll come" or cancels, and the hour is free again. Against the deployed functions, no AI.
// Cleans up after itself.  node --experimental-strip-types scripts/rep/here-flow.mts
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
  // always open, so the test runs at any hour
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['00:00', '24:00']]])), step: 30, notice: 0, address: 'הדוגמה 1' } });
  return { ...me, items: (await shop({ action: 'items', ...me, items: [{ name: 'תספורת גבר', price: 8000, minutes: 30 }] })).items };
};
const who = { name: 'דנה', phone: '052-000-0000' };
try {
  const a = await barber('מספרת דמה לתזכורת'), other = await barber('מספרת דמה אחרת');
  const lines = [{ id: a.items[0].id }];
  const day = (await shop({ action: 'slots', slug: a.slug, lines })).days[1].date;
  const free = async (t: string) => (await shop({ action: 'slots', slug: a.slug, lines })).days.find((d: any) => d.date === day).slots.includes(t);
  const booked = await shop({ action: 'place', slug: a.slug, lines, date: day, time: '10:00', ...who });
  ok('booked', !!booked.order?.id && !(await free('10:00')), booked);

  const row = (await shop({ action: 'board', slug: a.slug, key: a.key })).next.find((o: any) => o.id === booked.order.id);
  ok('the owner\'s board carries a code for the reminder link', /^\d+\.[0-9a-f]{20}$/.test(row?.here ?? ''), row);
  const code = row.here;

  const seen = await shop({ action: 'here', slug: a.slug, code });
  ok('the link shows what, when, where and how much', seen.what === 'תספורת גבר' && seen.total === 8000 && seen.starts_at === booked.order.starts_at && seen.address === 'הדוגמה 1' && seen.can === true && seen.coming_at === null, seen);
  ok('and never who: no name, no phone', !JSON.stringify(seen).includes('דנה') && !JSON.stringify(seen).includes('97252') && !('name' in seen) && !('phone' in seen), seen);

  const [id, sig] = code.split('.');
  ok('a changed code opens nothing', (await shop({ action: 'here', slug: a.slug, code: `${id}.${'0'.repeat(20)}` })).s === 404 && (await shop({ action: 'here', slug: a.slug, code: `${Number(id) + 1}.${sig}` })).s === 404);
  ok('the code works only with its own business', (await shop({ action: 'here', slug: other.slug, code })).s === 404);

  const yes = await shop({ action: 'here', slug: a.slug, code, answer: 'yes' });
  ok('"I\'ll come" is kept', !!yes.coming_at && yes.status === 'new' && yes.can === true, yes);
  const after = (await shop({ action: 'board', slug: a.slug, key: a.key })).next.find((o: any) => o.id === booked.order.id);
  ok('and the owner sees it', after?.coming_at === yes.coming_at, after);

  ok('no reminder was opened yet', after?.reminded_at === null, after);
  ok('a stranger cannot mark a reminder', (await shop({ action: 'reminded', slug: a.slug, key: 'x', id: booked.order.id })).error === 'wrong_key');
  ok('another business cannot mark this one', (await shop({ action: 'reminded', ...other, id: booked.order.id })).error === 'late');
  const sent = await shop({ action: 'reminded', slug: a.slug, key: a.key, id: booked.order.id });
  const marked = (await shop({ action: 'board', slug: a.slug, key: a.key })).next.find((o: any) => o.id === booked.order.id);
  ok('the owner opened a reminder: kept, and on the board', !!sent.reminded_at && marked?.reminded_at === sent.reminded_at, [sent, marked]);

  const gone = await shop({ action: 'here', slug: a.slug, code, answer: 'cancel' });
  ok('cancel from the link', gone.status === 'cancelled' && gone.can === false, gone);
  ok('the hour is free again', await free('10:00'));
  ok('a second cancel is too late', (await shop({ action: 'here', slug: a.slug, code, answer: 'cancel' })).error === 'late');
  ok('the customer\'s own list says cancelled too', (await shop({ action: 'mine', refs: [booked.ref] })).orders[0]?.status === 'cancelled');
  ok('no reminder for a cancelled appointment', (await shop({ action: 'reminded', slug: a.slug, key: a.key, id: booked.order.id })).error === 'late');

  const done = await shop({ action: 'place', slug: a.slug, lines, date: day, time: '11:00', ...who });
  const doneCode = (await shop({ action: 'board', slug: a.slug, key: a.key })).next.find((o: any) => o.id === done.order.id).here;
  await shop({ action: 'decide', slug: a.slug, key: a.key, id: done.order.id, status: 'done' });
  const closed = await shop({ action: 'here', slug: a.slug, code: doneCode });
  ok('an appointment that already happened cannot be changed from the link', closed.can === false && (await shop({ action: 'here', slug: a.slug, code: doneCode, answer: 'cancel' })).error === 'late' && (await shop({ action: 'here', slug: a.slug, code: doneCode, answer: 'yes' })).coming_at === null, closed);

  const demo = await shop({ action: 'catalog', slug: 'barber-example' });
  ok('the demo still sells', demo.mode === 'service' && demo.items.length > 0);
} finally {
  for (const m of made) ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
}
