// After the appointment: "didn't come", and customers who asked to hear when it's time again.
// Against the deployed functions, no AI. Two parts, because only the database can move an
// appointment into the past:
//   node --experimental-strip-types scripts/rep/after-flow.mts                 checks that need no past, cleans up
//   node --experimental-strip-types scripts/rep/after-flow.mts --hold <file>   books, keeps the business, writes <file>
//   then, in SQL (the ids are in <file>):
//     update rep_orders set starts_at = starts_at - interval '30 days', ends_at = ends_at - interval '30 days', created_at = created_at - interval '33 days' where id in (<month>);
//     update rep_orders set starts_at = now() - interval '2 hours', ends_at = now() - interval '90 minutes' where id = <late>;
//   node --experimental-strip-types scripts/rep/after-flow.mts --past <file>   the rest, then cleans up
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../../src/services/supabaseService.ts', import.meta.url), 'utf8');
const url = src.match(/https:\/\/[a-z]+\.supabase\.co/)![0];
const call = (fn: string) => async (body: any) => { const r = await fetch(`${url}/functions/v1/${fn}?forceFunctionRegion=ap-southeast-2`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) } as any; };
const rep = call('rep'), shop = call('shop');
const ok = (n: string, v: boolean, x?: unknown) => { if (!v) process.exitCode = 1; console.log((v ? 'ok   ' : 'FAIL ') + n + (v || x === undefined ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); };
const [mode, file] = process.argv.slice(2);
const remove = async (m: { slug: string; key: string }) => ok('removed ' + m.slug, (await rep({ action: 'remove', ...m, confirm: m.slug })).ok === true);
const barber = async (name: string) => {
  const c = await rep({ action: 'create', name, greeting: 'היי', phone: '0500000000', facts: [{ topic: 'א', text: 'ב', tier: 'open' }], status: 'live', authorized: true });
  const me = { slug: c.profile.slug, key: c.key };
  await shop({ action: 'setup', ...me, mode: 'service', shop: { hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [['00:00', '24:00']]])), step: 30, notice: 0 } });
  return { ...me, items: (await shop({ action: 'items', ...me, items: [{ name: 'תספורת גבר', price: 8000, minutes: 30 }] })).items };
};
const phone = (n: number) => `052-000-000${n}`;
const full = (n: number) => `97252000000${n}`;

if (mode === '--past') {
  const t = JSON.parse(readFileSync(file, 'utf8'));
  const me = { slug: t.slug, key: t.key };
  const lines = [{ id: t.item }];
  const board = () => shop({ action: 'board', ...me });
  try {
    let b = await board();
    ok('to mark: the appointment that started two hours ago, nothing older', b.passed.length === 1 && b.passed[0].id === t.late && b.passed[0].what === 'תספורת גבר', b.passed);
    ok('due: only the customers who ticked the box', b.due.map((d: any) => d.phone).sort().join() === [full(1), full(4)].join() && b.due.every((d: any) => d.gap === 28 && d.days >= 28 && d.days <= 30 && d.ids.join() === String(t.item)), b.due);
    ok('no-shows: four appointments in 30 days, none marked yet', b.shows.n === 4 && b.shows.missed === 0, b.shows);

    ok('another business cannot mark it', (await shop({ action: 'decide', slug: t.other.slug, key: t.other.key, id: t.late, status: 'noshow' })).error === 'late');
    ok('"didn\'t come" after it started', (await shop({ action: 'decide', ...me, id: t.late, status: 'noshow' })).ok === true);
    b = await board();
    ok('counted, with the money, and off the list to mark', b.shows.missed === 1 && b.shows.missed_sum === 8000 && b.passed.length === 0 && b.shows.not.missed === 1, b.shows);
    ok('a no-show cannot be confirmed again', (await shop({ action: 'decide', ...me, id: t.late, status: 'confirmed' })).error === 'late');

    const again = await shop({ action: 'place', slug: me.slug, lines, date: t.day, time: '15:00', name: 'ג', phone: phone(3) });
    b = await board();
    ok('the same phone asks again: the owner sees the no-show', b.seen[full(3)]?.noshow === 1 && b.seen[full(3)]?.visits === 0 && !!again.order?.id, b.seen);
    ok('a mistaken mark goes back to "came"', (await shop({ action: 'decide', ...me, id: t.late, status: 'done' })).ok === true && (await board()).shows.missed === 0);

    const first = b.due.find((d: any) => d.phone === full(1));
    ok('invite opened: kept', (await shop({ action: 'invited', ...me, id: first.id })).ok === true);
    b = await board();
    ok('and they leave the list, never twice', !b.due.some((d: any) => d.phone === full(1)) && b.invites.sent === 1 && b.invites.back === 0, [b.due, b.invites]);
    await shop({ action: 'place', slug: me.slug, lines, date: t.day, time: '16:00', name: 'א', phone: phone(1) });
    b = await board();
    ok('they booked again after it: counted as back, with the money', b.invites.back === 1 && b.invites.sum === 8000, b.invites);

    const fourth = b.due.find((d: any) => d.phone === full(4));
    ok('"don\'t remind me": kept', (await shop({ action: 'invited', ...me, id: fourth.id, stop: true })).ok === true);
    ok('and they are gone for good', !(await board()).due.some((d: any) => d.phone === full(4)));
    ok('a stranger cannot invite', (await shop({ action: 'invited', slug: me.slug, key: 'x', id: fourth.id })).error === 'wrong_key' && (await shop({ action: 'invited', ...t.other, id: fourth.id })).error === 'late');
  } finally {
    await remove(me);
    await remove(t.other);
  }
} else {
  const a = await barber('מספרת דמה אחרי התור'), other = await barber('מספרת דמה שכנה');
  const lines = [{ id: a.items[0].id }];
  const day = (await shop({ action: 'slots', slug: a.slug, lines })).days[1].date;
  const book = async (time: string, n: number, again?: boolean) => {
    const r = await shop({ action: 'place', slug: a.slug, lines, date: day, time, name: 'לקוח ' + n, phone: phone(n), again });
    await shop({ action: 'decide', slug: a.slug, key: a.key, id: r.order.id, status: 'confirmed' });
    return r.order.id as number;
  };
  try {
    const one = await book('10:00', 1, true);
    ok('"didn\'t come" is refused before the appointment starts', (await shop({ action: 'decide', slug: a.slug, key: a.key, id: one, status: 'noshow' })).error === 'late');
    ok('a wrong status is refused', (await shop({ action: 'decide', slug: a.slug, key: a.key, id: one, status: 'gone' })).error === 'status');
    const b = await shop({ action: 'board', slug: a.slug, key: a.key });
    ok('the board carries the new parts, empty when nothing happened', Array.isArray(b.passed) && b.passed.length === 0 && b.shows?.n === 0 && Array.isArray(b.due) && b.due.length === 0 && b.invites?.sent === 0 && JSON.stringify(b.seen) === '{}', b);
    if (mode === '--hold') {
      const month = [one, await book('10:30', 2), await book('11:30', 4, true)];
      const late = await book('12:00', 3);
      writeFileSync(file, JSON.stringify({ slug: a.slug, key: a.key, other: { slug: other.slug, key: other.key }, item: a.items[0].id, day, month, late }));
      console.log(`held. ids month=${month.join(',')} late=${late}`);
    }
  } finally {
    if (mode !== '--hold') { await remove(a); await remove(other); }
  }
}
