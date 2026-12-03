// web-search — live web facts for ONE, with source links.
//   POST { query, lang? } → { text, citations[] }
// The Responses API with the web_search tool, on gpt-6-luna (gpt-5.6-luna when
// it fails). gpt-4o, used before, shuts down on 2027-01-14.
import { createClient } from 'npm:@supabase/supabase-js@2.93.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const MODELS = ['gpt-6-luna', 'gpt-5.6-luna']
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

// Citation markers come inline as private-use characters; the links are returned separately.
function cleanText(s: string): string {
  const START = String.fromCharCode(0xe200)
  const END = String.fromCharCode(0xe201)
  return s
    .replace(new RegExp(START + '[\\s\\S]*?' + END, 'g'), '')
    .replace(new RegExp('[\\uE000-\\uF8FF]', 'g'), '')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const key = Deno.env.get('OPENAI_API_KEY')
  if (!key) return json({ error: 'not configured' }, 503)

  const b = await req.json().catch(() => ({}))
  const query = typeof b?.query === 'string' ? b.query.trim().slice(0, 600) : ''
  const lang = b?.lang === 'he' ? 'he' : 'en'
  if (!query) return json({ error: 'empty query' }, 400)
  if (!(await allowed(req, 'search', 30, 400))) return json({ error: 'slow_down' }, 429)

  const instructions = lang === 'he'
    ? 'אתה מנוע המידע של ONE. ענה על השאלה עם מידע עדכני ומדויק מהאינטרנט. היה תמציתי (2–4 משפטים או רשימה קצרה), כלול נתונים ומספרים מרכזיים, וענה בעברית.'
    : "You are ONE's research engine. Answer with current, accurate info from the web. Be concise (2-4 sentences or a short list), include key facts and figures, and reply in English."

  try {
    for (const model of MODELS) {
      const r = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, tools: [{ type: 'web_search' }], reasoning: { effort: 'low' }, max_output_tokens: 1500, instructions, input: query }),
        signal: AbortSignal.timeout(60000),
      }).catch((e) => { console.error('[web-search] fetch', model, String(e)); return null })
      const d = await r?.json().catch(() => null)
      if (!r?.ok) {
        console.error('[web-search] openai', model, r?.status, d?.error?.message)
        continue
      }
      let text = ''
      const citations: { url: string; title: string }[] = []
      for (const item of d?.output ?? []) {
        if (item?.type !== 'message') continue
        for (const c of item?.content ?? []) {
          if (c?.type !== 'output_text') continue
          text += c.text ?? ''
          for (const a of c?.annotations ?? []) {
            if (a?.type === 'url_citation' && a?.url && !citations.some((x) => x.url === a.url)) citations.push({ url: a.url, title: a.title || a.url })
          }
        }
      }
      if (!text && typeof d?.output_text === 'string') text = d.output_text
      if (!text) continue
      console.log('[web-search] ok', model, d?.usage?.input_tokens, d?.usage?.output_tokens)
      return json({ text: cleanText(text), citations: citations.slice(0, 5) })
    }
    return json({ error: 'search failed' }, 502)
  } catch (err) {
    console.error('[web-search] error', String(err))
    return json({ error: 'server' }, 500)
  }
})
