// media — the profile picture and banner of a digital representative.
//   public:   info            (for a list of slugs)
//             pull            (a page built from a site gets that site's own preview pictures, once)
//   owner:    set · clear (avatar, banner, or the picture of one item) · pull with a key (once live, also the large picture on the home page)
//   database: gone            (x-hook-secret; a deleted row takes its file along)
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'
import { bare, candidates, fits, privateIp, safeUrl, sizeOf } from './pull.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const UA = 'ONE-PageReader/1.0 (+https://app.one01.io/privacy/)'
const BUCKET = 'rep-media'
const MAX = { avatar: 600_000, banner: 1_600_000, item: 600_000 }
type Kind = 'avatar' | 'banner'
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
    console.error('[media]', error.message)
    throw new Fail('server', 500)
  }
  return data
}
const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('')
async function limit(bucket: string, seconds: number, max: number) {
  if (!(await must(db.rpc('rep_hit', { p_bucket: bucket, p_seconds: seconds, p_limit: max })))) throw new Fail('slow_down', 429)
}
const link = (path: string) => db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl as string

async function owned(b: Body, ip: string) {
  await limit(`own:${ip}`, 60, 120)
  const p = await must(db.from('rep_profiles').select('id, status, key_hash').eq('slug', clip(b.slug, 40)).maybeSingle())
  if (!p) throw new Fail('not_found', 404)
  if (p.status === 'web' || (await sha(clip(b.key, 100))) !== p.key_hash) {
    await limit(`bad:${ip}`, 3600, 20)
    throw new Fail('wrong_key', 403)
  }
  return p
}

/** Unchecked pictures are never published. */
async function decent(image: string) {
  const r = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}` },
    body: JSON.stringify({ model: 'omni-moderation-latest', input: [{ type: 'image_url', image_url: { url: image } }] }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null)
  const d = await r?.json().catch(() => null)
  if (!r?.ok || !d?.results?.[0]) {
    console.error('[media] moderation', r?.status, d?.error?.message)
    throw new Fail('server', 503)
  }
  if (d.results[0].flagged) throw new Fail('not_allowed')
}

/** A fresh name each time, so nobody is shown a cached old picture. */
async function put(id: number, kind: string, pic: { bytes: Uint8Array; type: string }): Promise<string> {
  const path = `${id}/${kind}-${crypto.randomUUID()}.${pic.type.slice(6).replace('jpeg', 'jpg')}`
  const up = await db.storage.from(BUCKET).upload(path, pic.bytes, { contentType: pic.type, cacheControl: '31536000' })
  if (up.error) {
    console.error('[media] upload', up.error.message)
    throw new Fail('server', 500)
  }
  return path
}

/** `src` is the page a pulled picture came from; null when a person uploaded it. */
async function keep(id: number, kind: Kind, pic: { bytes: Uint8Array; type: string }, src: string | null) {
  const old = await must(db.from('rep_media').select('path').eq('profile_id', id).eq('kind', kind).maybeSingle())
  const path = await put(id, kind, pic)
  await must(db.from('rep_media').upsert({ profile_id: id, kind, path, src }, { onConflict: 'profile_id,kind' }))
  if (old) await db.storage.from(BUCKET).remove([old.path])
  return link(path)
}

/* ── pulling from the business's own site ── */

async function open(start: URL, accept: string, max: number): Promise<{ url: URL; bytes: Uint8Array } | null> {
  let u = start
  for (let hop = 0; hop < 4; hop++) {
    const look = async (t: string) => ((await (await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(u.hostname)}&type=${t}`, {
      headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000),
    })).json()).Answer ?? []).filter((a: { type: number }) => a.type === 1 || a.type === 28).map((a: { data: string }) => a.data)
    const ips = (await Promise.all([look('A'), look('AAAA')])).flat() as string[]
    if (ips.length === 0 || ips.some(privateIp)) return null
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'manual', signal: AbortSignal.timeout(10000) })
    const to = r.headers.get('location')
    if (r.status >= 300 && r.status < 400 && to) {
      await r.body?.cancel()
      const next = safeUrl(to, u.href)
      if (!next) return null
      u = next
      continue
    }
    if (!r.ok || !r.body) { await r.body?.cancel(); return null }
    const parts: Uint8Array[] = []
    let n = 0
    for (const reader = r.body.getReader(); ;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      n += value.length
      if (n > max) { await reader.cancel(); if (accept.startsWith('image')) return null; break }
    }
    const bytes = new Uint8Array(n)
    parts.reduce((at, p) => (bytes.set(p, at), at + p.length), 0)
    return { url: u, bytes }
  }
  return null
}

