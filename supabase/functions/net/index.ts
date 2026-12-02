// net — alerts, plans and the network around the digital representative.
//   public:   info · list · wants · post · mine · voice · report · close
//   owner:    owner · presence · offer · sub · unsub · plan      (slug + management key)
//   operator: admin · approve · settings · judge                 (operator key)
//   database: hook                                               (x-hook-secret)
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const CATEGORIES = ['fitness', 'beauty', 'home', 'auto', 'learn', 'health', 'food', 'digital', 'law', 'other']
const DAY = 86400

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
    console.error('[net] db', error.message)
    throw new Fail('server', 500)
  }
  return data
}
type Body = Record<string, unknown>
const clip = (v: unknown, max: number) =>
  typeof v === 'string' ? v.split(String.fromCharCode(0)).join('').trim().slice(0, max) : ''
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const secret = () => hex(crypto.getRandomValues(new Uint8Array(24)))
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const text64 = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)))

async function hit(bucket: string, seconds: number, max: number): Promise<boolean> {
  return await must(db.rpc('rep_hit', { p_bucket: bucket, p_seconds: seconds, p_limit: max }))
}
async function limit(bucket: string, seconds: number, max: number) {
  if (!(await hit(bucket, seconds, max))) throw new Fail('slow_down', 429)
}
async function setting(key: string) {
  return (await must(db.from('rep_settings').select('value').eq('key', key).maybeSingle()))?.value ?? null
}

/* ── push: a signal with no content, so nothing about a customer leaves here ── */

const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/
function pushEndpoint(v: unknown): string {
  try {
    const u = new URL(clip(v, 1000))
    if (u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname) && !u.port) return u.href
  } catch { /* falls through */ }
  throw new Fail('push')
}
async function vapid(): Promise<{ pub: string; jwk: JsonWebKey }> {
  const have = await setting('vapid')
  if (have) return have
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const value = { pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) }
  await must(db.from('rep_settings').upsert({ key: 'vapid', value }, { onConflict: 'key', ignoreDuplicates: true }))
  return await setting('vapid')
}
async function knock(profileId: number | null): Promise<number> {
  let q = db.from('rep_push').select('id, endpoint')
  q = profileId === null ? q.is('profile_id', null) : q.eq('profile_id', profileId)
  const subs = await must(q.limit(10))
  if (subs.length === 0) return 0
  const { pub, jwk } = await vapid()
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  let sent = 0
  await Promise.all(subs.map(async (s: { id: number; endpoint: string }) => {
    try {
      const head = `${text64({ typ: 'JWT', alg: 'ES256' })}.${
        text64({ aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://app.one01.io' })
      }`
      const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head))
      const r = await fetch(s.endpoint, {
        method: 'POST',
        headers: { Authorization: `vapid t=${head}.${b64(sig)}, k=${pub}`, TTL: '86400', Urgency: 'high', 'Content-Length': '0' },
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      })
      if (r.ok) sent++
      else if (r.status === 404 || r.status === 410) await db.from('rep_push').delete().eq('id', s.id)
      else console.error('[net] push', r.status, (await r.text()).slice(0, 200))
    } catch (e) {
      console.error('[net] push', String(e))
    }
  }))
  return sent
}

/* ── public text: no contact details, and nothing abusive ── */

const anonymous = (s: string) =>
  s.replace(/\S+@\S+\.\S+/g, '').replace(/(https?:\/\/|www\.)\S+/gi, '').replace(/\b\S+\.(com|co\.il|net|org|io|me)\b\S*/gi, '')
    .replace(/(^|\s)@\w+/g, ' ').replace(/(?:\+?\d[\s-]?){7,}/g, '').replace(/\s{2,}/g, ' ').trim()
async function decent(text: string) {
  const key = Deno.env.get('OPENAI_API_KEY')
  let r: Response
  try {
    r = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: 'omni-moderation-latest', input: text }),
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    throw new Fail('server', 503)
  }
  const d = await r.json().catch(() => null)
  if (!r.ok || !d?.results?.[0]) throw new Fail('server', 503) // unchecked text is never published
  if (d.results[0].flagged) throw new Fail('not_allowed')
}

/* ── who is calling ── */

