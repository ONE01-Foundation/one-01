// shop — what a business sells, its calendar, and the requests customers send.
//   public:  catalog · slots · place · mine · cancel · times · move · wait · leave · here (the link in a reminder: "I'll come", another time, or cancel) · paid · classes · join · declare · gift · giftask · mygifts · giftpaid
//   owner:   board · customers · setup · item · items · drop · parse · decide · reminded · invited · review · book · unbook · shift · block · unblock · unwait · partner · partnered · card · punch · uncard · note · import · deposit · class · unclass · recap · enroll · month · sellgift · giftok · giftvoid · giftuse · health · unhealth   (slug + management key)
// A health declaration: the business writes its own questions (`shop.health`), for some services or all, good for a
// period. The customer answers from the page or the reminder link (`declare`); only the business reads the answers
// (`health`), and the page is told only whether one is still needed. Deleted two years after it was signed.
// A gift voucher: sold at the business (`sellgift`, good at once), or asked for on the page (`giftask`) and paid through
// the business's own link, then turned on by the business (`giftok`). Good for five years; the link (`gift`) shows what
// it is for, never who bought it. Booked with it, the business sees it and marks it used (`giftuse`).
// A group class: the owner opens sessions (`class`, once or every week) with a number of places; each session holds
// the instructor's time. A customer takes a place (`join`); that place is an ordinary appointment pointing at the
// session, so reminders, cancelling, no-shows and punch cards work as for any appointment. The database counts
// the places (a trigger locks the session), so the last one can't be taken twice. A place can't move to another
// hour: it is cancelled, and another session is joined. `month` = what took place in a month, for the accountant.
// The business may set a cancellation policy (`cutoff` hours): after that a customer can't cancel or move a confirmed
// appointment alone. A note is the owner's own line about a customer, never shown to them. `block` with `until` = a vacation.
// A deposit is paid through the business's own payment link: the customer says they paid (`paid`), the owner marks
// that it arrived (`deposit`). ONE never sees the payment. `import` keeps the names and phones of the business's
// customers from its old system (and its notes); nobody is messaged. The waitlist offers only hours that opened
// after somebody joined it, for their services and their person.
// A punch card is sold by hand and paid at the business; what it used is counted from the calendar (rules.ts `punches`).
// A team: every person sits on a chair of their own (`seat`), with their own hours and the services they don't do.
// A customer picks a person or "anybody"; moving keeps the same person. Each person can have a calendar link of their own.
// `book` is an appointment the owner made by phone or in person (once, or a regular every few weeks): the same
// calendar, so nothing is booked twice, but never counted as a request through ONE.
// An appointment can move instead of being cancelled: a customer to a free time within the hours, the owner to
// any time nothing else holds. The old hour is let go only when the new one is held.
// A wanted hour that isn't free is counted (which hour, never who), and partners are asked for the same service.
// After an appointment the owner may mark "didn't come". A customer who ticked "tell me when it's time again"
// shows up on the owner's board when their usual gap has passed; the owner invites by WhatsApp, by hand.
//   GET ?cal=<slug>.<secret>[.<seat>]   the owner's calendar (or one person's), for Google or Apple
// Prices, sums and free times come from rules.ts and the database, never from
// the AI or from what the browser sends. No card details, no online payment.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'
import {
  addDays, type Answer, type Booked, type Busy, type Card, chairs, cleanAnswers, cleanItem, cleanShop, closest, covers, customers, type Dealt, days, depositOf, type Done, due, freeAt, freeSeats, gaps, giftCode, giftState, giftUntil, healthDue, history, ics, instant, invites, isGiftCode, type Item, lockAt, locked, missed, missing, money, monthGifts, monthOf, opened, openNow, type Voucher,
  PARSE_PROMPT, parsedItems, passed, priceLines, type Priced, punches, seatsOf, type Served, type Shop, shows, slotsOn, spanDays, staffName, toAsk, total, twin, type Visit, type Wait, waitWho, wall, week, weekly, weekOf,
} from './rules.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const DAY = 86400
type Body = Record<string, unknown>
class Fail extends Error {
  code: string
  status: number
  constructor(code: string, status = 400) {
    super(code)
    this.code = code
    this.status = status
  }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } })
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
// deno-lint-ignore no-explicit-any
async function must(q: PromiseLike<{ data: any; error: { message: string } | null }>): Promise<any> {
  const { data, error } = await q
  if (error) {
    console.error('[shop] db', error.message)
    throw new Fail('server', 500)
  }
  return data
}
const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.split(String.fromCharCode(0)).join('').trim().slice(0, max) : '')
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const hit = (bucket: string, seconds: number, max: number): Promise<boolean> => must(db.rpc('rep_hit', { p_bucket: bucket, p_seconds: seconds, p_limit: max }))
async function limit(bucket: string, seconds: number, max: number) {
  if (!(await hit(bucket, seconds, max))) throw new Fail('slow_down', 429)
}
const now = () => new Date().toISOString()
function phoneOf(v: unknown): string | null {
  const d = String(v ?? '').replace(/\D/g, '')
  const n = d.startsWith('972') ? d : d.startsWith('0') ? '972' + d.slice(1) : ''
  return /^972(5\d{8}|7\d{8}|[23489]\d{7})$/.test(n) ? n : null
}
const photo = (path: string | null) => (path ? db.storage.from('rep-media').getPublicUrl(path).data.publicUrl as string : null)

interface P { id: number; slug: string; name: string; status: string; plan_until: string; key_hash: string; mode: 'service' | 'shop' | null; shop: Shop }
async function bySlug(slug: unknown): Promise<P> {
  const p = await must(db.from('rep_profiles').select('id, slug, name, status, plan_until, key_hash, mode, shop').eq('slug', clip(slug, 40)).maybeSingle())
  if (!p) throw new Fail('not_found', 404)
  return { ...p, shop: cleanShop(p.shop) }
}
const active = (p: P) => !!p.mode && ['live', 'demo'].includes(p.status) && new Date(p.plan_until).getTime() >= Date.now()
async function selling(slug: unknown): Promise<P> {
  const p = await bySlug(slug)
  if (!active(p)) throw new Fail('inactive', 403)
  return p
}
async function owned(b: Body, ip: string): Promise<P> {
  await limit(`own:${ip}`, 60, 120)
  const p = await bySlug(b.slug)
  if (p.status === 'web' || (await sha(clip(b.key, 100))) !== p.key_hash) {
    await limit(`bad:${ip}`, 3600, 20)
    throw new Fail('wrong_key', 403)
  }
  return p
}
const itemsOf = async (id: number): Promise<Item[]> =>
  (await must(db.from('rep_items').select('id, kind, section, name, about, price, minutes, options, state, photo, cap').eq('profile_id', id).order('id').limit(300)))
    // deno-lint-ignore no-explicit-any
    .map((x: any) => ({ ...x, photo: photo(x.photo) }))
// what holds a chair: appointments, blocks and class sessions (the people in a class don't, their session does)
const busyOf = async (p: P, from: Date, to: Date): Promise<(Busy & { id: number })[]> =>
  await must(
    db.from('rep_orders').select('id, starts_at, ends_at, seat').eq('profile_id', p.id).in('kind', ['booking', 'block', 'class']).is('class_id', null).in('status', ['new', 'confirmed', 'done'])
      .lt('starts_at', to.toISOString()).gt('ends_at', from.toISOString()).limit(2000),
  )
const span = (date: string): [Date, Date] => [new Date(Date.parse(`${date}T00:00:00Z`) - DAY * 1000), new Date(Date.parse(`${date}T00:00:00Z`) + 2 * DAY * 1000)]
const ORDER = 'id, kind, lines, total, open_total, starts_at, ends_at, seat, how, address, name, phone, note, reply, status, created_at, via, coming_at, reminded_at, by_owner, series, cancelled_by, moved_from, moved_at, deposit, deposit_said_at, deposit_at, class_id, cap, gift_id'
/** Places taken in these sessions: requests waiting for a yes hold one too. */
async function placesIn(ids: number[]): Promise<Record<number, number>> {
  if (ids.length === 0) return {}
  const rows = await must(db.from('rep_orders').select('class_id').in('class_id', ids.slice(0, 300)).in('status', ['new', 'confirmed', 'done']).limit(20000)) as { class_id: number }[]
  const out: Record<number, number> = {}
  for (const r of rows) out[r.class_id] = (out[r.class_id] ?? 0) + 1
  return out
}

/* ───────── another time for the same appointment ───────── */

interface Held { id: number; kind: string; status: string; starts_at: string; ends_at: string; seat: number; lines: { id?: number }[]; class_id?: number | null }
const HELD = 'id, kind, status, starts_at, ends_at, seat, lines, class_id'
const movable = (o: Held | null): o is Held => !!o && o.kind === 'booking' && ['new', 'confirmed'].includes(o.status) && Date.parse(o.starts_at) > Date.now()
/** A place in a class moves only by joining another session. */
const noClass = (o: { class_id?: number | null } | null) => { if (o?.class_id) throw new Fail('class', 409) }
const lengthOf = (o: Held) => Math.round((Date.parse(o.ends_at) - Date.parse(o.starts_at)) / 60_000)
const idsOf = (o: Held) => (o.lines ?? []).map((l) => Number(l.id)).filter((x) => x > 0)
/** A customer's appointment stays with the same person unless they pick another one who does all of it; without a team any chair will do. */
function whoFor(p: P, o: Held, seat = 0) {
  if (seat && p.shop.staff.length) {
    const who = chairs(p.shop, idsOf(o), seat)
    if (who.length === 0) throw new Fail('staff')
    return who
  }
  return p.shop.staff.some((s) => s.seat === o.seat) ? chairs(p.shop, [], o.seat) : chairs(p.shop)
}
/** Free times for this appointment. Its own hour doesn't count as taken, so it can also shift by a little. */
async function timesFor(p: P, o: Held, seat = 0) {
  const at = new Date()
  const who = whoFor(p, o, seat)
  const busy = (await busyOf(p, at, new Date(at.getTime() + (p.shop.ahead + 2) * DAY * 1000))).filter((x) => x.id !== o.id)
  // with a team: everybody who does all of it, so the customer can move to another person too
  const staff = p.shop.staff.length ? chairs(p.shop, idsOf(o)).map((c) => ({ seat: c.seat, name: staffName(p.shop, c.seat) })) : []
  const mine = seat || o.seat
  return { minutes: lengthOf(o), now: o.starts_at, seat: p.shop.staff.length ? mine : 0, was: o.seat, who: staffName(p.shop, mine), staff, days: days(p.shop, lengthOf(o), busy, at, 14, who) }
}
/** Moves it and keeps everything else; one update, so the old hour is let go only when the new one is held. */
async function moveTo(p: P, o: Held, b: Body, by: 'customer' | 'business') {
  const date = clip(b.date, 10)
  const time = clip(b.time, 5)
  const start = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? instant(date, Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) : null
  if (!start) throw new Fail('time')
  const at = new Date()
  const length = lengthOf(o)
  const end = new Date(start.getTime() + length * 60_000)
  const busy = (await busyOf(p, ...span(date))).filter((x) => x.id !== o.id)
  let seats: number[]
  // a customer gets what anybody could book now; the owner may write any hour, as in `book`, and may hand it to another person
  if (by === 'customer') {
    const who = whoFor(p, o, Number(b.seat) || 0)
    if (date > addDays(wall(at).date, p.shop.ahead) || !slotsOn(date, p.shop, length, busy, at, who).includes(time)) throw new Fail('taken', 409)
    seats = freeAt(who, busy, date, time, length)
  } else {
    if (start.getTime() < at.getTime() - DAY * 1000 || date > addDays(wall(at).date, 400)) throw new Fail('time')
    const to = Number(b.seat) || 0
    if (to && !seatsOf(p.shop).includes(to)) throw new Fail('staff')
    seats = freeSeats(busy, to ? [to] : p.shop.staff.length ? [o.seat] : seatsOf(p.shop), start.getTime(), end.getTime())
  }
  seats.sort((a, z) => Number(z === o.seat) - Number(a === o.seat))
  const same = start.getTime() === Date.parse(o.starts_at)
  if (same && seats[0] === o.seat) return await must(db.from('rep_orders').select(ORDER).eq('id', o.id).single())
  for (const seat of seats) {
    // only the person changed: the hour, the reminder and "I'll come" still hold. A customer's change still tells the owner.
    const { data, error } = await db.from('rep_orders').update(same ? { seat, updated_at: now(), ...(by === 'customer' ? { moved_from: o.starts_at, moved_at: now() } : {}) } : {
      starts_at: start.toISOString(), ends_at: end.toISOString(), seat, moved_from: o.starts_at, moved_at: by === 'customer' ? now() : null,
      coming_at: null, reminded_at: null, updated_at: now(), // "I'll come" and the reminder were for the old hour
    }).eq('id', o.id).in('status', ['new', 'confirmed']).select(ORDER).maybeSingle()
    if (error?.code === '23P01') continue // somebody was faster for that chair
    if (error) {
      console.error('[shop] move', error.message)
      throw new Fail('server', 500)
    }
    if (!data) throw new Fail('late', 409)
    return data
  }
  throw new Fail('taken', 409)
}