async function pull(id: number, site: string, owner: boolean, want: Kind[]) {
  const start = safeUrl(site)
  const page = start && await open(start, 'text/html', 1_000_000).catch(() => null)
  if (!page) throw new Fail('site')
  const { logos, covers } = candidates(new TextDecoder().decode(page.bytes), page.url.href, owner)
  const got: Partial<Record<Kind, string>> = {}
  await Promise.all(want.map(async (kind) => {
    for (const c of kind === 'avatar' ? logos : covers) {
      const f = await open(new URL(c), 'image/jpeg,image/png,image/webp', MAX[kind]).catch(() => null)
      const size = f && sizeOf(f.bytes)
      const pic = size && fits(kind, size) ? bare(f.bytes) : null
      if (!pic) continue
      let bin = ''
      for (let i = 0; i < pic.bytes.length; i += 32768) bin += String.fromCharCode(...pic.bytes.subarray(i, i + 32768))
      try { await decent(`data:${pic.type};base64,${btoa(bin)}`) } catch (e) {
        if (e instanceof Fail && e.code === 'not_allowed') continue
        throw e
      }
      got[kind] = await keep(id, kind, pic, page.url.href)
      return
    }
  }))
  return got
}

async function route(b: Body, ip: string, req: Request): Promise<unknown> {
  switch (b.action) {
    case 'info': {
      await limit(`media:${ip}`, 60, 90)
      const slugs = (Array.isArray(b.slugs) ? b.slugs : []).slice(0, 60).map((s) => clip(s, 40)).filter(Boolean)
      if (slugs.length === 0) return { media: {} }
      const rows = await must(db.from('rep_profiles').select('slug, category, rep_media(kind, path, src)').in('slug', slugs))
      // `logo`: pulled from a site, so it's shown whole on white instead of cropped to the circle
      // deno-lint-ignore no-explicit-any
      return { media: Object.fromEntries(rows.map((r: any) => [r.slug, {
        category: r.category, logo: r.rep_media.some((m: any) => m.kind === 'avatar' && m.src), from: r.rep_media.find((m: any) => m.src)?.src ?? null,
        ...Object.fromEntries(r.rep_media.map((m: any) => [m.kind, link(m.path)])),
      }])) }
    }
    case 'pull': {
      await limit(`pull:${ip}`, 86400, 20)
      if (b.key) {
        const p = await owned(b, ip)
        const row = await must(db.from('rep_profiles').select('sources, own_site, rep_media(kind)').eq('id', p.id).single())
        const site = clip(b.url, 500) || (row.own_site ? row.sources[0]?.url : '')
        if (!site) throw new Fail('url')
        // what the owner already has stays, unless the owner asked to replace it
        const have = b.replace === true ? [] : row.rep_media.map((m: { kind: string }) => m.kind)
        // a demo prepared for somebody else's business is limited like any page nobody approved
        return await pull(p.id, site, p.status === 'live', (['avatar', 'banner'] as Kind[]).filter((k) => !have.includes(k)))
      }
      // the address is the one the page was built from, never one the caller sends
      const p = await must(db.from('rep_profiles').select('id, status, own_site, sources, rep_media(kind)').eq('slug', clip(b.slug, 40)).maybeSingle())
      if (!p || p.status !== 'web' || !p.own_site || p.rep_media.length > 0) return {}
      await limit(`pulled:${p.id}`, 86400, 2)
      return await pull(p.id, p.sources[0].url, false, ['avatar', 'banner'])
    }
    case 'set':
    case 'clear': {
      const p = await owned(b, ip)
      const kind = String(b.kind) as keyof typeof MAX
      if (!(kind in MAX)) throw new Fail('image')
      const item = kind === 'item' ? await must(db.from('rep_items').select('id, photo').eq('id', Number(b.item) || 0).eq('profile_id', p.id).maybeSingle()) : null
      if (kind === 'item' && !item) throw new Fail('not_found', 404)
      if (b.action === 'clear') {
        if (kind === 'item') {
          await must(db.from('rep_items').update({ photo: null }).eq('id', item.id))
          if (item.photo) await db.storage.from(BUCKET).remove([item.photo])
          return { url: null }
        }
        await must(db.from('rep_media').delete().eq('profile_id', p.id).eq('kind', kind)) // the trigger removes the file
        return { url: null }
      }
      await limit(`pic:${p.id}`, 86400, 150)
      const m = String(b.image ?? '').match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/)
      if (!m) throw new Fail('image')
      const pic = bare(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)))
      if (!pic) throw new Fail('image')
      if (pic.bytes.length > MAX[kind]) throw new Fail('too_long', 413)
      await decent(String(b.image))
      if (kind === 'item') {
        const path = await put(p.id, 'item', pic)
        await must(db.from('rep_items').update({ photo: path }).eq('id', item.id))
        if (item.photo) await db.storage.from(BUCKET).remove([item.photo])
        return { url: link(path) }
      }
      return { url: await keep(p.id, kind, pic, null) }
    }
    case 'gone': {
      const want = (await must(db.from('rep_settings').select('value').eq('key', 'hook_secret').maybeSingle()))?.value
      if (!want || req.headers.get('x-hook-secret') !== want) throw new Fail('wrong_key', 403)
      await db.storage.from(BUCKET).remove([clip(b.path, 200)])
      return { ok: true }
    }
  }
  throw new Fail('unknown_action')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const raw = await req.text()
    if (raw.length > 2_400_000) throw new Fail('too_long', 413)
    const from = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
    return json(await route(JSON.parse(raw || '{}') as Body, (await sha('rep:' + from)).slice(0, 24), req))
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status)
    console.error('[media]', String(e))
    return e instanceof SyntaxError ? json({ error: 'bad_json' }, 400) : json({ error: 'server' }, 500)
  }
})