async function owned(b: Body, ip: string) {
  await limit(`own:${ip}`, 60, 120)
  const p = await must(db.from('rep_profiles').select('*').eq('slug', clip(b.slug, 40)).maybeSingle())
  if (!p) throw new Fail('not_found', 404)
  if ((await sha(clip(b.key, 100))) !== p.key_hash) {
    await limit(`bad:${ip}`, 3600, 20)
    throw new Fail('wrong_key', 403)
  }
  return p
}
async function operator(b: Body, ip: string) {
  await limit(`op:${ip}`, 60, 60)
  if ((await sha(clip(b.op, 100))) !== (await setting('operator_hash'))) {
    await limit(`bad:${ip}`, 3600, 20)
    throw new Fail('wrong_key', 403)
  }
}
const cat = (v: unknown) => (CATEGORIES.includes(String(v)) ? String(v) : 'other')
const now = () => new Date().toISOString()
const alive = (p: { status: string; plan_until: string }) => p.status === 'live' && new Date(p.plan_until).getTime() > Date.now()
const WANT = 'id, text, category, area, voices, created_at'

async function withOffers(wants: { id: number }[]) {
  if (wants.length === 0) return []
  const offers = await must(
    db.from('net_offers').select('want_id, body, created_at, rep_profiles!inner(slug, name, accent, status, plan_until)')
      .in('want_id', wants.map((w) => w.id)).order('id').limit(400),
  )
  return wants.map((w) => ({
    ...w,
    // deno-lint-ignore no-explicit-any
    offers: offers.filter((o: any) => o.want_id === w.id && alive(o.rep_profiles)).slice(0, 12)
      // deno-lint-ignore no-explicit-any
      .map((o: any) => ({ body: o.body, slug: o.rep_profiles.slug, name: o.rep_profiles.name, accent: o.rep_profiles.accent })),
  }))
}

