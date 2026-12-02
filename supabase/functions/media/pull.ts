// pull — finding a business's logo and cover on its own site. Pure, no network.
//
// For a page nobody approved: only the pictures the site itself publishes for
// link previews (what WhatsApp shows when you send the link). For the owner,
// with the owner's key: also the large picture on the home page.

/** A public https address with a real name, or null. Same rules as rep/read.ts; the functions are deployed apart. */
export function safeUrl(v: string, base?: string): URL | null {
  try {
    const u = new URL(v.trim().replace(/&amp;/g, '&'), base)
    if (u.protocol === 'http:') u.protocol = 'https:'
    const h = u.hostname.toLowerCase()
    if (u.protocol !== 'https:' || u.port || u.username || u.password || u.href.length > 1500) return null
    if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(h)) return null
    if (/\.(local|localhost|internal|intranet|test|example|invalid|arpa|onion|home|lan|corp)$/.test(h)) return null
    if (/(^|\.)(google\.[a-z.]+|googleusercontent\.com|facebook\.com|fbcdn\.net|instagram\.com|cdninstagram\.com|tiktok\.com|youtube\.com|ytimg\.com|wolt\.com)$/.test(h)) return null
    return u
  } catch {
    return null
  }
}
export function privateIp(ip: string): boolean {
  if (ip.includes(':')) return /^(::1?$|::ffff:|f[cd]|fe[89ab]|64:ff9b:)/i.test(ip)
  return /^(0|10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.168|192\.0\.0|198\.1[89]|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|22[4-9]|2[3-5]\d)\./.test(ip)
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]{1,1500})"|'([^']{1,1500})')`, 'i'))?.slice(1).find(Boolean) ?? ''

/** Addresses worth trying, best first. */
export function candidates(html: string, base: string, owner: boolean): { logos: string[]; covers: string[] } {
  const logos: string[] = []
  const shared: string[] = []
  const photos: string[] = []
  const put = (list: string[], v: string) => {
    const u = v && safeUrl(v, base)
    if (u && !/\.(svg|ico|gif)$/i.test(u.pathname) && !list.includes(u.href)) list.push(u.href)
  }
  const small: string[] = []
  for (const [tag] of html.slice(0, 500_000).matchAll(/<(?:meta|link|img)\b[^>]{0,3000}>/gi)) {
    const what = (attr(tag, 'property') || attr(tag, 'name')).toLowerCase()
    const rel = attr(tag, 'rel').toLowerCase()
    if (/^og:image(:secure_url|:url)?$|^twitter:image(:src)?$/.test(what)) put(shared, attr(tag, 'content'))
    else if (rel.startsWith('apple-touch-icon')) put(logos, attr(tag, 'href'))
    else if (/(^| )icon$/.test(rel)) put(small, attr(tag, 'href'))
    else if (owner && /^<img/i.test(tag) && photos.length < 12) {
      const set = attr(tag, 'srcset') || attr(tag, 'data-srcset')
      const sized = set.split(/,\s+/).map((x) => x.trim().split(/\s+/)).map(([u, w]) => ({ u, w: Number((w ?? '').replace('w', '')) || 0 }))
        .filter((x) => x.w >= 700 && x.w <= 1700).sort((a, b) => b.w - a.w)[0]?.u
      put(photos, sized ?? (attr(tag, 'data-src') || attr(tag, 'src')))
    }
  }
  const ld = html.match(/"logo"\s*:\s*(?:\{[^}]{0,400}?"url"\s*:\s*)?"([^"]{8,800})"/)?.[1]?.replace(/\\\//g, '/')
  if (ld) put(logos, ld)
  return { logos: [...logos, ...shared, ...small].slice(0, 7), covers: [...shared, ...photos].slice(0, 10) }
}

