// ai-image — a cover picture for a unit, drawn once and kept as shared stock in
// the public `unit-images` bucket: the same topic is never drawn twice.
//   POST { prompt, key? } → { url, cached? }
// gpt-image-1 was shut down on 2026-10-23; this draws with gpt-image-2.6-flare
// (2.5-flare when it fails), quality low. Old .png stock is still served.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const BUCKET = 'unit-images'
const DRAWS = ['gpt-image-2.6-flare', 'gpt-image-2.5-flare']
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } })

/* ── a daily allowance: per connection, and for the whole app (rep_hit; numbers can be changed in rep_settings.limits) ── */
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')
async function allowed(req: Request, name: string, perIp: number, all: number): Promise<boolean> {
  const ip = (await sha('app:' + (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim())).slice(0, 24)
  const hit = async (bucket: string, n: number) => {
    const { data, error } = await db.rpc('rep_hit', { p_bucket: bucket, p_seconds: 86400, p_limit: n })
    if (error) console.error(`[${name}] limit`, error.message)
    return error ? true : data === true // the app keeps working if the counter can't be reached
  }
  return (await hit(`${name}:${ip}`, perIp)) && (await hit(`${name}:all`, all))
}

// A stable, ASCII-safe file name even for a Hebrew prompt.
function hash(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
async function stored(name: string): Promise<string | null> {
  const { data } = await db.storage.from(BUCKET).list('', { search: name })
  return data?.some((f) => f.name === name) ? db.storage.from(BUCKET).getPublicUrl(name).data.publicUrl : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) return json({ error: 'AI image service not configured' }, 503)

  try {
    const b = await req.json().catch(() => ({}))
    const prompt = typeof b?.prompt === 'string' ? b.prompt.trim().slice(0, 1200) : ''
    if (!prompt) return json({ error: 'prompt is required' }, 400)
    const stable = typeof b.key === 'string' && b.key.trim() ? b.key.trim() : prompt
    const base = prompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'unit'
    const name = `${base}-${hash(stable)}`

    // drawn before? then it costs nothing
    const old = (await stored(`${name}.png`)) ?? (await stored(`${name}.jpg`))
    if (old) return json({ url: old, cached: true })
    if (!(await allowed(req, 'img', 10, 60))) return json({ error: 'slow_down' }, 429)

    let bytes: Uint8Array | null = null
    for (const model of DRAWS) {
      const r = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, prompt, size: '1024x1024', quality: 'low', n: 1, output_format: 'jpeg', output_compression: 88 }),
        signal: AbortSignal.timeout(110000),
      }).catch((e) => { console.error('[ai-image] fetch', model, String(e)); return null })
      const d = await r?.json().catch(() => null)
      const b64 = d?.data?.[0]?.b64_json as string | undefined
      if (r?.ok && b64) {
        bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
        console.log('[ai-image] drawn', model, d?.usage?.output_tokens)
        break
      }
      console.error('[ai-image] openai', model, r?.status, d?.error?.message)
    }
    if (!bytes) return json({ error: 'image generation failed' }, 502)

    const path = `${name}.jpg`
    const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true })
    if (error) return json({ error: error.message }, 500)
    return json({ url: db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl })
  } catch (err) {
    console.error('[ai-image] error', String(err))
    return json({ error: 'server' }, 500)
  }
})
