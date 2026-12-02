// rep — the only door to the digital representative.
//   public:  view · say · poll
//   owner:   draft · create · home · thread · save · answer · reply · mark · forget · remove
// Owner calls carry a secret management key; only its hash is stored.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'
import {
  type Answer, chatPrompt, cleanFacts, cleanList, clip, compose, DRAFT_PROMPT, dropPhones, findPhone, hold, isSupported,
  judge, leadText, makeSlug, normalizePhone, type Profile, trouble, type Turn, verifyPrompt,
} from './core.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const MODEL = 'gpt-4.1'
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
    console.error('[rep] db', error.message)
    throw new Fail('server', 500)
  }
  return data
}

const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const secret = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)))

async function limit(bucket: string, seconds: number, max: number, code = 'slow_down') {
  const ok = await must(db.rpc('rep_hit', { p_bucket: bucket, p_seconds: seconds, p_limit: max }))
  if (!ok) throw new Fail(code, 429)
}

async function ask(messages: { role: string; content: string }[], maxTokens: number): Promise<string> {
  await limit('ai:all', DAY, 4000, 'busy')
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) throw new Fail('server', 503)
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: MODEL, messages, temperature: 0, max_tokens: maxTokens, response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(40000),
  })
  const d = await r.json()
  if (!r.ok) {
    console.error('[rep] openai', r.status, d?.error?.message)
    throw new Fail('ai', 502)
  }
  return String(d.choices?.[0]?.message?.content ?? '')
}

const active = (p: Profile) => p.status !== 'off' && new Date(p.plan_until).getTime() > Date.now()

async function bySlug(slug: unknown): Promise<Profile & { key_hash: string }> {
  const p = await must(db.from('rep_profiles').select('*').eq('slug', clip(slug, 40)).maybeSingle())
  if (!p) throw new Fail('not_found', 404)
  return p
}
async function owned(b: Record<string, unknown>, ip: string) {
  await limit(`own:${ip}`, 60, 120)
  const p = await bySlug(b.slug)
  if ((await sha(clip(b.key, 100))) !== p.key_hash) {
    await limit(`bad:${ip}`, 3600, 20)
    throw new Fail('wrong_key', 403)
  }
  return p
}
const shown = (p: Profile) => ({
  slug: p.slug, kind: p.kind, status: p.status, name: p.name, tagline: p.tagline, greeting: p.greeting,
  phone: p.phone, accent: p.accent, facts: p.facts, suggestions: p.suggestions, plan_until: p.plan_until,
})
async function convOf(p: Profile, id: unknown) {
  const c = await must(
    db.from('rep_conversations').select('*').eq('id', Number(id) || 0).eq('profile_id', p.id).maybeSingle(),
  )
  if (!c) throw new Fail('not_found', 404)
  return c
}
const history = async (id: number, n = 24): Promise<(Turn & { id: number; created_at: string })[]> =>
  (await must(
    db.from('rep_messages').select('id, role, body, created_at').eq('conversation_id', id)
      .order('id', { ascending: false }).limit(n),
  )).reverse()