/* ───────── partners ───────── */

const pairOf = (id: number) => `from_id.eq.${id},to_id.eq.${id}`
async function partnersOf(id: number): Promise<number[]> {
  const rows = await must(db.from('rep_partners').select('from_id, to_id').eq('status', 'on').or(pairOf(id)).limit(20)) as { from_id: number; to_id: number }[]
  return rows.map((r) => (r.from_id === id ? r.to_id : r.from_id))
}

/** The same service on the same day at businesses this one agreed with, with their own prices and free times. */
async function elsewhere(p: P, lines: Priced[], date: string, time: string | null, at: Date) {
  const ids = await partnersOf(p.id)
  if (ids.length === 0) return []
  const [them, stock] = await Promise.all([
    must(db.from('rep_profiles').select('id, slug, name, status, plan_until, mode, shop, key_hash').in('id', ids).eq('mode', 'service').eq('status', p.status).gt('plan_until', now())) as Promise<P[]>,
    must(db.from('rep_items').select('id, profile_id, kind, section, name, about, price, minutes, options, state, cap').in('profile_id', ids).eq('state', 'on').limit(600)) as Promise<(Item & { profile_id: number })[]>,
  ])
  const found = await Promise.all(them.map(async (raw) => {
    const t: P = { ...raw, shop: cleanShop(raw.shop as unknown as Body) }
    const items = twin(lines.map((l) => l.name), stock.filter((i) => i.profile_id === t.id))
    if (!items || date > addDays(wall(at).date, t.shop.ahead)) return null
    const length = items.reduce((n, i) => n + (i.minutes ?? 0), 0)
    const times = closest(slotsOn(date, t.shop, length, await busyOf(t, ...span(date)), at, chairs(t.shop, items.map((i) => i.id))), time)
    if (times.length === 0) return null
    return {
      slug: t.slug, name: t.name, address: t.shop.address, ids: items.map((i) => i.id), what: items.map((i) => i.name).join(' + '), minutes: length,
      price: items.some((i) => i.price === null) ? null : items.reduce((n, i) => n + (i.price ?? 0), 0), date, times,
    }
  }))
  return found.filter((x) => x !== null).slice(0, 3)
}

const REFS = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => clip(x, 32)).filter((x) => /^[0-9a-f]{32}$/.test(x)).slice(0, 5)
/** Booked after all, here or at the partner they were sent to: then it isn't lost. */
async function settle(p: P, via: number | null, refs: string[]) {
  if (refs.length === 0) return
  await must(db.from('rep_misses').update({ status: 'won' }).in('ref', refs).eq('profile_id', p.id).eq('status', 'open'))
  if (via) await must(db.from('rep_misses').update({ status: 'sent' }).in('ref', refs).eq('profile_id', via).eq('status', 'open'))
}

async function place(b: Body, ip: string) {
  const p = await selling(b.slug)
  await limit(`order:${ip}`, DAY, 12)
  await limit(`orders:${p.id}`, DAY, 300)
  const lines = priceLines(b.lines, await itemsOf(p.id))
  if (typeof lines === 'string') throw new Fail(lines)
  const demo = p.status === 'demo' // a demo isn't the business, so it keeps nobody's details
  const name = demo ? 'ניסיון' : clip(b.name, 60)
  const phone = demo ? null : phoneOf(b.phone)
  if (!name) throw new Fail('name')
  if (!demo && !phone) throw new Fail('phone')
  const length = lines.reduce((n, l) => n + l.minutes, 0)
  const t = total(lines)
  const at = new Date()
  const asked = Number(b.seat) || 0 // a person they chose; 0 = anybody
  const who = chairs(p.shop, lines.map((l) => l.id), asked)
  if (length > 0 && asked && who.length === 0) throw new Fail('staff')
  // who sent them, only if the two really agreed
  const by = clip(b.by, 40)
  const sender = by ? await must(db.from('rep_profiles').select('id').eq('slug', by).maybeSingle()) : null
  const via: number | null = sender && (await partnersOf(p.id)).includes(sender.id) ? sender.id : null
  const refs = REFS(b.miss)
  const ref = hex(crypto.getRandomValues(new Uint8Array(20)))
  // a gift voucher of this business that is still good: the business sees it on the appointment (and marks it used there)
  const voucher = !demo && isGiftCode(b.gift) ? await must(db.from('rep_gifts').select('id, status, until').eq('code', String(b.gift)).eq('profile_id', p.id).maybeSingle()) : null
  const row: Body = {
    profile_id: p.id, ref_hash: await sha(ref), kind: length > 0 ? 'booking' : 'order', lines, total: t.sum, open_total: t.open,
    name, phone, note: demo ? '' : clip(b.note, 300), via,
    again_ok: !demo && length > 0 && b.again === true, // only a box the customer ticked
    gift_id: voucher && giftState(voucher, wall(at).date) === 'active' ? voucher.id : null,
  }
  const date = clip(b.date, 10)
  const time = clip(b.time, 5)
  const chosen = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) && date <= addDays(wall(at).date, p.shop.ahead)
  const start = chosen ? instant(date, Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) : null

  if (length > 0) {
    if (!start) throw new Fail('time')
    const busy = await busyOf(p, ...span(date))
    if (!slotsOn(date, p.shop, length, busy, at, who).includes(time)) throw new Fail('taken', 409)
    const end = new Date(start.getTime() + length * 60_000)
    Object.assign(row, { starts_at: start.toISOString(), ends_at: end.toISOString(), status: p.shop.auto ? 'confirmed' : 'new', deposit: demo ? 0 : depositOf(p.shop) })
    for (const seat of freeAt(who, busy, date, time, length)) {
      const { data, error } = await db.from('rep_orders').insert({ ...row, seat }).select(ORDER).single()
      if (!error) {
        await settle(p, via, refs)
        return await told(p, b, ref, data)
      }
      if (error.code !== '23P01') { // anything but "somebody was faster"
        console.error('[shop] book', error.message)
        throw new Fail('server', 500)
      }
    }
    throw new Fail('taken', 409)
  }

  const how = b.how === 'delivery' ? 'delivery' : 'pickup'
  if ((how === 'delivery' && !p.shop.delivery) || (how === 'pickup' && !p.shop.pickup)) throw new Fail('how')
  if (how === 'delivery') {
    if (t.sum < p.shop.min) throw new Fail('min')
    row.address = demo ? 'כתובת לניסיון' : clip(b.address, 160)
    if (!row.address) throw new Fail('address')
    row.total = t.sum + p.shop.fee
    if (p.shop.fee > 0) row.lines = [...lines, { id: 0, name: 'משלוח', qty: 1, picks: [], each: p.shop.fee, sum: p.shop.fee, minutes: 0 }]
  }
  if (start) {
    if (!slotsOn(date, p.shop, 0, [], at).includes(time)) throw new Fail('time')
    row.starts_at = start.toISOString()
  } else if (!openNow(p.shop, at)) throw new Fail('closed_now', 409)
  return await told(p, b, ref, await must(db.from('rep_orders').insert({ ...row, how }).select(ORDER).single()))
}

/* ───────── group classes ───────── */

const SESSION = 'id, lines, total, open_total, starts_at, ends_at, seat, cap, status, series'
/**
 * A place in a session: an appointment pointing at it, at the session's price and hour. The database refuses
 * the place when the session is full or gone. `owner`: the business enrolls somebody (confirmed, no deposit,
 * also right after it started, for somebody who walked in).
 */
async function join(b: Body, ip: string, owner: P | null) {
  const p = owner ?? await selling(b.slug)
  if (!owner) {
    await limit(`order:${ip}`, DAY, 12)
    await limit(`orders:${p.id}`, DAY, 300)
  }
  const c = await must(db.from('rep_orders').select(SESSION).eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'class').maybeSingle())
  const first = Date.now() + (owner ? -DAY * 1000 : p.shop.notice * 60_000)
  if (!c || c.status !== 'confirmed' || Date.parse(c.starts_at) <= first) throw new Fail('gone', 409)
  const demo = p.status === 'demo'
  const name = demo ? 'ניסיון' : clip(b.name, 60)
  const phone = demo ? null : clip(b.phone, 20) ? phoneOf(b.phone) : null
  if (!name) throw new Fail('name')
  if (!demo && !phone && (!owner || clip(b.phone, 20))) throw new Fail('phone')
  const ref = owner ? null : hex(crypto.getRandomValues(new Uint8Array(20)))
  const { data, error } = await db.from('rep_orders').insert({
    profile_id: p.id, ref_hash: ref ? await sha(ref) : null, kind: 'booking', class_id: c.id, lines: c.lines, total: c.total, open_total: c.open_total,
    starts_at: c.starts_at, ends_at: c.ends_at, seat: c.seat, name, phone, note: owner || demo ? '' : clip(b.note, 300),
    status: owner || p.shop.auto ? 'confirmed' : 'new', by_owner: !!owner, deposit: owner || demo ? 0 : depositOf(p.shop),
    again_ok: !owner && !demo && b.again === true,
  }).select(ORDER).single()
  if (error) {
    if (error.message.includes('class_full')) throw new Fail('full', 409)
    if (error.message.includes('class_gone')) throw new Fail('gone', 409)
    if (error.code === '23505') throw new Fail('already', 409) // that phone has a place in it already
    console.error('[shop] join', error.message)
    throw new Fail('server', 500)
  }
  if (owner) return { order: data, here: await hereCode(p, data.id) }
  return await told(p, b, ref as string, data)
}