async function route(b: Body, ip: string, req: Request): Promise<unknown> {
  switch (b.action) {
    /* ───────── public ───────── */
    case 'info': {
      await limit(`info:${ip}`, 60, 60)
      const plan = (await setting('plan')) ?? {}
      return { vapid: (await vapid()).pub, price: plan.price ?? null, pay_url: plan.pay_url ?? null }
    }
    case 'list': {
      await limit(`list:${ip}`, 60, 60)
      let q = db.from('rep_profiles').select('slug, name, tagline, category, area, accent, status, verified, sources').eq('listed', true).in('status', ['live', 'web']).gt('plan_until', now())
      if (b.category) q = q.eq('category', cat(b.category))
      // official representatives first ('live' sorts before 'web'); a page built from the web says where it was read
      // deno-lint-ignore no-explicit-any
      const reps = (await must(q.order('status').order('updated_at', { ascending: false }).limit(60))).map(({ status, sources, ...r }: any) => ({
        ...r, web: status === 'web', host: status === 'web' ? new URL(sources[0].url).hostname.replace(/^www\./, '') : null,
      }))
      return { reps }
    }
    case 'wants': {
      await limit(`list:${ip}`, 60, 60)
      let q = db.from('net_wants').select(WANT).eq('status', 'open').gt('expires_at', now())
      if (b.category) q = q.eq('category', cat(b.category))
      if (Number(b.id)) q = q.eq('id', Number(b.id))
      if (Number(b.before)) q = q.lt('id', Number(b.before))
      return { wants: await withOffers(await must(q.order('id', { ascending: false }).limit(20))) }
    }
    case 'post': {
      const text = anonymous(clip(b.text, 280))
      if (text.length < 8) throw new Fail('too_short')
      await limit(`post:${ip}`, DAY, 8)
      await limit('post:all', DAY, 500)
      const area = anonymous(clip(b.area, 40))
      await decent(`${text}\n${area}`)
      const token = secret()
      const category = cat(b.category)
      const w = await must(
        db.from('net_wants').insert({ token_hash: await sha(token), text, category, area }).select(WANT).single(),
      )
      const reps = await must(
        db.from('rep_profiles').select('id').eq('listed', true).eq('status', 'live').eq('category', category).gt('plan_until', now()).limit(50),
      )
      // deno-lint-ignore no-explicit-any
      ;(globalThis as any).EdgeRuntime?.waitUntil?.(Promise.all(reps.map(async (r: { id: number }) => {
        if (await hit(`push:${r.id}:want`, 3600, 3)) await knock(r.id)
      })).catch(() => undefined))
      return { token, want: { ...w, offers: [] } }
    }
    case 'mine': {
      await limit(`list:${ip}`, 60, 60)
      const tokens = (Array.isArray(b.tokens) ? b.tokens : []).slice(0, 20).map((t) => clip(t, 80)).filter(Boolean)
      if (tokens.length === 0) return { wants: [] }
      const hashes = await Promise.all(tokens.map(sha))
      return { wants: await withOffers(await must(db.from('net_wants').select(`${WANT}, status`).in('token_hash', hashes).neq('status', 'removed').order('id', { ascending: false }))) }
    }
    case 'close': {
      await limit(`list:${ip}`, 60, 60)
      await must(db.from('net_wants').update({ status: 'closed' }).eq('token_hash', await sha(clip(b.token, 80))).eq('status', 'open'))
      return { ok: true }
    }
    case 'voice':
    case 'report': {
      await limit(`${b.action}:${ip}`, DAY, b.action === 'voice' ? 60 : 10)
      const device = clip(b.device, 80)
      if (device.length < 16) throw new Fail('device')
      const w = await must(db.from('net_wants').select('id').eq('id', Number(b.id) || 0).eq('status', 'open').maybeSingle())
      if (!w) throw new Fail('not_found', 404)
      const voices = await must(db.rpc('net_voice', { p_want: w.id, p_voice: await sha(`v:${device}`), p_kind: b.action === 'voice' ? 'want' : 'report' }))
      return { voices }
    }

    /* ───────── owner ───────── */
    case 'owner': {
      const p = await owned(b, ip)
      const [wants, mine, payments, devices, plan] = await Promise.all([
        must(db.from('net_wants').select(WANT).eq('status', 'open').eq('category', p.category).gt('expires_at', now()).order('id', { ascending: false }).limit(40)),
        must(db.from('net_offers').select('want_id, body').eq('profile_id', p.id).order('id', { ascending: false }).limit(200)),
        must(db.from('rep_payments').select('id, months, status, created_at').eq('profile_id', p.id).order('id', { ascending: false }).limit(3)),
        db.from('rep_push').select('id', { count: 'exact', head: true }).eq('profile_id', p.id),
        setting('plan'),
      ])
      return {
        category: p.category, area: p.area, listed: p.listed, wants, offers: mine, payments, devices: devices.count ?? 0,
        price: plan?.price ?? null, pay_url: plan?.pay_url ?? null,
      }
    }
    case 'presence': {
      const p = await owned(b, ip)
      const listed = b.listed === true
      if (listed && !alive(p)) throw new Fail('not_live')
      const area = clip(b.area, 40)
      if (listed) await decent(`${p.name}\n${p.tagline}\n${area}`)
      await must(db.from('rep_profiles').update({ listed, category: cat(b.category), area, updated_at: now() }).eq('id', p.id))
      return { ok: true }
    }
    case 'offer': {
      const p = await owned(b, ip)
      if (!alive(p) || !p.listed) throw new Fail('not_listed')
      const body = anonymous(clip(b.text, 400))
      if (body.length < 2) throw new Fail('too_short')
      await limit(`offer:${p.id}`, DAY, 40)
      const w = await must(db.from('net_wants').select('id').eq('id', Number(b.id) || 0).eq('status', 'open').maybeSingle())
      if (!w) throw new Fail('not_found', 404)
      await decent(body)
      await must(db.from('net_offers').upsert({ want_id: w.id, profile_id: p.id, body }, { onConflict: 'want_id,profile_id' }))
      return { ok: true }
    }
    case 'sub':
    case 'unsub': {
      const id = b.op ? (await operator(b, ip), null) : (await owned(b, ip)).id
      const endpoint = pushEndpoint(b.endpoint)
      if (b.action === 'unsub') {
        const q = db.from('rep_push').delete().eq('endpoint', endpoint)
        await must(id === null ? q.is('profile_id', null) : q.eq('profile_id', id))
        return { ok: true }
      }
      await must(db.from('rep_push').upsert({ profile_id: id, endpoint }, { onConflict: 'profile_id,endpoint', ignoreDuplicates: true }))
      return { ok: true, sent: await knock(id) } // the first alert is the test
    }
    case 'plan': {
      const p = await owned(b, ip)
      await limit(`plan:${p.id}`, DAY, 5)
      const open = await must(db.from('rep_payments').select('id').eq('profile_id', p.id).eq('status', 'pending').limit(1))
      if (open.length > 0) throw new Fail('pending')
      const months = Math.min(12, Math.max(1, Math.round(Number(b.months) || 1)))
      await must(db.from('rep_payments').insert({ profile_id: p.id, months, note: clip(b.note, 200) }))
      await knock(null)
      return { ok: true }
    }

    /* ───────── operator ───────── */
    case 'admin': {
      await operator(b, ip)
      const since = new Date(Date.now() - 7 * DAY * 1000).toISOString()
      const [reps, payments, review, recent, plan] = await Promise.all([
        must(db.from('rep_profiles').select('id, slug, name, kind, status, plan_until, listed, category, verified, created_at').neq('status', 'web').is('removed_at', null).order('id', { ascending: false }).limit(300)),
        must(db.from('rep_payments').select('id, profile_id, months, note, created_at').eq('status', 'pending').order('id')),
        must(db.from('net_wants').select(`${WANT}, reports`).eq('status', 'review').order('id')),
        must(db.from('rep_conversations').select('profile_id').gte('last_at', since).limit(5000)),
        setting('plan'),
      ])
      const talks: Record<number, number> = {}
      for (const c of recent) talks[c.profile_id] = (talks[c.profile_id] ?? 0) + 1
      // deno-lint-ignore no-explicit-any
      return { reps: reps.map((r: any) => ({ ...r, week: talks[r.id] ?? 0 })), payments, review, plan: plan ?? {} }
    }
    case 'approve': {
      await operator(b, ip)
      const pay = await must(db.from('rep_payments').select('*').eq('id', Number(b.id) || 0).eq('status', 'pending').maybeSingle())
      if (!pay) throw new Fail('not_found', 404)
      const ok = b.ok === true
      // claim the row first, so two taps can't add the time twice
      const claimed = await must(
        db.from('rep_payments').update({ status: ok ? 'approved' : 'declined', decided_at: now() }).eq('id', pay.id).eq('status', 'pending').select('id'),
      )
      if (claimed.length === 0) throw new Fail('not_found', 404)
      if (ok) {
        const p = await must(db.from('rep_profiles').select('plan_until').eq('id', pay.profile_id).single())
        const from = Math.max(Date.now(), new Date(p.plan_until).getTime())
        await must(db.from('rep_profiles').update({ plan_until: new Date(from + pay.months * 30 * DAY * 1000).toISOString() }).eq('id', pay.profile_id))
        await knock(pay.profile_id)
      }
      return { ok: true }
    }
    case 'settings': {
      await operator(b, ip)
      const pay_url = clip(b.pay_url, 500)
      if (pay_url && !/^https:\/\/[^\s]+$/.test(pay_url)) throw new Fail('url')
      await must(db.from('rep_settings').upsert({ key: 'plan', value: { price: clip(b.price, 60) || null, pay_url: pay_url || null } }))
      return { ok: true }
    }
    case 'judge': {
      await operator(b, ip)
      await must(db.from('net_wants').update({ status: b.keep === true ? 'open' : 'removed' }).eq('id', Number(b.id) || 0).eq('status', 'review'))
      return { ok: true }
    }

    /* ───────── database ───────── */
    case 'hook': {
      if ((req.headers.get('x-hook-secret') ?? '') !== (await setting('hook_secret'))) throw new Fail('wrong_key', 403)
      if (b.kind === 'claim') return { sent: (await hit('push:op', 60, 2)) ? await knock(null) : 0 }
      const id = Number(b.profile_id) || 0
      if (!id || !(await hit(`push:${id}`, 60, 2))) return { sent: 0 }
      return { sent: await knock(id) }
    }
  }
  throw new Fail('unknown_action')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const raw = await req.text()
    if (raw.length > 20000) throw new Fail('too_long', 413)
    const from = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
    return json(await route(JSON.parse(raw || '{}') as Body, (await sha('net:' + from)).slice(0, 24), req))
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status)
    console.error('[net]', String(e))
    return e instanceof SyntaxError ? json({ error: 'bad_json' }, 400) : json({ error: 'server' }, 500)
  }
})
