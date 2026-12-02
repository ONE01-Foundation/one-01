// rep — the only door to the digital representative.
//   public:  view · say · poll
//   owner:   draft · create · home · thread · save · answer · reply · mark · forget · remove · handover
//   pages built from the web, and claiming them: web.ts
// Owner calls carry a secret management key; only its hash is stored.
import {
  type Answer, askKey, basis, chatPrompt, cleanFacts, cleanList, clip, compose, composeWeb, dayBound, dayList, DRAFT_PROMPT, dropPhones, findPhone, hold, isQuote, type Item,
  itemFacts, judge, keepable, leadText, makeSlug, normalizePhone, priceOf, type Profile, reading, smallTalk, trouble, type Turn, verifyPrompt, webTrouble,
} from './core.ts'
import { ask, DAY, db, Fail, limit, must, secret, sha } from './base.ts'
import { WEB_ACTIONS, webRoute, webView } from './web.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Max-Age': '7200',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } })

const active = (p: Profile) => p.status !== 'off' && new Date(p.plan_until).getTime() > Date.now()

async function bySlug(slug: unknown): Promise<Profile & { key_hash: string; removed_at: string | null }> {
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
  verified: p.verified ?? null,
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

/** What it sells joins the facts. */
async function stocked(p: Profile): Promise<Item[]> {
  const items: Item[] = p.mode && p.status !== 'web'
    ? await must(db.from('rep_items').select('id, section, name, about, price, minutes, options, state').eq('profile_id', p.id).neq('state', 'off').order('id').limit(150))
    : []
  if (items.length > 0) p.facts = [...p.facts, ...itemFacts(items)]
  else p.mode = null
  return items
}

/** Write an answer, and have somebody else read it before a customer does. */
async function think(p: Profile, turns: Turn[]): Promise<Answer> {
  const now = new Date().toLocaleString('he-IL', {
    timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  })
  const out = await ask([
    { role: 'system', content: chatPrompt(p, now, dayList(new Date())) },
    ...turns.map((t) => ({
      role: t.role === 'customer' ? 'user' : 'assistant',
      content: t.role === 'owner' ? `[תשובה מהבעלים] ${t.body}` : t.body,
    })),
  ], 500)
  const a = judge(out, p, turns, now)
  if (!a.text || isQuote(a.text, p)) return a
  const messages = [{ role: 'system', content: verifyPrompt(p, turns, now, a.text) }]
  let r = reading(await ask(messages, 900, 'verify'), a.text)
  if (r === 'yes') r = reading(await ask(messages, 900, 'second'), a.text)
  return r === 'ok' ? a : hold(a, turns)
}

/* ── answers that were already checked ── */

const FRESH = () => new Date(Date.now() - 7 * DAY * 1000).toISOString()
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
const hashOf = async (p: Profile, text: string) => (await sha(`${basis(p)}|${dayBound(text) ? today() : ''}|${askKey(text)}`)).slice(0, 32)
const keep = (p: Profile, hash: string, a: Answer | null) =>
  must(db.from('rep_answers').upsert({ profile_id: p.id, hash, answer: a, created_at: new Date().toISOString() }, { onConflict: 'profile_id,hash' }))

/** The same answer, dressed for the page. */
function dressed(p: Profile, items: Item[], a: Answer, text: string, before: { lead: boolean; name: boolean }) {
  const reply = p.status === 'web' ? composeWeb(a, text, p) : compose(a, text, before)
  // what the answer is about, with the price the catalog has now
  const about = new Set([...a.cited, ...(a.want?.items ?? []).map((x) => `i${x.id}`)])
  return p.status === 'web'
    ? { reply, sources: [...new Set(p.facts.filter((f) => a.cited.includes(f.id) && f.src).map((f) => f.src!))].slice(0, 3) }
    : {
      reply, want: a.want ?? null, mode: p.mode ?? null, known: !!a.text || !!a.want,
      priced: items.filter((x) => about.has(`i${x.id}`)).slice(0, 6).map(({ id, name, price, minutes }) => ({ id, name, price, minutes })),
    }
}

/** The suggested questions, answered before anybody taps them. What isn't ready yet is prepared after the page is sent. */
async function quick(p: Profile): Promise<Record<string, unknown>> {
  const items = await stocked(p)
  const out: Record<string, unknown> = {}
  const list = await Promise.all(p.suggestions.slice(0, 4).map(async (q) => ({ q, a: priceOf(q, items, p.facts), hash: await hashOf(p, q) })))
  const rows = list.length === 0 ? [] : await must(db.from('rep_answers').select('hash, answer').eq('profile_id', p.id).in('hash', list.map((x) => x.hash)).gt('created_at', FRESH()))
  const todo: typeof list = []
  for (const x of list) {
    const row = rows.find((r: { hash: string }) => r.hash === x.hash)
    const a: Answer | null = x.a ?? row?.answer ?? null
    if (a) out[x.q] = dressed(p, items, a, x.q, { lead: false, name: false })
    else if (!row) todo.push(x)
  }
  // deno-lint-ignore no-explicit-any
  if (todo.length > 0) (globalThis as any).EdgeRuntime?.waitUntil((async () => {
    for (const x of todo) {
      if (!(await must(db.rpc('rep_hit', { p_bucket: `warm:${p.id}`, p_seconds: DAY, p_limit: 24 })))) return
      const a = await think(p, [{ role: 'customer', body: x.q }])
      await keep(p, x.hash, keepable(a, x.q) ? a : null)
    }
  })().catch((e) => console.error('[rep] warm', String(e))))
  return out
}

async function say(b: Record<string, unknown>, ip: string) {
  const text = clip(b.text, 600)
  if (!text) throw new Fail('empty')
  const [p] = await Promise.all([bySlug(b.slug), limit(`say:${ip}`, 3600, 60)])
  if (!active(p)) throw new Fail('inactive', 403)
  let token = clip(b.token, 80)
  const hash = token ? await sha(token) : ''
  const [items, found] = await Promise.all([
    stocked(p),
    hash ? must(db.from('rep_conversations').select('*').eq('token_hash', hash).eq('profile_id', p.id).maybeSingle()) : null,
    limit(`rep:${p.id}`, DAY, p.status === 'live' ? 600 : 80),
  ])
  let conv = found
  if (!conv) {
    token = secret(24)
    conv = await must(
      db.from('rep_conversations').insert({ profile_id: p.id, token_hash: await sha(token) }).select('*').single(),
    )
  }
  if (conv.customer_messages >= 60) throw new Fail('slow_down', 429)

  // A demo or a page built from the web isn't an official channel, so it keeps no phone numbers.
  const web = p.status === 'web'
  const demo = web || p.status === 'demo'
  const said = demo ? dropPhones(text) : text
  const first = conv.customer_messages === 0
  // a question that stands on its own: the first one, or one of the suggested ones
  const alone = first || p.suggestions.some((q) => askKey(q) === askKey(text))
  const key = alone ? await hashOf(p, text) : ''
  const [past, ready] = await Promise.all([
    first ? [] : history(conv.id, 23),
    key ? must(db.from('rep_answers').select('answer').eq('profile_id', p.id).eq('hash', key).gt('created_at', FRESH()).maybeSingle()) : null,
  ])
  const wrote = must(db.from('rep_messages').insert({ conversation_id: conv.id, role: 'customer', body: said }))
  wrote.catch(() => undefined) // waited for below; a failed answer must not turn it into an unhandled error

  let a: Answer
  let reply: string | null = null
  try {
    const known: Answer | null = smallTalk(text) ?? priceOf(text, items, p.facts) ?? ready?.answer ?? null
    a = known ?? await think(p, [...past, { role: 'customer', body: said }])
    if (!known && first && !ready && keepable(a, text)) await keep(p, key, a)
  } catch (e) {
    if (e instanceof Fail && e.status === 429) throw e
    console.error('[rep] answer failed', String(e))
    a = { text: '', cited: [], missing: web ? null : clip(said, 300), ready: false, name: null, need: null }
    reply = web ? webTrouble(text) : trouble(text)
  }
  const shape = dressed(p, items, a, text, { lead: conv.status !== 'open', name: !!conv.customer_name })
  reply ??= shape.reply

  await wrote
  const mine = await must(
    db.from('rep_messages').insert({ conversation_id: conv.id, role: 'rep', body: reply }).select('id').single(),
  )
  if (web) {
    // Kept without the conversation: the business sees what people ask, not who asked.
    const question = a.missing && dropPhones(a.missing).replace(/\S+@\S+/g, '')
    await Promise.all([
      must(db.from('rep_conversations').update({ customer_messages: conv.customer_messages + 1, last_at: new Date().toISOString() }).eq('id', conv.id)),
      question ? must(db.from('rep_questions').select('id').eq('profile_id', p.id).eq('question', question).limit(1))
        .then((same) => (same.length === 0 ? must(db.from('rep_questions').insert({ profile_id: p.id, question })) : null)) : null,
    ])
    return { token, id: mine.id, offer: null, ...shape, reply }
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
  await Promise.all([
    must(db.from('rep_conversations').update(next).eq('id', conv.id)),
    a.missing ? must(db.from('rep_questions').select('id').eq('conversation_id', conv.id).eq('question', a.missing).eq('status', 'open'))
      .then((same) => (same.length === 0 ? must(db.from('rep_questions').insert({ profile_id: p.id, conversation_id: conv.id, question: a.missing })) : null)) : null,
  ])
  const offer = next.status === 'lead' && next.need && p.phone && !demo && !a.want
    ? `https://wa.me/${p.phone}?text=${encodeURIComponent(leadText(p, next))}`
    : null
  return { token, id: mine.id, offer, ...shape, reply }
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
  if (WEB_ACTIONS.has(String(b.action))) return await webRoute(b, ip)
  switch (b.action) {
    /* ───────── public ───────── */
    case 'view': {
      const [p] = await Promise.all([bySlug(b.slug), limit(`view:${ip}`, 60, 60)])
      const mode = p.mode ?? null
      const ready = active(p) && b.quick === true ? await quick(p) : {} // it may clear the mode of a business with an empty catalog
      return {
        quick: ready,
        name: p.name, tagline: p.tagline, greeting: p.greeting, accent: p.accent, suggestions: p.suggestions,
        kind: p.kind, mode, demo: p.status === 'demo', active: active(p), verified: p.verified ?? null, removed: !!p.removed_at,
        site: p.verified === 'site' && p.sources?.[0] ? new URL(p.sources[0].url).hostname.replace(/^www\./, '') : null,
        ...(p.status === 'web' ? webView(p) : {}),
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
      const out = await ask([{ role: 'system', content: DRAFT_PROMPT }, { role: 'user', content: text }], 5000, 'draft')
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
      if (p.removed_at) throw new Fail('removed', 403)
      const f: Record<string, unknown> = { ...fields(patch), updated_at: new Date().toISOString() }
      if (f.name !== undefined && f.name !== p.name) f.verified = null // what was verified is that name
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
    case 'handover': { // the maker of a demo passes it to the business; the maker's key stops working when it's claimed
      const p = await owned(b, ip)
      if (p.status !== 'demo') throw new Fail('claimed', 409)
      const code = secret(20)
      await must(db.from('rep_profiles').update({ claim_hash: await sha(code), claim_until: new Date(Date.now() + 14 * DAY * 1000).toISOString() }).eq('id', p.id))
      return { code }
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
    if (raw.length > 3000000) throw new Fail('too_long', 413)
    const body = JSON.parse(raw || '{}') as Record<string, unknown>
    if (raw.length > 80000 && body.action !== 'shot') throw new Fail('too_long', 413)
    const from = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
    const ip = (await sha('rep:' + from)).slice(0, 24)
    return json(await route(body, ip))
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status)
    console.error('[rep]', String(e))
    return e instanceof SyntaxError ? json({ error: 'bad_json' }, 400) : json({ error: 'server' }, 500)
  }
})