function fields(b: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  if (b.name !== undefined) {
    out.name = clip(b.name, 80)
    if (!out.name) throw new Fail('name')
  }
  if (b.tagline !== undefined) out.tagline = clip(b.tagline, 160)
  if (b.greeting !== undefined) out.greeting = clip(b.greeting, 300)
  if (/^#[0-9a-f]{6}$/i.test(String(b.accent ?? ''))) out.accent = b.accent
  if (b.facts !== undefined) out.facts = cleanFacts(b.facts)
  if (b.suggestions !== undefined) out.suggestions = cleanList(b.suggestions, 4, 80)
  if (b.phone !== undefined) {
    out.phone = b.phone ? normalizePhone(b.phone) : null
    if (b.phone && !out.phone) throw new Fail('phone')
  }
  return out
}

async function say(b: Record<string, unknown>, ip: string) {
  const text = clip(b.text, 600)
  if (!text) throw new Fail('empty')
  await limit(`say:${ip}`, 3600, 60)
  const p = await bySlug(b.slug)
  if (!active(p)) throw new Fail('inactive', 403)
  await limit(`rep:${p.id}`, DAY, p.status === 'demo' ? 80 : 600)

  let token = clip(b.token, 80)
  let conv = token
    ? await must(
      db.from('rep_conversations').select('*').eq('token_hash', await sha(token)).eq('profile_id', p.id).maybeSingle(),
    )
    : null
  if (!conv) {
    token = secret(24)
    conv = await must(
      db.from('rep_conversations').insert({ profile_id: p.id, token_hash: await sha(token) }).select('*').single(),
    )
  }
  if (conv.customer_messages >= 60) throw new Fail('slow_down', 429)

  // A demo isn't an official channel of the business, so it keeps no phone numbers.
  const demo = p.status === 'demo'
  const said = demo ? dropPhones(text) : text
  await must(db.from('rep_messages').insert({ conversation_id: conv.id, role: 'customer', body: said }))
  const turns = await history(conv.id)
  const now = new Date().toLocaleString('he-IL', {
    timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  })

  let a: Answer
  let reply: string
  try {
    const out = await ask([
      { role: 'system', content: chatPrompt(p, now) },
      ...turns.map((t) => ({
        role: t.role === 'customer' ? 'user' : 'assistant',
        content: t.role === 'owner' ? `[תשובה מהבעלים] ${t.body}` : t.body,
      })),
    ], 500)
    a = judge(out, p, turns, now)
    if (a.text) {
      const check = await ask([{ role: 'system', content: verifyPrompt(p, turns, now, a.text) }], 900)
      if (!isSupported(check, a.text)) a = hold(a, turns)
    }
    reply = compose(a, text, { lead: conv.status !== 'open', name: !!conv.customer_name })
  } catch (e) {
    if (e instanceof Fail && e.status === 429) throw e
    console.error('[rep] answer failed', String(e))
    a = { text: '', missing: clip(said, 300), ready: false, name: null, need: null }
    reply = trouble(text)
  }

  const mine = await must(
    db.from('rep_messages').insert({ conversation_id: conv.id, role: 'rep', body: reply }).select('id').single(),
  )
  if (a.missing) {
    const same = await must(
      db.from('rep_questions').select('id').eq('conversation_id', conv.id).eq('question', a.missing).eq('status', 'open'),
    )
    if (same.length === 0) {
      await must(db.from('rep_questions').insert({ profile_id: p.id, conversation_id: conv.id, question: a.missing }))
    }
  }
  const phone = demo ? null : findPhone(text) ?? conv.customer_phone
  const next = {
    customer_name: a.name ?? conv.customer_name,
    need: a.need ?? conv.need,
    customer_phone: phone,
    customer_messages: conv.customer_messages + 1,
    last_at: new Date().toISOString(),
    status: conv.status === 'done' ? 'done' : a.ready || phone || conv.status === 'lead' ? 'lead' : 'open',
  }
  await must(db.from('rep_conversations').update(next).eq('id', conv.id))
  const offer = next.status === 'lead' && next.need && p.phone && !demo
    ? `https://wa.me/${p.phone}?text=${encodeURIComponent(leadText(p, next))}`
    : null
  return { token, id: mine.id, reply, offer }
}

async function answer(b: Record<string, unknown>, ip: string) {
  const p = await owned(b, ip)
  const q = await must(
    db.from('rep_questions').select('*').eq('id', Number(b.id) || 0).eq('profile_id', p.id).maybeSingle(),
  )
  if (!q) throw new Fail('not_found', 404)
  const text = clip(b.text, 600)
  const at = new Date().toISOString()
  if (!text) {
    await must(db.from('rep_questions').update({ status: 'dismissed', answered_at: at }).eq('id', q.id))
    return { profile: shown(p) }
  }
  await must(db.from('rep_questions').update({ status: 'answered', answer: text, answered_at: at }).eq('id', q.id))
  if (q.conversation_id) {
    await must(db.from('rep_messages').insert({ conversation_id: q.conversation_id, role: 'owner', body: text }))
    await must(db.from('rep_conversations').update({ last_at: at }).eq('id', q.conversation_id))
  }
  if (b.remember !== true) return { profile: shown(p) }
  const facts = cleanFacts([...p.facts, { id: `q${q.id}`, topic: clip(q.question, 60), text, tier: 'open' }])
  return {
    profile: shown(
      await must(db.from('rep_profiles').update({ facts, updated_at: at }).eq('id', p.id).select('*').single()),
    ),
  }
}

async function route(b: Record<string, unknown>, ip: string): Promise<unknown> {
  switch (b.action) {
    /* ───────── public ───────── */
    case 'view': {
      await limit(`view:${ip}`, 60, 60)
      const p = await bySlug(b.slug)
      return {
        name: p.name, tagline: p.tagline, greeting: p.greeting, accent: p.accent, suggestions: p.suggestions,
        kind: p.kind, demo: p.status === 'demo', active: active(p),
      }
    }
    case 'say':
      return await say(b, ip)
    case 'poll': {
      await limit(`poll:${ip}`, 60, 40)
      const p = await bySlug(b.slug)
      const conv = await must(
        db.from('rep_conversations').select('id').eq('token_hash', await sha(clip(b.token, 80)))
          .eq('profile_id', p.id).maybeSingle(),
      )
      if (!conv) return { messages: [] }
      return {
        messages: await must(
          db.from('rep_messages').select('id, role, body').eq('conversation_id', conv.id)
            .gt('id', Number(b.after) || 0).order('id').limit(80),
        ),
      }
    }

    /* ───────── owner ───────── */
    case 'draft': {
      const text = clip(b.text, 12000)
      if (text.length < 20) throw new Fail('too_short')
      await limit(`draft:${ip}`, DAY, 40)
      const out = await ask([{ role: 'system', content: DRAFT_PROMPT }, { role: 'user', content: text }], 5000)
      const d = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as Record<string, unknown>
      return {
        name: clip(d.name, 80), tagline: clip(d.tagline, 160), greeting: clip(d.greeting, 300),
        phone: normalizePhone(d.phone), facts: cleanFacts(d.facts), suggestions: cleanList(d.suggestions, 4, 80),
      }
    }
    case 'create': {
      await limit(`create:${ip}`, DAY, 30)
      const live = b.status === 'live'
      if (live && b.authorized !== true) throw new Fail('authorize')
      const f = fields({
        name: b.name ?? '', tagline: b.tagline ?? '', greeting: b.greeting ?? '', phone: b.phone ?? null,
        facts: b.facts ?? [], suggestions: b.suggestions ?? [], accent: b.accent,
      })
      const key = secret(20)
      const row = await must(
        db.from('rep_profiles').insert({
          ...f, kind: b.kind === 'person' ? 'person' : 'business', status: live ? 'live' : 'demo',
          slug: makeSlug(String(f.name), secret(3)), key_hash: await sha(key),
        }).select('*').single(),
      )
      return { key, profile: shown(row) }
    }
    case 'home': {
      const p = await owned(b, ip)
      const since = new Date(Date.now() - 7 * DAY * 1000).toISOString()
      const count = () => db.from('rep_conversations').select('id', { count: 'exact', head: true }).eq('profile_id', p.id).gte('created_at', since)
      const [conversations, questions, week, leads] = await Promise.all([
        must(
          db.from('rep_conversations')
            .select('id, customer_name, customer_phone, need, status, customer_messages, last_at')
            .eq('profile_id', p.id).order('last_at', { ascending: false }).limit(60),
        ),
        must(
          db.from('rep_questions').select('id, conversation_id, question, created_at')
            .eq('profile_id', p.id).eq('status', 'open').order('id', { ascending: false }).limit(50),
        ),
        count(),
        count().in('status', ['lead', 'done']),
      ])
      return { profile: shown(p), conversations, questions, week: { conversations: week.count ?? 0, leads: leads.count ?? 0 } }
    }
    case 'thread': {
      const c = await convOf(await owned(b, ip), b.id)
      return { messages: await history(c.id, 150) }
    }
    case 'save': {
      const p = await owned(b, ip)
      const patch = (b.patch ?? {}) as Record<string, unknown>
      const f: Record<string, unknown> = { ...fields(patch), updated_at: new Date().toISOString() }
      if (patch.status === 'live') {
        if (b.authorized !== true) throw new Fail('authorize')
        f.status = 'live'
      } else if (patch.status === 'off') f.status = 'off'
      return { profile: shown(await must(db.from('rep_profiles').update(f).eq('id', p.id).select('*').single())) }
    }
    case 'answer':
      return await answer(b, ip)
    case 'reply': {
      const c = await convOf(await owned(b, ip), b.id)
      const text = clip(b.text, 1000)
      if (!text) throw new Fail('empty')
      await must(db.from('rep_messages').insert({ conversation_id: c.id, role: 'owner', body: text }))
      await must(db.from('rep_conversations').update({ last_at: new Date().toISOString() }).eq('id', c.id))
      return { messages: await history(c.id, 150) }
    }
    case 'mark': {
      const c = await convOf(await owned(b, ip), b.id)
      await must(db.from('rep_conversations').update({ status: b.done === true ? 'done' : 'lead' }).eq('id', c.id))
      return { ok: true }
    }
    case 'forget': { // a customer asked to be deleted
      const c = await convOf(await owned(b, ip), b.id)
      await must(db.from('rep_conversations').delete().eq('id', c.id))
      return { ok: true }
    }
    case 'remove': {
      const p = await owned(b, ip)
      if (b.confirm !== p.slug) throw new Fail('confirm')
      await must(db.from('rep_profiles').delete().eq('id', p.id))
      return { ok: true }
    }
  }
  throw new Fail('unknown_action')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const raw = await req.text()
    if (raw.length > 80000) throw new Fail('too_long', 413)
    const body = JSON.parse(raw || '{}') as Record<string, unknown>
    const from = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
    const ip = (await sha('rep:' + from)).slice(0, 24)
    return json(await route(body, ip))
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status)
    console.error('[rep]', String(e))
    return e instanceof SyntaxError ? json({ error: 'bad_json' }, 400) : json({ error: 'server' }, 500)
  }
})