/** Width and height from the file itself. Null for anything that isn't a JPEG, PNG or WebP. */
export function sizeOf(d: Uint8Array): { w: number; h: number; type: string } | null {
  const be = (i: number) => (d[i] << 8) | d[i + 1]
  const tag = (i: number) => String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3])
  if (d.length < 40) return null
  if (d[0] === 0x89 && tag(0).slice(1) === 'PNG') return { w: (be(16) << 16) | be(18), h: (be(20) << 16) | be(22), type: 'image/png' }
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const le = (i: number) => d[i] | (d[i + 1] << 8)
    if (tag(12) === 'VP8X') return { w: 1 + (le(24) | (d[26] << 16)), h: 1 + (le(27) | (d[29] << 16)), type: 'image/webp' }
    if (tag(12) === 'VP8 ') return { w: le(26) & 0x3fff, h: le(28) & 0x3fff, type: 'image/webp' }
    if (tag(12) === 'VP8L') return { w: 1 + (le(21) & 0x3fff), h: 1 + ((d[22] >> 6) | (d[23] << 2) | ((d[24] & 0xf) << 10)), type: 'image/webp' }
    return null
  }
  if (d[0] !== 0xff || d[1] !== 0xd8) return null
  for (let i = 2; i + 9 < d.length;) {
    if (d[i] !== 0xff) return null
    const m = d[i + 1]
    if (m === 0xff) { i++; continue }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: be(i + 7), h: be(i + 5), type: 'image/jpeg' }
    const len = be(i + 2)
    if (len < 2) return null
    i += 2 + len
  }
  return null
}
export const fits = (kind: 'avatar' | 'banner', s: { w: number; h: number }) =>
  kind === 'avatar' ? Math.min(s.w, s.h) >= 60 && s.w / s.h > 0.6 && s.w / s.h < 1.7 : s.w >= 600 && s.w / s.h >= 1.2 && s.w / s.h < 5

/** Removes everything a camera writes beside the picture, location included. Null when it isn't a whole JPEG, PNG or WebP. */
export function bare(d: Uint8Array): { bytes: Uint8Array; type: string } | null {
  const keep: Uint8Array[] = []
  const done = (type: string) => {
    const out = new Uint8Array(keep.reduce((n, p) => n + p.length, 0))
    keep.reduce((at, p) => (out.set(p, at), at + p.length), 0)
    return { bytes: out, type }
  }
  const tag = (i: number) => String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3])
  if (d[0] === 0xff && d[1] === 0xd8) {
    keep.push(d.subarray(0, 2))
    let i = 2
    while (i + 4 <= d.length) {
      if (d[i] !== 0xff) return null
      const m = d[i + 1]
      if (m === 0xff) { i++; continue }
      const len = (d[i + 2] << 8) | d[i + 3]
      if (len < 2 || i + 2 + len > d.length) return null
      if (m === 0xda) { keep.push(d.subarray(i)); return done('image/jpeg') } // picture data, to the end
      const color = m === 0xe2 || m === 0xee || m === 0xe0 // color profile, Adobe transform, JFIF
      if (m < 0xe0 || (m > 0xef && m !== 0xfe) || color) keep.push(d.subarray(i, i + 2 + len))
      i += 2 + len
    }
    return null
  }
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => d[i] === x)) {
    keep.push(d.subarray(0, 8))
    let i = 8
    while (i + 12 <= d.length) {
      const len = ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0
      const name = tag(i + 4)
      if (i + 12 + len > d.length) return null
      if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(name)) keep.push(d.subarray(i, i + 12 + len))
      i += 12 + len
      if (name === 'IEND') return done('image/png')
    }
    return null
  }
  if (d.length > 20 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const head = d.slice(0, 12)
    keep.push(head)
    let i = 12
    while (i + 8 <= d.length) {
      const len = (d[i + 4] | (d[i + 5] << 8) | (d[i + 6] << 16) | (d[i + 7] << 24)) >>> 0
      const end = i + 8 + len + (len % 2)
      if (i + 8 + len > d.length) return null
      const name = tag(i)
      if (name !== 'EXIF' && name !== 'XMP ') {
        const part = d.slice(i, Math.min(end, d.length))
        if (name === 'VP8X') part[8] &= ~0x0c // "has EXIF" and "has XMP"
        keep.push(part)
      }
      i = end
    }
    const out = done('image/webp')
    const n = out.bytes.length - 8
    out.bytes.set([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255], 4)
    return out
  }
  return null
}