/** The owner opens sessions of a class: once, or every few weeks. A time the instructor already holds is skipped and named. */
async function openClass(p: P, b: Body) {
  if (p.mode !== 'service') throw new Fail('not_service')
  const items = await itemsOf(p.id)
  const lines = priceLines([{ id: Number(b.item) || 0, qty: 1, picks: [] }], items, true)
  if (typeof lines === 'string') throw new Fail(lines)
  const it = items.find((x) => x.id === lines[0].id)!
  const length = lines[0].minutes
  const cap = Math.round(Number(b.cap ?? it.cap))
  if (!Number.isFinite(cap) || cap < 1 || cap > 200) throw new Fail('cap')
  const date = clip(b.date, 10)
  const time = clip(b.time, 5)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Fail('time')
  const asked = Number(b.seat) || 0 // who teaches it; 0 = whoever does it and is free
  if (asked && !seatsOf(p.shop).includes(asked)) throw new Fail('staff')
  const who = chairs(p.shop, [it.id], asked)
  await limit(`book:${p.id}`, DAY, 300)
  const every = Math.min(8, Math.max(0, Math.round(Number(b.every) || 0)))
  const count = every ? Math.min(26, Math.max(1, Math.round(Number(b.count) || 1))) : 1
  const series = count > 1 ? hex(crypto.getRandomValues(new Uint8Array(8))) : null
  const t = total(lines)
  const at = new Date()
  const made: { id: number; starts_at: string; seat: number }[] = []
  const skipped: { date: string; why: 'taken' | 'time' }[] = []
  for (let k = 0; k < count; k++) {
    const d = addDays(date, k * 7 * every)
    const start = instant(d, Number(time.slice(0, 2)) * 60 + Number(time.slice(3)))
    if (!start || start.getTime() < at.getTime() || d > addDays(wall(at).date, 400)) { skipped.push({ date: d, why: 'time' }); continue }
    const end = new Date(start.getTime() + length * 60_000)
    const order = asked ? [asked] : [...new Set([...freeAt(who, await busyOf(p, ...span(d)), d, time, length), ...who.map((c) => c.seat), ...(who.length ? [] : seatsOf(p.shop))])]
    let row: { id: number; starts_at: string; seat: number } | null = null
    for (const seat of order) {
      if (row) break
      const { data, error } = await db.from('rep_orders').insert({
        profile_id: p.id, kind: 'class', lines, total: t.sum, open_total: t.open, starts_at: start.toISOString(), ends_at: end.toISOString(),
        seat, cap, status: 'confirmed', by_owner: true, series, note: clip(b.note, 300),
      }).select('id, starts_at, seat').single()
      if (!error) row = data
      else if (error.code !== '23P01') {
        console.error('[shop] class', error.message)
        throw new Fail('server', 500)
      }
    }
    if (row) made.push(row)
    else skipped.push({ date: d, why: 'taken' })
  }
  if (made.length === 0) throw new Fail(skipped[0]?.why ?? 'taken', 409)
  return { made, skipped, series }
}

/** Leaves a line in the conversation it came from, so the owner sees the request where it was made. */
// deno-lint-ignore no-explicit-any
async function told(p: P, b: Body, ref: string, o: any) {
  const token = clip(b.token, 80)
  if (token) {
    const c = await must(db.from('rep_conversations').select('id').eq('token_hash', await sha(token)).eq('profile_id', p.id).maybeSingle())
    if (c) {
      const w = o.starts_at ? wall(new Date(o.starts_at)) : null
      const text = `${o.class_id ? 'נשלחה הרשמה לשיעור' : o.kind === 'booking' ? 'נשלחה בקשה לתור' : 'נשלחה הזמנה'}:${o.lines.map((l: { name: string; qty: number; picks: string[] }) => `${l.qty > 1 ? `${l.qty} × ` : ''}${l.name}${l.picks.length ? ` (${l.picks.join(', ')})` : ''}`).join(', ')}. ` +
        `${w ? `${w.date.split('-').reverse().join('.')} ${w.time}${o.kind === 'booking' && staffName(p.shop, o.seat) ? `, אצל ${staffName(p.shop, o.seat)}` : ''}. ` : ''}${money(o.total)}${o.open_total ? ' ועוד בתיאום' : ''}.`
      await must(db.from('rep_messages').insert({ conversation_id: c.id, role: 'rep', body: text.slice(0, 1900) }))
      if (o.phone) await must(db.from('rep_conversations').update({ customer_name: o.name, customer_phone: o.phone, last_at: now() }).eq('id', c.id))
    }
  }
  // the business asks for a health declaration first, and this phone has no good one here
  const health = o.kind === 'booking' && o.phone && p.shop.health.q.length ? healthMark(p.shop, o, (await lastHealth([p.id], [o.phone])).get(`${p.id}:${o.phone}`), new Date()) === 'need' : false
  return { ref, order: o, auto: p.shop.auto, health }
}

async function parse(p: P, b: Body) {
  const text = clip(b.text, 12000)
  if (text.length < 6) throw new Fail('too_short')
  await limit(`menu:${p.id}`, DAY, 30)
  await limit('ai:all', DAY, 4000)
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}` },
    body: JSON.stringify({
      model: 'gpt-6-luna', reasoning_effort: 'none', max_completion_tokens: 7000, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: PARSE_PROMPT }, { role: 'user', content: text }],
    }),
    signal: AbortSignal.timeout(80000),
  })
  const d = await r.json().catch(() => null)
  if (!r.ok) {
    console.error('[shop] openai', r.status, d?.error?.message)
    throw new Fail('ai', 502)
  }
  console.log(`[shop] tokens menu in=${d.usage?.prompt_tokens} out=${d.usage?.completion_tokens}`)
  return parsedItems(String(d.choices?.[0]?.message?.content ?? ''), text, p.mode === 'service' ? 'service' : 'product')
}

const CARD = 'id, phone, name, items, what, total, price, manual, until, created_at, closed_at'
const openCards = async (p: P): Promise<Card[]> => await must(db.from('rep_cards').select(CARD).eq('profile_id', p.id).is('closed_at', null).order('created_at', { ascending: false }).limit(500))

/** The owner sells a card at the business. A new one for the same phone closes the one before. */
async function sell(p: P, b: Body) {
  const phone = phoneOf(b.phone)
  const name = clip(b.name, 60)
  if (!phone) throw new Fail('phone')
  if (!name) throw new Fail('name')
  const want = [...new Set((Array.isArray(b.items) ? b.items : []).map(Number).filter((x) => Number.isInteger(x) && x > 0))].slice(0, 10)
  const items = (await itemsOf(p.id)).filter((i) => want.includes(i.id) && i.kind === 'service')
  if (items.length === 0) throw new Fail('item_gone')
  const count = Math.round(Number(b.total))
  if (!Number.isFinite(count) || count < 1 || count > 100) throw new Fail('total')
  const price = b.price === null || b.price === undefined || b.price === '' ? 0 : Math.round(Number(b.price))
  if (!Number.isFinite(price) || price < 0 || price > 100_000_000) throw new Fail('price')
  const today = wall(new Date()).date
  const until = clip(b.until, 10) || null
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || !Number.isFinite(Date.parse(until)) || until < today || until > addDays(today, 3 * 366))) throw new Fail('time')
  await limit(`card:${p.id}`, DAY, 200)
  await must(db.from('rep_cards').update({ closed_at: now() }).eq('profile_id', p.id).eq('phone', phone).is('closed_at', null))
  const { data, error } = await db.from('rep_cards').insert({
    profile_id: p.id, phone, name, items: items.map((i) => i.id), what: items.map((i) => i.name).join(' / ').slice(0, 300), total: count, price, until,
  }).select(CARD).single()
  if (error?.code === '23505') throw new Fail('late', 409) // sold twice at the same moment
  if (error) throw new Fail('server', 500)
  return data as Card
}

/* ───────── a health declaration ───────── */

interface Last { id: number; at: string; yes: boolean }
/** Each phone's last declaration at this business: when, and whether anything in it was a yes or a note. */
async function lastHealth(profileIds: number[], phones: string[]): Promise<Map<string, Last>> {
  const out = new Map<string, Last>()
  if (!phones.length || !profileIds.length) return out
  const rows = await must(db.from('rep_health').select('id, profile_id, phone, answers, more, created_at').in('profile_id', [...new Set(profileIds)].slice(0, 50)).in('phone', [...new Set(phones)].slice(0, 400))
    .order('created_at', { ascending: false }).limit(2000)) as { id: number; profile_id: number; phone: string; answers: Answer[]; more: string; created_at: string }[]
  for (const r of rows) {
    const k = `${r.profile_id}:${r.phone}`
    if (!out.has(k)) out.set(k, { id: r.id, at: r.created_at, yes: r.answers.some((a) => a.yes) || !!r.more.trim() })
  }
  return out
}
type Mark = 'need' | 'ok' | 'flag' | null
/** For an upcoming appointment: is a declaration asked for, and is there a good one. 'flag': there is, with something in it. */
function healthMark(shop: Shop, o: { kind: string; status: string; phone: string | null; lines: { id?: number }[] }, last: Last | undefined, at: Date): Mark {
  if (o.kind !== 'booking' || !o.phone || !['new', 'confirmed'].includes(o.status) || !shop.health.q.length) return null
  const ids = (o.lines ?? []).map((l) => Number(l.id)).filter((x) => x > 0)
  if (shop.health.items.length && !ids.some((id) => shop.health.items.includes(id))) return null
  if (healthDue(shop, ids, last?.at ?? null, at)) return 'need'
  return last?.yes ? 'flag' : 'ok'
}

/* ───────── gift vouchers ───────── */

const GIFT = 'id, code, amount, items, what, from_name, to_name, greeting, buyer_name, buyer_phone, until, status, by_owner, paid_said_at, active_at, used_at, created_at'
/** What a voucher is for: a sum, or one service or product at today's price. A customer picks only what the business offers. */
async function voucherOf(p: P, b: Body, owner: boolean): Promise<{ amount: number | null; items: number[]; what: string }> {
  const id = Number(b.item) || 0
  if (id) {
    const it = (await itemsOf(p.id)).find((x) => x.id === id && x.state === 'on')
    if (!it || (!owner && it.price === null)) throw new Fail('item_gone')
    return { amount: it.price, items: [it.id], what: it.name }
  }
  const amount = Math.round(Number(b.amount))
  if (!Number.isFinite(amount) || amount < 10_00 || amount > 10_000_00) throw new Fail('amount')
  if (!owner && !p.shop.gifts.amounts.includes(amount)) throw new Fail('amount')
  return { amount, items: [], what: '' }
}
async function newGift(p: P, b: Body, v: { amount: number | null; items: number[]; what: string }, status: 'asked' | 'active', owner: boolean, ref?: string) {
  await limit(`gifts:${p.id}`, DAY, 200)
  const buyer = clip(b.name, 60)
  const phone = clip(b.phone, 20) ? phoneOf(b.phone) : null
  if (clip(b.phone, 20) && !phone) throw new Fail('phone')
  if (!owner && (!buyer || !phone)) throw new Fail(buyer ? 'phone' : 'name')
  const today = wall(new Date()).date
  for (let i = 0; i < 3; i++) { // a code that already exists (1 in 10^15) gets another
    const { data, error } = await db.from('rep_gifts').insert({
      profile_id: p.id, code: giftCode(crypto.getRandomValues(new Uint8Array(10))), ref_hash: ref ? await sha(ref) : null, ...v,
      from_name: clip(b.from, 60), to_name: clip(b.to, 60), greeting: clip(b.greeting, 300), buyer_name: buyer, buyer_phone: phone,
      until: giftUntil(today), status, by_owner: owner, active_at: status === 'active' ? now() : null,
    }).select(GIFT).single()
    if (!error) return data
    if (error.code !== '23505') { console.error('[shop] gift', error.message); throw new Fail('server', 500) }
  }
  throw new Fail('server', 500)
}
/** A voucher as its holder sees it: no buyer, no phone. */
// deno-lint-ignore no-explicit-any
const giftView = (g: any, today: string) => ({ code: g.code, amount: g.amount, items: g.items, what: g.what, to: g.to_name, from: g.from_name, greeting: g.greeting, until: g.until, state: giftState(g, today) })

/** A calendar link: the whole business, or one person's (a different secret, so it opens nothing else). */
const calSecret = async (p: P, seat = 0) => (await sha(`cal:${p.key_hash}${seat ? `:${seat}` : ''}`)).slice(0, 32)
const calLink = async (p: P, seat = 0) => `${Deno.env.get('SUPABASE_URL')}/functions/v1/shop?cal=${p.slug}.${await calSecret(p, seat)}${seat ? `.${seat}` : ''}`
/** The code in the reminder link: it opens one appointment, and dies when the management key changes. */
const hereCode = async (p: P, id: number) => `${id}.${(await sha(`here:${id}:${p.key_hash}`)).slice(0, 20)}`

async function route(b: Body, ip: string): Promise<unknown> {
  switch (b.action) {
    /* ───────── public ───────── */
    case 'catalog': {
      await limit(`cat:${ip}`, 60, 60)
      const p = await bySlug(b.slug)
      if (!p.mode || !['live', 'demo'].includes(p.status)) return { mode: null, items: [] }
      const { hours, pickup, delivery, fee, min, area, address, auto, cutoff } = p.shop
      // the names the owner wrote, and what each one doesn't do; their hours show up as free times
      const staff = p.mode === 'service' ? p.shop.staff.map((s) => ({ seat: s.seat, name: s.name, not: s.not })) : []
      // a deposit is asked only with the business's own link to pay it; the link itself is shown after booking
      // the health questions are the business's own and not secret; the answers are
      const health = p.mode === 'service' && p.shop.health.q.length ? p.shop.health : null
      const gifts = p.shop.gifts.on && p.status === 'live' ? { amounts: p.shop.gifts.amounts, pay: !!p.shop.pay } : null
      return { mode: p.mode, demo: p.status === 'demo', open: openNow(p.shop, new Date()), shop: { hours, pickup, delivery, fee, min, area, address, auto, cutoff, deposit: p.mode === 'service' ? depositOf(p.shop) : 0, health, gifts }, staff, items: (await itemsOf(p.id)).filter((x) => x.state !== 'off') }
    }
    case 'slots': {
      await limit(`slots:${ip}`, 60, 60)
      const p = await selling(b.slug)
      const lines = priceLines(b.lines, await itemsOf(p.id))
      if (typeof lines === 'string') throw new Fail(lines)
      const length = lines.reduce((n, l) => n + l.minutes, 0)
      const at = new Date()
      const asked = Number(b.seat) || 0
      const who = chairs(p.shop, lines.map((l) => l.id), asked)
      // nobody on the team does all of these together
      if (length > 0 && who.length === 0) return { minutes: length, days: [], nobody: true }
      const busy = length > 0 ? await busyOf(p, at, new Date(at.getTime() + (p.shop.ahead + 2) * DAY * 1000)) : []
      const free = days(p.shop, length, busy, at, 14, who)
      const day = clip(b.day, 10)
      const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.time)) ? String(b.time) : null
      // one person was asked for: another person may still be free, so that hour isn't lost and no partner is offered
      if (asked || length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || day > addDays(wall(at).date, 60)) return { minutes: length, days: free }
      // they asked for one certain time. Is it there?
      const there = free.find((x) => x.date === day)?.slots ?? (day <= addDays(wall(at).date, p.shop.ahead) ? slotsOn(day, p.shop, length, busy, at, who) : [])
      const why = missing(p.shop, day, time, there, length, at)
      if (!why) return { minutes: length, days: free }
      const ref = hex(crypto.getRandomValues(new Uint8Array(16)))
      const [others, counted] = await Promise.all([
        elsewhere(p, lines, day, time, at),
        // one person looking for an hour is one, however many hours they try today; a demo has no customers to miss
        p.status === 'live' ? hit(`miss:${p.id}:${ip}`, DAY, 1) : false,
      ])
      if (counted) await must(db.from('rep_misses').insert({ profile_id: p.id, ref, kind: why, date: day, time, price: total(lines).sum }))
      return { minutes: length, days: free, why, others, miss: counted ? ref : undefined }
    }
    case 'place':
      return await place(b, ip)
    case 'classes': { // the sessions of group classes ahead and the places left in each; never who is in them
      await limit(`slots:${ip}`, 60, 60)
      const p = await selling(b.slug)
      const at = new Date()
      const rows = await must(db.from('rep_orders').select(SESSION).eq('profile_id', p.id).eq('kind', 'class').eq('status', 'confirmed')
        .gt('starts_at', new Date(at.getTime() + p.shop.notice * 60_000).toISOString()).lt('starts_at', instant(addDays(wall(at).date, p.shop.ahead + 1), 0)!.toISOString())
        .order('starts_at').limit(300)) as { id: number; lines: { id: number; name: string }[]; total: number; open_total: boolean; starts_at: string; ends_at: string; seat: number; cap: number }[]
      const item = Number(b.item) || 0
      const list = (item ? rows.filter((r) => r.lines[0]?.id === item) : rows).slice(0, 100)
      const taken = await placesIn(list.map((r) => r.id))
      return {
        classes: list.map((r) => ({
          id: r.id, item: r.lines[0]?.id ?? 0, what: r.lines.map((l) => l.name).join(' + '), starts_at: r.starts_at, ends_at: r.ends_at,
          who: staffName(p.shop, r.seat), price: r.total, open: r.open_total, cap: r.cap, left: Math.max(0, r.cap - (taken[r.id] ?? 0)),
        })),
      }
    }
    case 'join':
      return await join(b, ip, null)
    case 'mine': {
      await limit(`mine:${ip}`, 60, 40)
      const refs = (Array.isArray(b.refs) ? b.refs : []).slice(0, 20).map((r) => clip(r, 80)).filter(Boolean)
      if (refs.length === 0) return { orders: [] }
      const hashes = await Promise.all(refs.map(sha))
      const rows = await must(db.from('rep_orders').select(`${ORDER}, profile_id, ref_hash, rep_profiles!inner(slug, name, phone, status, shop)`).in('ref_hash', hashes))
      // only for businesses that ask for a declaration
      // deno-lint-ignore no-explicit-any
      const asking = rows.filter((o: any) => o.phone && cleanShop(o.rep_profiles.shop ?? {}).health.q.length)
      // deno-lint-ignore no-explicit-any
      const lasts = await lastHealth(asking.map((o: any) => o.profile_id), asking.map((o: any) => o.phone))
      const at = new Date()
      // lock_at: from when only the business can change it (its cancellation policy)
      return {
        // deno-lint-ignore no-explicit-any
        orders: rows.map(({ ref_hash, rep_profiles, profile_id, ...o }: any) => {
          const shop = cleanShop(rep_profiles.shop ?? {})
          // only whether one is needed and the questions; what was answered is never sent back
          const health = Date.parse(o.starts_at ?? '') > at.getTime() ? healthMark(shop, o, lasts.get(`${profile_id}:${o.phone}`), at) : null
          return {
            ...o, ref: refs[hashes.indexOf(ref_hash)], slug: rep_profiles.slug, business: rep_profiles.name, business_phone: rep_profiles.status === 'live' ? rep_profiles.phone : null, lock_at: lockAt(shop, o),
            pay: o.deposit > 0 && !o.deposit_at && ['new', 'confirmed'].includes(o.status) ? shop.pay || null : null, // the business's own payment page
            health: health === 'need' ? 'need' : health ? 'done' : null, health_q: health === 'need' ? shop.health.q : undefined,
          }
        }),
      }
    }
    case 'paid': { // the customer says they paid the deposit through the business's link; only the business can say it arrived
      await limit(`mine:${ip}`, 60, 40)
      const done = await must(db.from('rep_orders').update({ deposit_said_at: now() }).eq('ref_hash', await sha(clip(b.ref, 80))).gt('deposit', 0).is('deposit_said_at', null)
        .in('status', ['new', 'confirmed']).select('deposit_said_at'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true, deposit_said_at: done[0].deposit_said_at }
    }
    case 'cancel': {
      await limit(`mine:${ip}`, 60, 40)
      const o = await must(db.from('rep_orders').select('id, kind, status, starts_at, profile_id').eq('ref_hash', await sha(clip(b.ref, 80))).in('status', ['new', 'confirmed']).maybeSingle())
      if (!o) throw new Fail('late', 409)
      if (o.kind === 'booking' && o.status === 'confirmed') {
        const shop = cleanShop((await must(db.from('rep_profiles').select('shop').eq('id', o.profile_id).single())).shop ?? {})
        if (locked(shop, o, new Date())) throw new Fail('cutoff', 409)
      }
      const done = await must(db.from('rep_orders').update({ status: 'cancelled', cancelled_by: 'customer', updated_at: now() }).eq('id', o.id).in('status', ['new', 'confirmed']).select('id'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true }
    }
    case 'times': // another time for something booked from this browser
    case 'move': {
      await limit(`mine:${ip}`, 60, 40)
      const p = await bySlug(b.slug)
      const o = await must(db.from('rep_orders').select(`${HELD}, profile_id`).eq('ref_hash', await sha(clip(b.ref, 80))).eq('profile_id', p.id).maybeSingle())
      noClass(o)
      if (!movable(o)) throw new Fail('late', 409)
      if (!active(p)) throw new Fail('inactive', 403)
      if (locked(p.shop, o, new Date())) throw new Fail('cutoff', 409)
      if (b.action === 'times') return await timesFor(p, o, Number(b.seat) || 0)
      await limit(`move:${ip}`, DAY, 20)
      return { order: await moveTo(p, o, b, 'customer') }
    }
    case 'wait': { // the day is full: hear about it if somebody cancels
      const p = await selling(b.slug)
      await limit(`wait:${ip}`, DAY, 10)
      const lines = priceLines(b.lines, await itemsOf(p.id))
      if (typeof lines === 'string') throw new Fail(lines)
      const minutes = lines.reduce((n, l) => n + l.minutes, 0)
      const date = clip(b.date, 10)
      const today = wall(new Date()).date
      if (minutes < 5 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || date < today || date > addDays(today, p.shop.ahead)) throw new Fail('time')
      // the person they asked for, if any: then only that person's hours are news to them
      const seat = Number(b.seat) || 0
      if (seat && chairs(p.shop, lines.map((l) => l.id), seat).length === 0) throw new Fail('staff')
      if (p.status === 'demo') return { ok: true, demo: true } // nobody's details are kept in a demo
      const name = clip(b.name, 60)
      const phone = phoneOf(b.phone)
      if (!name) throw new Fail('name')
      if (!phone) throw new Fail('phone')
      const ids = lines.map((l) => l.id).join(',').slice(0, 200).replace(/,$/, '')
      // what was free when they joined: an hour that was already there and they didn't take is not news
      const had = slotsOn(date, p.shop, Math.min(1200, minutes), await busyOf(p, ...span(date)), new Date(), waitWho(p.shop, { ids, seat })).slice(0, 200).join(',') // ≤ 1199 chars
      const ref = hex(crypto.getRandomValues(new Uint8Array(20)))
      await must(db.from('rep_waits').upsert({
        profile_id: p.id, ref_hash: await sha(ref), what: lines.map((l) => l.name).join(' + ').slice(0, 300), ids,
        minutes: Math.min(1200, minutes), date, name, phone, seat, had, created_at: now(),
      }, { onConflict: 'profile_id,date,phone' }))
      return { ok: true, ref }
    }
    case 'here': { // from the owner's reminder: what, when, and "I'll come" or cancel. No name or phone is shown.
      await limit(`here:${ip}`, 3600, 60)
      const p = await bySlug(b.slug)
      const code = clip(b.code, 40)
      const id = Number(code.split('.')[0]) || 0
      if (!id || code !== await hereCode(p, id)) throw new Fail('not_found', 404)
      const row = await must(db.from('rep_orders').select('id, kind, seat, lines, total, open_total, starts_at, ends_at, status, coming_at, again_ok, phone, class_id').eq('id', id).eq('profile_id', p.id).eq('kind', 'booking').maybeSingle())
      if (!row) throw new Fail('not_found', 404)
      if (b.answer === 'times' || b.answer === 'move') noClass(row)
      const open = ['new', 'confirmed'].includes(row.status) && Date.parse(row.starts_at) > Date.now()
      // the business's policy: close to the appointment, only the business changes it
      const late = () => { if (locked(p.shop, row, new Date())) throw new Fail('cutoff', 409) }
      if (b.answer === 'yes' && open) row.coming_at = (await must(db.from('rep_orders').update({ coming_at: now() }).eq('id', id).select('coming_at').single())).coming_at
      if (b.answer === 'times' || b.answer === 'move') { // another time instead of cancelling
        if (!open) throw new Fail('late', 409)
        if (!active(p)) throw new Fail('inactive', 403)
        late()
        if (b.answer === 'times') return await timesFor(p, row, Number(b.seat) || 0)
        await limit(`move:${ip}`, DAY, 20)
        Object.assign(row, await moveTo(p, row, b, 'customer'))
      }
      if (b.answer === 'cancel') {
        if (!open) throw new Fail('late', 409)
        late()
        await must(db.from('rep_orders').update({ status: 'cancelled', cancelled_by: 'customer', updated_at: now() }).eq('id', id))
        row.status = 'cancelled'
      }
      // the customer's own yes to hearing when it's time again (somebody who booked by phone never saw the box); a no is for every appointment of that phone
      if (b.answer === 'again' || b.answer === 'noagain') {
        if (!['new', 'confirmed', 'done'].includes(row.status) || !row.phone) throw new Fail('late', 409)
        if (b.answer === 'again') await must(db.from('rep_orders').update({ again_ok: true }).eq('id', id))
        else await must(db.from('rep_orders').update({ again_ok: false }).eq('profile_id', p.id).eq('phone', row.phone))
        row.again_ok = b.answer === 'again'
      }
      // the customer's own punch card, when this appointment is one of its services: how many are left
      const card = row.phone ? await must(db.from('rep_cards').select(CARD).eq('profile_id', p.id).eq('phone', row.phone).is('closed_at', null).maybeSingle()) as Card | null : null
      const used = card && covers(card, row)
        ? punches(card, await must(db.from('rep_orders').select('id, phone, lines, starts_at, status').eq('profile_id', p.id).eq('phone', row.phone).eq('kind', 'booking')
          .in('status', ['confirmed', 'done']).gte('starts_at', card.created_at).limit(500)), new Date())
        : null
      const mark = open && p.shop.health.q.length ? healthMark(p.shop, row, row.phone ? (await lastHealth([p.id], [row.phone])).get(`${p.id}:${row.phone}`) : undefined, new Date()) : null
      return {
        health: mark === 'need' ? 'need' : mark ? 'done' : null, health_q: mark === 'need' ? p.shop.health.q : undefined,
        business: p.name, address: p.shop.address, what: row.lines.map((l: { name: string }) => l.name).join(' + '), total: row.total, open_total: row.open_total, starts_at: row.starts_at,
        who: staffName(p.shop, row.seat), status: row.status, coming_at: row.coming_at, can: open && row.status !== 'cancelled', class: !!row.class_id, lock_at: lockAt(p.shop, row), locked: open && locked(p.shop, row, new Date()), again_ok: row.again_ok, can_again: !!row.phone && ['new', 'confirmed', 'done'].includes(row.status),
        card: card && used ? { what: card.what, total: card.total, used: used.used, until: card.until } : null,
      }
    }
    case 'leave': {
      await limit(`mine:${ip}`, 60, 40)
      await must(db.from('rep_waits').delete().eq('ref_hash', await sha(clip(b.ref, 80))))
      return { ok: true }
    }
    case 'declare': { // a health declaration for an upcoming appointment: from the page it was booked on (ref), or the reminder link (code)
      await limit(`declare:${ip}`, DAY, 20)
      let p: P
      // deno-lint-ignore no-explicit-any
      let o: any
      if (b.ref) {
        o = await must(db.from('rep_orders').select('id, kind, status, phone, starts_at, rep_profiles!inner(slug)').eq('ref_hash', await sha(clip(b.ref, 80))).maybeSingle())
        if (!o) throw new Fail('late', 409)
        p = await bySlug(o.rep_profiles.slug)
      } else {
        p = await bySlug(b.slug)
        const code = clip(b.code, 40)
        const id = Number(code.split('.')[0]) || 0
        if (!id || code !== await hereCode(p, id)) throw new Fail('not_found', 404)
        o = await must(db.from('rep_orders').select('id, kind, status, phone, starts_at').eq('id', id).eq('profile_id', p.id).maybeSingle())
      }
      if (!o || o.kind !== 'booking' || !o.phone || !['new', 'confirmed'].includes(o.status) || Date.parse(o.starts_at ?? '') < Date.now()) throw new Fail('late', 409)
      const q = p.shop.health.q
      if (!q.length) throw new Fail('no_health')
      const answers = cleanAnswers(q, b.answers)
      if (!answers) throw new Fail('answers') // the questions changed since the page was opened
      const name = clip(b.name, 60)
      if (name.length < 2) throw new Fail('name')
      if (b.agree !== true) throw new Fail('agree')
      const row = await must(db.from('rep_health').insert({ profile_id: p.id, phone: o.phone, name, answers, more: clip(b.more, 500), order_id: o.id }).select('created_at').single())
      return { ok: true, at: row.created_at }
    }
    case 'gift': { // a voucher somebody received: what it is for and until when. Nobody's phone.
      await limit(`gift:${ip}`, 3600, 60)
      const p = await bySlug(b.slug)
      if (!isGiftCode(b.code)) throw new Fail('not_found', 404)
      const g = await must(db.from('rep_gifts').select(GIFT).eq('code', String(b.code)).eq('profile_id', p.id).maybeSingle())
      if (!g || g.status === 'asked' || g.status === 'void') throw new Fail('not_found', 404)
      return { business: p.name, address: p.shop.address, ...giftView(g, wall(new Date()).date) }
    }
    case 'giftask': { // a voucher asked for on the page: paid to the business, turned on by the business
      const p = await selling(b.slug)
      if (!p.shop.gifts.on || p.status !== 'live') throw new Fail('no_gifts')
      await limit(`order:${ip}`, DAY, 12)
      const ref = hex(crypto.getRandomValues(new Uint8Array(20)))
      const g = await newGift(p, b, await voucherOf(p, b, false), 'asked', false, ref)
      return { ref, gift: { ...giftView(g, wall(new Date()).date), code: null } }
    }
    case 'mygifts': { // vouchers asked for from this browser: waiting, or good (then the link to send)
      await limit(`mine:${ip}`, 60, 40)
      const refs = (Array.isArray(b.refs) ? b.refs : []).slice(0, 20).map((x) => clip(x, 40)).filter((x) => /^[0-9a-f]{40}$/.test(x))
      if (refs.length === 0) return { gifts: [] }
      const hashes = await Promise.all(refs.map(sha))
      const rows = await must(db.from('rep_gifts').select(`${GIFT}, ref_hash, rep_profiles!inner(slug, name, shop)`).in('ref_hash', hashes))
      const today = wall(new Date()).date
      return {
        // deno-lint-ignore no-explicit-any
        gifts: rows.map(({ ref_hash, rep_profiles, ...g }: any) => ({
          ...giftView(g, today), ref: refs[hashes.indexOf(ref_hash)], slug: rep_profiles.slug, business: rep_profiles.name, id: g.id, created_at: g.created_at, paid_said_at: g.paid_said_at,
          code: g.status === 'active' || g.status === 'used' ? g.code : null, // the link exists only once the business turned it on
          pay: g.status === 'asked' && !g.paid_said_at ? cleanShop(rep_profiles.shop ?? {}).pay || null : null,
        })),
      }
    }
    case 'giftpaid': { // the buyer says they paid through the business's link; only the business turns it on
      await limit(`mine:${ip}`, 60, 40)
      const done = await must(db.from('rep_gifts').update({ paid_said_at: now() }).eq('ref_hash', await sha(clip(b.ref, 80))).eq('status', 'asked').is('paid_said_at', null).select('paid_said_at'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true, paid_said_at: done[0].paid_said_at }
    }

    /* ───────── owner ───────── */
    case 'board': {
      const p = await owned(b, ip)
      const since = new Date(Date.now() - DAY * 1000).toISOString()
      const week_ago = new Date(Date.now() - 8 * DAY * 1000).toISOString()
      // last week and this one, Sunday to Saturday
      const [thisFrom, thisTo] = weekOf(wall(new Date()).date)
      const weekStart = instant(addDays(thisFrom, -7), 0)!
      const weekEnd = instant(addDays(thisTo, 1), 0)!
      const [items, waits, seven, gone, pairs, next, recent, visits, served, asked, cards, weekRows] = await Promise.all([
        itemsOf(p.id),
        must(db.from('rep_waits').select('id, what, ids, minutes, date, name, phone, seat, had, created_at').eq('profile_id', p.id).gte('date', wall(new Date()).date).order('date').order('id').limit(200)),
        must(db.from('rep_orders').select('total, created_at').eq('profile_id', p.id).neq('kind', 'block').eq('by_owner', false).in('status', ['new', 'confirmed', 'done']).gte('created_at', new Date(Date.now() - 7 * DAY * 1000).toISOString()).limit(1000)),
        must(db.from('rep_misses').select('kind, date, time, price, status').eq('profile_id', p.id).neq('status', 'won').gte('created_at', new Date(Date.now() - 30 * DAY * 1000).toISOString()).limit(1000)),
        must(db.from('rep_partners').select('id, from_id, to_id, status, a:rep_profiles!rep_partners_from_id_fkey(slug, name), b:rep_profiles!rep_partners_to_id_fkey(slug, name)').or(pairOf(p.id)).order('id').limit(40)),
        must(db.from('rep_orders').select(ORDER).eq('profile_id', p.id).gte('starts_at', since).in('status', ['new', 'confirmed', 'done']).order('starts_at').limit(800)), // a long vacation is a block a day for each person
        must(db.from('rep_orders').select(ORDER).eq('profile_id', p.id).in('kind', ['booking', 'order']).order('id', { ascending: false }).limit(60)),
        // a year of appointments with a phone: who came, who didn't, who is due again
        must(db.from('rep_orders').select('id, phone, name, lines, total, starts_at, created_at, status, reminded_at, again_ok, invited_at').eq('profile_id', p.id).eq('kind', 'booking')
          .not('phone', 'is', null).in('status', ['new', 'confirmed', 'done', 'noshow']).gte('starts_at', new Date(Date.now() - 365 * DAY * 1000).toISOString()).order('starts_at', { ascending: false }).limit(3000)) as Promise<Visit[]>,
        // served in the last week, and everybody who was already asked for a review
        must(db.from('rep_orders').select('id, kind, name, phone, lines, starts_at, created_at, status, review_at').eq('profile_id', p.id).in('kind', ['booking', 'order']).not('phone', 'is', null)
          .in('status', ['confirmed', 'done']).or(`starts_at.gte.${week_ago},and(starts_at.is.null,created_at.gte.${week_ago})`).limit(1000)) as Promise<Served[]>,
        must(db.from('rep_orders').select('phone, review_at, review_sent').eq('profile_id', p.id).not('review_at', 'is', null).order('review_at', { ascending: false }).limit(5000)) as Promise<{ phone: string; review_at: string; review_sent: boolean }[]>,
        openCards(p),
        must(db.from('rep_orders').select('phone, kind, total, open_total, starts_at, created_at, status').eq('profile_id', p.id).in('kind', ['booking', 'order'])
          .or(`and(starts_at.gte.${weekStart.toISOString()},starts_at.lt.${weekEnd.toISOString()}),and(starts_at.is.null,created_at.gte.${weekStart.toISOString()},created_at.lt.${weekEnd.toISOString()})`).limit(3000)) as Promise<Done[]>,
      ])
      const at = new Date()
      // what is held from now to the end of this week and on the days people wait for: one read for both
      const lastWait = (waits as Wait[]).reduce((d, w) => (w.date > d ? w.date : d), '')
      const today = wall(at).date
      const busyTo = new Date(Math.max(weekEnd.getTime(), instant(addDays(today, 2), 0)!.getTime(), lastWait ? Date.parse(`${lastWait}T00:00:00Z`) + 2 * DAY * 1000 : 0))
      const held = p.mode === 'service' ? await busyOf(p, at, busyTo) : []
      // an hour that opened for somebody waiting: their services, their person, and not there when they joined
      const waiting = (waits as (Wait & Body)[]).map((w) => ({ ...w, free: p.mode === 'service' ? opened(p.shop, w, held, at).slice(0, 6) : [] }))
      // who came before last week (for "new customers"): appointments, or for a shop its orders
      type Before = { phone: string; starts_at: string; status: string }
      const before: Before[] = p.mode === 'service' ? visits as Before[] : (await must(db.from('rep_orders').select('phone, starts_at, created_at, status').eq('profile_id', p.id).eq('kind', 'order').not('phone', 'is', null)
        .in('status', ['confirmed', 'done']).gte('created_at', new Date(Date.now() - 365 * DAY * 1000).toISOString()).lt('created_at', weekStart.toISOString()).limit(5000)))
        .map((r: { phone: string; starts_at: string | null; created_at: string; status: string }) => ({ phone: r.phone, starts_at: r.starts_at ?? r.created_at, status: r.status }))
      const report = weekly(weekRows, before, p.shop, held, at)
      if (p.mode !== 'service') report.now.free = null // a shop's room isn't counted in hours
      const asking = [...new Set((recent as { status: string; phone: string | null }[]).filter((o) => o.status === 'new' && o.phone).map((o) => o.phone as string))]
      const seen = Object.fromEntries(Object.entries(history(visits, asking, at)).filter(([, h]) => h.visits + h.noshow > 0))
      const live = new Set((items as { id: number; state: string }[]).filter((x) => x.state !== 'off').map((x) => x.id))
      const again = due(visits, at).map((d) => ({ ...d, ids: d.ids.filter((x) => live.has(x)) }))
      // free time today and tomorrow, per person, at least as long as the shortest service; and who of the people
      // waiting to hear "it's time again" fits there (their services, that person, the length)
      const one = (items as Item[]).filter((x) => x.state === 'on' && x.kind === 'service' && !x.cap && x.minutes)
      const shortest = Math.min(...one.map((x) => x.minutes as number))
      const length = (ids: number[]) => ids.reduce((n, id) => n + (one.find((x) => x.id === id)?.minutes ?? 9999), 0)
      const open = p.mode === 'service' && Number.isFinite(shortest) ? [...gaps(p.shop, held, today, at, shortest), ...gaps(p.shop, held, addDays(today, 1), at, shortest)] : []
      const room = open.slice(0, 12).map((g) => ({ ...g, who: again.filter((d) => d.ids.length > 0 && length(d.ids) <= g.minutes && chairs(p.shop, d.ids, g.seat).length > 0).slice(0, 3).map((d) => d.id) }))
      // only people who really booked are counted, in both directions
      const swaps = pairs.length === 0 ? [] : await must(db.from('rep_orders').select('profile_id, via').or(`profile_id.eq.${p.id},via.eq.${p.id}`).not('via', 'is', null).in('status', ['new', 'confirmed', 'done']).limit(2000)) as { profile_id: number; via: number }[]
      // deno-lint-ignore no-explicit-any
      const partners = pairs.map((r: any) => {
        const mine = r.from_id === p.id
        const other = mine ? r.to_id : r.from_id
        return {
          id: r.id, other, ...(mine ? r.b : r.a), status: r.status, mine,
          sent: swaps.filter((x) => x.via === p.id && x.profile_id === other).length, got: swaps.filter((x) => x.via === other && x.profile_id === p.id).length,
        }
      })
      // deno-lint-ignore no-explicit-any
      for (const o of next as any[]) if (o.kind === 'booking') o.here = await hereCode(p, o.id)
      // a health declaration the business asks for: still needed, or there (and whether anything in it was a yes)
      if (p.shop.health.q.length) {
        // deno-lint-ignore no-explicit-any
        const all = [...next, ...recent] as any[]
        const lasts = await lastHealth([p.id], all.map((o) => o.phone).filter(Boolean))
        for (const o of all) {
          const last = lasts.get(`${p.id}:${o.phone}`)
          const m = o.starts_at && Date.parse(o.starts_at) > at.getTime() ? healthMark(p.shop, o, last, at) : null
          if (m) Object.assign(o, { health: m, health_at: m === 'need' ? null : last?.at })
        }
      }
      // vouchers asked for or good, and the ones used in the last month
      const gifts = await must(db.from('rep_gifts').select(GIFT).eq('profile_id', p.id).or(`status.in.(asked,active),and(status.eq.used,used_at.gt.${new Date(Date.now() - 31 * DAY * 1000).toISOString()})`)
        .order('created_at', { ascending: false }).limit(300))
      // the owner's own notes about the people on the board
      const phones = [...new Set([...next, ...recent].map((o: { phone: string | null }) => o.phone).filter(Boolean))] as string[]
      const notes = phones.length ? await must(db.from('rep_notes').select('phone, note').eq('profile_id', p.id).in('phone', phones.slice(0, 400))) as { phone: string; note: string }[] : []
      return {
        notes: Object.fromEntries(notes.map((n) => [n.phone, n.note])),
        mode: p.mode, shop: p.shop, items, next, recent, waits: waiting, weekly: report, gaps: room, gifts, partners, missed: missed(gone), week: week(seven, p.shop),
        passed: passed(visits, at), shows: shows(visits, at), seen, due: again, invites: invites(visits, at),
        reviews: { ask: toAsk(served, new Set(asked.map((r) => r.phone)), at), sent: asked.filter((r) => r.review_sent && Date.parse(r.review_at) > at.getTime() - 30 * DAY * 1000).length },
        cards: cards.map((c) => ({ ...c, ...punches(c, visits, at) })),
        cal: await calLink(p),
        // one for each person, with only their own appointments
        cals: await Promise.all(p.shop.staff.map(async (s) => ({ seat: s.seat, name: s.name, url: await calLink(p, s.seat) }))),
      }
    }
    case 'customers': { // a year of everybody who left a phone, one line each
      const p = await owned(b, ip)
      const rows = await must(db.from('rep_orders').select('id, kind, name, phone, lines, total, starts_at, created_at, status, again_ok').eq('profile_id', p.id).in('kind', ['booking', 'order'])
        .not('phone', 'is', null).gte('created_at', new Date(Date.now() - 365 * DAY * 1000).toISOString()).order('created_at', { ascending: false }).limit(5000)) as Dealt[]
      const cards = await must(db.from('rep_cards').select(CARD).eq('profile_id', p.id).or(`closed_at.is.null,created_at.gte.${new Date(Date.now() - 365 * DAY * 1000).toISOString()}`)
        .order('created_at', { ascending: false }).limit(2000)) as Card[]
      const notes = await must(db.from('rep_notes').select('phone, note').eq('profile_id', p.id).limit(5000)) as { phone: string; note: string }[]
      // names and phones brought from the business's old system (no visits here yet)
      const contacts = await must(db.from('rep_contacts').select('phone, name, created_at').eq('profile_id', p.id).order('created_at', { ascending: false }).limit(5000))
      const at = new Date()
      return { customers: customers(rows, at), cards: cards.map((c) => ({ ...c, ...punches(c, rows, at) })), notes: Object.fromEntries(notes.map((n) => [n.phone, n.note])), contacts }
    }
    case 'import': { // the business's customers from its old system: a name and a phone each, maybe a note. Nobody is messaged.
      const p = await owned(b, ip)
      await limit(`import:${p.id}`, DAY, 30)
      const given = (Array.isArray(b.contacts) ? b.contacts : []).slice(0, 300) as Body[]
      const seen = new Set<string>()
      const rows: { profile_id: number; phone: string; name: string }[] = []
      const notes: { profile_id: number; phone: string; note: string; updated_at: string }[] = []
      let bad = 0
      for (const c of given) {
        const phone = phoneOf(c?.phone)
        const name = clip(c?.name, 60)
        if (!phone || !name) { bad++; continue }
        if (seen.has(phone)) continue
        seen.add(phone)
        rows.push({ profile_id: p.id, phone, name })
        const note = clip(c?.note, 300)
        if (note) notes.push({ profile_id: p.id, phone, note, updated_at: now() })
      }
      const have: number = (await db.from('rep_contacts').select('phone', { count: 'exact', head: true }).eq('profile_id', p.id)).count ?? 0
      if (have + rows.length > 5000) throw new Fail('contacts_full')
      // a phone already in the list keeps its name; a note already written keeps its words
      const added = rows.length ? await must(db.from('rep_contacts').upsert(rows, { onConflict: 'profile_id,phone', ignoreDuplicates: true }).select('phone')) : []
      const noted = notes.length ? await must(db.from('rep_notes').upsert(notes, { onConflict: 'profile_id,phone', ignoreDuplicates: true }).select('phone')) : []
      return { added: added.length, known: rows.length - added.length, bad, notes: noted.length }
    }
    case 'deposit': { // the owner saw the deposit arrive (or takes that back)
      const p = await owned(b, ip)
      const done = await must(db.from('rep_orders').update({ deposit_at: b.got === false ? null : now() }).eq('id', Number(b.id) || 0).eq('profile_id', p.id).gt('deposit', 0).select('id, deposit_at'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true, deposit_at: done[0].deposit_at }
    }
    case 'note': { // the owner's own line about a customer ("prefers light color"). The customer never sees it; empty removes it.
      const p = await owned(b, ip)
      const phone = phoneOf(b.phone)
      if (!phone) throw new Fail('phone')
      const note = clip(b.note, 300)
      if (!note) await must(db.from('rep_notes').delete().eq('profile_id', p.id).eq('phone', phone))
      else {
        await limit(`note:${p.id}`, DAY, 500)
        await must(db.from('rep_notes').upsert({ profile_id: p.id, phone, note, updated_at: now() }, { onConflict: 'profile_id,phone' }))
      }
      return { ok: true }
    }
    case 'card':
      return { card: await sell(await owned(b, ip), b) }
    case 'punch': { // a visit that isn't in the calendar (+1), or one that the card didn't pay for (-1)
      const p = await owned(b, ip)
      const c = await must(db.from('rep_cards').select('id, manual').eq('id', Number(b.id) || 0).eq('profile_id', p.id).is('closed_at', null).maybeSingle())
      if (!c) throw new Fail('late', 409)
      const manual = c.manual + (b.delta === -1 ? -1 : 1)
      if (Math.abs(manual) > 100) throw new Fail('total')
      const done = await must(db.from('rep_cards').update({ manual }).eq('id', c.id).eq('manual', c.manual).select('id')) // not twice from two taps
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true }
    }
    case 'uncard': {
      const p = await owned(b, ip)
      const done = await must(db.from('rep_cards').update({ closed_at: now() }).eq('id', Number(b.id) || 0).eq('profile_id', p.id).is('closed_at', null).select('id'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true }
    }
    case 'setup': {
      const p = await owned(b, ip)
      const mode = b.mode === 'service' || b.mode === 'shop' ? b.mode : null
      const next = cleanShop((b.shop ?? {}) as Body)
      // somebody who leaves the team (or a chair that goes) must not take appointments with them: those move first
      const keep = `(${seatsOf(next).join(',')})`
      const stuck = await must(db.from('rep_orders').select('id').eq('profile_id', p.id).in('kind', ['booking', 'class']).in('status', ['new', 'confirmed']).gt('ends_at', now()).not('seat', 'in', keep).limit(1))
      if (stuck.length > 0) throw new Fail('staff_busy', 409)
      await must(db.from('rep_orders').delete().eq('profile_id', p.id).eq('kind', 'block').gt('ends_at', now()).not('seat', 'in', keep))
      await must(db.from('rep_profiles').update({ mode, shop: next, updated_at: now() }).eq('id', p.id))
      return { ok: true }
    }
    case 'item':
    case 'items': {
      const p = await owned(b, ip)
      const kind = p.mode === 'service' ? 'service' : 'product'
      const given = (b.action === 'item' ? [b.item] : Array.isArray(b.items) ? b.items : []) as Body[]
      const have: number = (await db.from('rep_items').select('id', { count: 'exact', head: true }).eq('profile_id', p.id)).count ?? 0
      const rows = given.slice(0, 120).map((x) => ({ id: Number(x?.id) || 0, row: cleanItem(x ?? {}, (x?.kind === 'service' || x?.kind === 'product') ? x.kind : kind) })).filter((x) => x.row)
      if (rows.length === 0) throw new Fail('name')
      const fresh = rows.filter((x) => !x.id).map((x) => ({ ...x.row, profile_id: p.id }))
      if (have + fresh.length > 250) throw new Fail('too_many')
      for (const x of rows.filter((x) => x.id)) await must(db.from('rep_items').update(x.row).eq('id', x.id).eq('profile_id', p.id))
      if (fresh.length > 0) await must(db.from('rep_items').insert(fresh))
      return { items: await itemsOf(p.id) }
    }
    case 'drop': {
      const p = await owned(b, ip)
      await must(db.from('rep_items').delete().eq('id', Number(b.id) || 0).eq('profile_id', p.id))
      return { items: await itemsOf(p.id) }
    }
    case 'parse':
      return await parse(await owned(b, ip), b)
    case 'decide': {
      const p = await owned(b, ip)
      const status = String(b.status)
      if (!['confirmed', 'declined', 'done', 'noshow'].includes(status)) throw new Fail('status')
      let q = db.from('rep_orders').update({ status, ...(typeof b.reply === 'string' ? { reply: clip(b.reply, 300) } : {}), updated_at: now() })
        .eq('id', Number(b.id) || 0).eq('profile_id', p.id).in('kind', ['booking', 'order']).neq('status', 'cancelled')
      // "didn't come" only for an appointment that already started; a mistaken mark can go back to "came"
      if (status === 'noshow') q = q.eq('kind', 'booking').lt('starts_at', now()).in('status', ['confirmed', 'done'])
      else if (status !== 'done') q = q.neq('status', 'noshow')
      const { data, error } = await q.select('id')
      if (error?.code === '23P01') throw new Fail('taken', 409) // the time went to somebody else meanwhile
      if (error) throw new Fail('server', 500)
      if (data.length === 0) throw new Fail('late', 409)
      return { ok: true }
    }
    case 'reminded': { // the owner opened a reminder in WhatsApp. Whether it was sent, only WhatsApp knows.
      const p = await owned(b, ip)
      const done = await must(db.from('rep_orders').update({ reminded_at: now() }).eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'booking').in('status', ['new', 'confirmed']).select('reminded_at'))
      if (done.length === 0) throw new Fail('late', 409)
      return { reminded_at: done[0].reminded_at }
    }
    case 'invited': { // the owner opened "time again?" in WhatsApp; or, with stop, the customer asked not to hear again
      const p = await owned(b, ip)
      const row = await must(db.from('rep_orders').select('id, phone').eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'booking').maybeSingle())
      if (!row?.phone) throw new Fail('late', 409)
      if (b.stop === true) await must(db.from('rep_orders').update({ again_ok: false }).eq('profile_id', p.id).eq('phone', row.phone))
      else await must(db.from('rep_orders').update({ invited_at: now() }).eq('id', row.id))
      return { ok: true }
    }
    case 'review': { // the owner opened a review request in WhatsApp, or skipped it. Either way that customer isn't offered again.
      const p = await owned(b, ip)
      const done = await must(db.from('rep_orders').update({ review_at: now(), review_sent: b.skip !== true }).eq('id', Number(b.id) || 0).eq('profile_id', p.id)
        .in('kind', ['booking', 'order']).not('phone', 'is', null).is('review_at', null).select('id'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true }
    }
    case 'book': { // made by phone or in person. Without a time: the free times of that day, notice aside
      const p = await owned(b, ip)
      if (p.mode !== 'service') throw new Fail('not_service')
      const lines = priceLines(b.lines, await itemsOf(p.id))
      if (typeof lines === 'string') throw new Fail(lines)
      const length = lines.reduce((n, l) => n + l.minutes, 0)
      const date = clip(b.date, 10)
      if (length <= 0) throw new Fail('empty')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) throw new Fail('time')
      const at = new Date()
      const ids = lines.map((l) => l.id)
      const asked = Number(b.seat) || 0 // a person the owner chose; 0 = whoever does it and is free
      if (asked && !seatsOf(p.shop).includes(asked)) throw new Fail('staff')
      const who = chairs(p.shop, ids, asked)
      if (!b.time) return { minutes: length, times: who.length ? slotsOn(date, { ...p.shop, notice: 0 }, length, await busyOf(p, ...span(date)), at, who) : [] }
      const time = clip(b.time, 5)
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Fail('time')
      const name = clip(b.name, 60)
      if (!name) throw new Fail('name')
      const phone = clip(b.phone, 20) ? phoneOf(b.phone) : null
      if (clip(b.phone, 20) && !phone) throw new Fail('phone')
      await limit(`book:${p.id}`, DAY, 300)
      const every = Math.min(8, Math.max(0, Math.round(Number(b.every) || 0))) // weeks between a regular's appointments
      const count = every ? Math.min(12, Math.max(1, Math.round(Number(b.count) || 1))) : 1
      const series = count > 1 ? hex(crypto.getRandomValues(new Uint8Array(8))) : null
      const t = total(lines)
      const made: { id: number; starts_at: string; seat: number; here: string }[] = []
      const skipped: { date: string; why: 'taken' | 'time' }[] = []
      for (let k = 0; k < count; k++) {
        const d = addDays(date, k * 7 * every)
        const start = instant(d, Number(time.slice(0, 2)) * 60 + Number(time.slice(3)))
        // today's earlier hours are fine (somebody who just walked in); older days and far years are not
        if (!start || start.getTime() < at.getTime() - DAY * 1000 || d > addDays(wall(at).date, 400)) { skipped.push({ date: d, why: 'time' }); continue }
        const end = new Date(start.getTime() + length * 60_000)
        // the owner may book any hour: first whoever works then and does it, then anyone who does it, then any chair
        const order = asked ? [asked] : [...new Set([...freeAt(who, await busyOf(p, ...span(d)), d, time, length), ...who.map((c) => c.seat), ...(who.length ? [] : seatsOf(p.shop))])]
        let row: { id: number; starts_at: string; seat: number } | null = null
        for (const seat of order) {
          if (row) break
          const { data, error } = await db.from('rep_orders').insert({
            profile_id: p.id, kind: 'booking', lines, total: t.sum, open_total: t.open, name, phone, note: clip(b.note, 300),
            starts_at: start.toISOString(), ends_at: end.toISOString(), seat, status: 'confirmed', by_owner: true, series,
          }).select('id, starts_at, seat').single()
          if (!error) row = data
          else if (error.code !== '23P01') { // anything but "that chair is busy then"
            console.error('[shop] owner book', error.message)
            throw new Fail('server', 500)
          }
        }
        if (row) made.push({ ...row, here: await hereCode(p, row.id) })
        else skipped.push({ date: d, why: 'taken' })
      }
      if (made.length === 0) throw new Fail(skipped[0]?.why ?? 'taken', 409)
      return { made, skipped, series: made.length > 1 ? series : null }
    }
    case 'shift': { // the owner moves an appointment. Without a time: the free times of that day, its own hour not in the way
      const p = await owned(b, ip)
      const o = await must(db.from('rep_orders').select(HELD).eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'booking').in('status', ['new', 'confirmed']).maybeSingle()) as Held | null
      if (!o) throw new Fail('late', 409)
      noClass(o)
      if (!b.time) {
        const date = clip(b.date, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) throw new Fail('time')
        // with a team: the times of the same person, or of the one the owner is handing it to
        const who = p.shop.staff.length ? chairs(p.shop, [], Number(b.seat) || o.seat) : chairs(p.shop)
        return { minutes: lengthOf(o), times: slotsOn(date, { ...p.shop, notice: 0 }, lengthOf(o), (await busyOf(p, ...span(date))).filter((x) => x.id !== o.id), new Date(), who) }
      }
      return { order: await moveTo(p, o, b, 'business') }
    }
    case 'unbook': { // the business cancels; with all, also the rest of a regular's appointments from this one on
      const p = await owned(b, ip)
      const row = await must(db.from('rep_orders').select('id, series, starts_at').eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'booking').in('status', ['new', 'confirmed']).maybeSingle())
      if (!row) throw new Fail('late', 409)
      let q = db.from('rep_orders').update({ status: 'cancelled', cancelled_by: 'business', updated_at: now() }).eq('profile_id', p.id).eq('kind', 'booking').in('status', ['new', 'confirmed'])
      q = b.all === true && row.series ? q.eq('series', row.series).gte('starts_at', row.starts_at) : q.eq('id', row.id)
      return { n: (await must(q.select('id'))).length }
    }
    case 'block': {
      const p = await owned(b, ip)
      const date = clip(b.date, 10)
      const until = clip(b.until, 10)
      if (until) { // whole days, a vacation: for one person or everybody. A day that already has something on it stays as it is.
        const one = Number(b.seat) || 0
        if (one && !seatsOf(p.shop).includes(one)) throw new Fail('staff')
        const today = wall(new Date()).date
        const list = spanDays(date, until)
        if (!list || date < today || until > addDays(today, 400)) throw new Fail('time')
        const note = clip(b.note, 100) || 'חופשה'
        const rows = list.flatMap((d) => (one ? [one] : seatsOf(p.shop)).map((seat) => ({ d, row: {
          profile_id: p.id, kind: 'block', seat, starts_at: instant(d, 0)!.toISOString(), ends_at: instant(d, 1440)!.toISOString(), status: 'confirmed', note,
        } })))
        const all = await db.from('rep_orders').insert(rows.map((r) => r.row))
        if (!all.error) return { ok: true, made: rows.length, busy: [] }
        if (all.error.code !== '23P01') throw new Fail('server', 500)
        // something is already there on some day: one by one, and say which days stayed open
        const busy = new Set<string>()
        let made = 0
        for (const r of rows) {
          const { error } = await db.from('rep_orders').insert(r.row)
          if (!error) made++
          else if (error.code === '23P01') busy.add(r.d)
          else throw new Fail('server', 500)
        }
        return { ok: true, made, busy: [...busy] }
      }
      const at = (t: unknown) => (/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(String(t)) ? Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3)) : -1)
      const [from, to] = [at(b.from), at(b.to)]
      const [start, end] = /^\d{4}-\d{2}-\d{2}$/.test(date) && from >= 0 && to > from ? [instant(date, from), instant(date, to)] : [null, null]
      if (!start || !end) throw new Fail('time')
      const one = Number(b.seat) || 0 // one person's day off, or everybody
      if (one && !seatsOf(p.shop).includes(one)) throw new Fail('staff')
      let made = 0
      for (const seat of one ? [one] : seatsOf(p.shop)) {
        const { error } = await db.from('rep_orders').insert({ profile_id: p.id, kind: 'block', seat, starts_at: start.toISOString(), ends_at: end.toISOString(), status: 'confirmed', note: clip(b.note, 100) })
        if (!error) made++
        else if (error.code !== '23P01') throw new Fail('server', 500)
      }
      if (made === 0) throw new Fail('taken', 409)
      return { ok: true, made }
    }
    case 'class': // open sessions of a group class
      return await openClass(await owned(b, ip), b)
    case 'enroll': // the owner gives somebody a place: by phone, or somebody who walked in
      return await join(b, ip, await owned(b, ip))
    case 'unclass': { // the business cancels a session (with all: this one and the rest of its series); its people are cancelled too
      const p = await owned(b, ip)
      const c = await must(db.from('rep_orders').select('id, series, starts_at').eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'class').eq('status', 'confirmed').maybeSingle())
      if (!c) throw new Fail('late', 409)
      let q = db.from('rep_orders').update({ status: 'cancelled', cancelled_by: 'business', updated_at: now() }).eq('profile_id', p.id).eq('kind', 'class').eq('status', 'confirmed')
      q = b.all === true && c.series ? q.eq('series', c.series).gte('starts_at', c.starts_at) : q.eq('id', c.id)
      const gone = (await must(q.select('id'))).map((x: { id: number }) => x.id)
      // the people who had a place: cancelled too, and named, so the business can tell them
      const people = gone.length ? await must(db.from('rep_orders').update({ status: 'cancelled', cancelled_by: 'business', updated_at: now() }).eq('profile_id', p.id)
        .in('class_id', gone).in('status', ['new', 'confirmed']).select('id, name, phone, starts_at, lines')) : []
      return { n: gone.length, people }
    }
    case 'recap': { // more or fewer places in a session; never fewer than the people already in it
      const p = await owned(b, ip)
      const cap = Math.round(Number(b.cap))
      if (!Number.isFinite(cap) || cap < 1 || cap > 200) throw new Fail('cap')
      const id = Number(b.id) || 0
      const inside = (await placesIn([id]))[id] ?? 0
      if (cap < inside) throw new Fail('cap_low', 409)
      const done = await must(db.from('rep_orders').update({ cap, updated_at: now() }).eq('id', id).eq('profile_id', p.id).eq('kind', 'class').eq('status', 'confirmed').select('id, cap'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true, cap: done[0].cap }
    }
    case 'month': { // what took place in one month, for the accountant: from the calendar, not receipts
      const p = await owned(b, ip)
      await limit(`month:${p.id}`, DAY, 60)
      const month = clip(b.month, 7)
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Fail('time')
      const [y, m] = month.split('-').map(Number)
      const from = instant(`${month}-01`, 0)!.toISOString()
      const to = instant(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, 0)!.toISOString()
      const rows = await must(db.from('rep_orders').select('id, kind, name, phone, lines, total, open_total, starts_at, created_at, status, seat, by_owner, deposit, deposit_at, class_id, gift_id')
        .eq('profile_id', p.id).in('kind', ['booking', 'order']).in('status', ['confirmed', 'done', 'noshow'])
        .or(`and(starts_at.gte.${from},starts_at.lt.${to}),and(starts_at.is.null,created_at.gte.${from},created_at.lt.${to})`).limit(5000)) as (Booked & { gift_id: number | null })[]
      // vouchers sold or used that month; and the visits paid with one that was marked used
      const vouchers = await must(db.from('rep_gifts').select(GIFT).eq('profile_id', p.id).in('status', ['active', 'used'])
        .or(`and(active_at.gte.${from},active_at.lt.${to}),and(used_at.gte.${from},used_at.lt.${to})`).limit(5000)) as Voucher[]
      const usedIds = [...new Set(rows.map((r) => r.gift_id).filter(Boolean))] as number[]
      const usedOnes = usedIds.length ? await must(db.from('rep_gifts').select('id, code, amount, what').eq('profile_id', p.id).eq('status', 'used').in('id', usedIds.slice(0, 1000))) as { id: number; code: string; amount: number | null; what: string }[] : []
      const paidBy = new Map<number, string>()
      for (const r of rows) { const g = usedOnes.find((x) => x.id === r.gift_id); if (g) paidBy.set(r.id, `${g.code}${g.amount ? ` (${money(g.amount)})` : ''}`) }
      // punch cards open during that month, and the visits they counted
      const cards = await must(db.from('rep_cards').select(CARD).eq('profile_id', p.id).lt('created_at', to).or(`closed_at.is.null,closed_at.gt.${from}`).limit(1000)) as Card[]
      const phones = [...new Set(cards.map((c) => c.phone))].slice(0, 300)
      const since = new Date(Math.min(Date.parse(to), ...cards.map((c) => Date.parse(c.created_at)))).toISOString()
      const visits = phones.length ? await must(db.from('rep_orders').select('id, kind, phone, lines, starts_at, status').eq('profile_id', p.id).eq('kind', 'booking')
        .in('phone', phones).in('status', ['confirmed', 'done']).gte('starts_at', since).lt('starts_at', to).limit(10000)) : []
      return {
        month,
        rows: monthOf(rows, cards, visits, month, new Date(), paidBy).map((r) => ({ ...r, who: staffName(p.shop, r.seat) })),
        cards: cards.filter((c) => Date.parse(c.created_at) >= Date.parse(from) && Date.parse(c.created_at) < Date.parse(to)).map((c) => ({ date: wall(new Date(c.created_at)).date, name: c.name, phone: c.phone, what: c.what, total: c.total, price: c.price })),
        gifts: monthGifts(vouchers, month),
      }
    }
    /* ── gift vouchers, by the owner ── */
    case 'sellgift': { // sold at the business and paid there: good at once
      const p = await owned(b, ip)
      const v = await voucherOf(p, b, true)
      const g = await newGift(p, b, v, 'active', true)
      return { gift: g }
    }
    case 'giftok': // somebody asked on the page and the business saw the payment: now it is good for five years
    case 'giftvoid': // the business won't sell it, or took it back (a refund is between them)
    case 'giftuse': { // used at the business; with used: false, a mistake taken back
      const p = await owned(b, ip)
      const id = Number(b.id) || 0
      const today = wall(new Date()).date
      let q = db.from('rep_gifts').update(
        b.action === 'giftok' ? { status: 'active', active_at: now(), until: giftUntil(today) }
          : b.action === 'giftvoid' ? { status: 'void' }
          : b.used === false ? { status: 'active', used_at: null } : { status: 'used', used_at: now() },
      ).eq('id', id).eq('profile_id', p.id)
      q = b.action === 'giftok' ? q.eq('status', 'asked') : b.action === 'giftvoid' ? q.in('status', ['asked', 'active']) : q.eq('status', b.used === false ? 'used' : 'active')
      const done = await must(q.select(GIFT))
      if (done.length === 0) throw new Fail('late', 409)
      return { gift: done[0] }
    }
    /* ── health declarations, by the owner ── */
    case 'health': { // the declarations of one phone at this business, newest first
      const p = await owned(b, ip)
      const phone = phoneOf(b.phone)
      if (!phone) throw new Fail('phone')
      return { list: await must(db.from('rep_health').select('id, name, answers, more, order_id, created_at').eq('profile_id', p.id).eq('phone', phone).order('created_at', { ascending: false }).limit(5)) }
    }
    case 'unhealth': { // the customer asked, or it was filled by mistake
      const p = await owned(b, ip)
      const done = await must(db.from('rep_health').delete().eq('id', Number(b.id) || 0).eq('profile_id', p.id).select('id'))
      if (done.length === 0) throw new Fail('late', 409)
      return { ok: true }
    }
    case 'unwait': {
      const p = await owned(b, ip)
      await must(db.from('rep_waits').delete().eq('id', Number(b.id) || 0).eq('profile_id', p.id))
      return { ok: true }
    }
    case 'partner': { // ask another business; if it already asked, that's a yes
      const p = await owned(b, ip)
      if (p.status !== 'live' || p.mode !== 'service') throw new Fail('not_live')
      await limit(`partner:${p.id}`, DAY, 10)
      const to = clip(b.to, 300).match(/([a-z0-9][a-z0-9-]{2,39})\/?\s*$/)?.[1] ?? ''
      const other = to ? await must(db.from('rep_profiles').select('id, status, mode').eq('slug', to).maybeSingle()) : null
      if (!other || other.id === p.id) throw new Fail('no_partner', 404)
      if (other.status !== 'live' || other.mode !== 'service') throw new Fail('partner_kind')
      const have = await must(db.from('rep_partners').select('id, from_id, status').or(`and(from_id.eq.${p.id},to_id.eq.${other.id}),and(from_id.eq.${other.id},to_id.eq.${p.id})`).maybeSingle())
      if (!have) await must(db.from('rep_partners').insert({ from_id: p.id, to_id: other.id }))
      else if (have.status === 'asked' && have.from_id === other.id) await must(db.from('rep_partners').update({ status: 'on' }).eq('id', have.id))
      return { ok: true }
    }
    case 'partnered': { // a yes only from the one who was asked; either side can end it
      const p = await owned(b, ip)
      const row = await must(db.from('rep_partners').select('id, to_id').eq('id', Number(b.id) || 0).or(pairOf(p.id)).maybeSingle())
      if (!row) throw new Fail('not_found', 404)
      if (b.ok === true) {
        if (row.to_id !== p.id) throw new Fail('wrong_key', 403)
        await must(db.from('rep_partners').update({ status: 'on' }).eq('id', row.id))
      } else await must(db.from('rep_partners').delete().eq('id', row.id))
      return { ok: true }
    }
    case 'unblock': {
      const p = await owned(b, ip)
      await must(db.from('rep_orders').delete().eq('id', Number(b.id) || 0).eq('profile_id', p.id).eq('kind', 'block'))
      return { ok: true }
    }
  }
  throw new Fail('unknown_action')
}

async function calendar(v: string, ip: string): Promise<Response> {
  await limit(`cal:${ip}`, 3600, 60)
  const [slug, secret, part] = v.split('.')
  const seat = Number(part) || 0
  const p = await bySlug(slug)
  if (!secret || secret !== await calSecret(p, seat)) throw new Fail('wrong_key', 403)
  let q = db.from('rep_orders').select(ORDER).eq('profile_id', p.id).in('kind', ['booking', 'class']).in('status', ['new', 'confirmed', 'done'])
    .gte('starts_at', new Date(Date.now() - 30 * DAY * 1000).toISOString())
  if (seat) q = q.eq('seat', seat)
  // deno-lint-ignore no-explicit-any
  const rows = await must(q.order('starts_at').limit(2000)) as any[]
  // a class is one event with the names of the people in it, not one event each
  const inside = (id: number) => rows.filter((o) => o.class_id === id)
  const who = (o: { seat: number }) => (!seat && staffName(p.shop, o.seat) ? ` (אצל ${staffName(p.shop, o.seat)})` : '')
  const events = rows.filter((o) => !o.class_id).map((o) => (o.kind === 'class'
    ? {
      id: o.id, starts_at: o.starts_at, ends_at: o.ends_at,
      title: `שיעור: ${o.lines.map((l: { name: string }) => l.name).join(' + ')}, ${inside(o.id).length} מתוך ${o.cap}${who(o)}`,
      text: inside(o.id).map((x) => `${x.status === 'new' ? 'מחכה לאישור: ' : ''}${x.name}${x.phone ? ` 0${x.phone.slice(3)}` : ''}`).join('\n'),
    }
    : {
      id: o.id, starts_at: o.starts_at, ends_at: o.ends_at,
      title: `${o.status === 'new' ? 'מחכה לאישור: ' : ''}${o.name}, ${o.lines.map((l: { name: string }) => l.name).join(' + ')}${who(o)}`,
      text: [o.phone ? `0${o.phone.slice(3)}` : '', money(o.total), o.note].filter(Boolean).join('\n'),
    }))
  const name = [p.name, seat ? staffName(p.shop, seat) : null].filter(Boolean).join(' · ')
  return new Response(ics(name, events), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300' } })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const from = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
    const ip = (await sha('rep:' + from)).slice(0, 24)
    if (req.method === 'GET') return await calendar(clip(new URL(req.url).searchParams.get('cal') ?? '', 100), ip)
    const raw = await req.text()
    if (raw.length > 120_000) throw new Fail('too_long', 413)
    return json(await route(JSON.parse(raw || '{}') as Body, ip))
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status)
    console.error('[shop]', String(e))
    return e instanceof SyntaxError ? json({ error: 'bad_json' }, 400) : json({ error: 'server' }, 500)
  }
})
