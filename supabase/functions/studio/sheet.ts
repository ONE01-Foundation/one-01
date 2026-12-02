// sheet — many pictures in one image: the prompt for a grid, and where to cut it.
// Pure, so it can be tested without paying for a picture (scripts/rep/sheet-rules.mts).

export interface Pic { data: Uint8Array | Uint8ClampedArray; width: number; height: number }
export interface Box { x: number; y: number; w: number; h: number }

/** Columns and rows. Items are square, banners are strips three times as wide as they are high. */
export const layout = (n: number, wide: boolean): [number, number] => (wide ? [1, Math.max(1, Math.min(3, n))] : n <= 4 ? [2, 2] : [3, 3])
export const SHEET = 9
export const BANNERS = 3
export const isBanner = (concept: string) => concept.startsWith('banner-')

const LOOK = 'soft daylight from the upper left, gentle shadows, true colors, realistic photo, calm and appetizing'
const NEVER = 'No text, no letters, no numbers, no logos, no brand names, no labels, no people, no hands, no faces.'

/** The same words work in the API and pasted into ChatGPT. */
export function sheetPrompt(whats: string[], wide: boolean): string {
  const [cols, rows] = layout(whats.length, wide)
  const cells = Array.from({ length: cols * rows }, (_, i) => `${i + 1}. ${whats[i] ?? 'only the empty surface'}`)
  return wide
    ? `Create one ${rows === 3 ? 'square image' : 'image'} made of ${rows} equal horizontal strip${rows > 1 ? 's' : ''}, stacked one above the other, each the full width. No lines and no gaps between strips. Each strip is its own wide scene, with the interest spread across it and nothing important near its top or bottom edge. Style: ${LOOK}. ${NEVER}\n\nStrips, from top to bottom:\n${cells.join('\n')}`
    : `Create one square image made of a ${cols} by ${rows} grid of ${cols * rows} separate product photos. All cells are exactly the same size. No lines, no borders and no gaps between cells. Each subject is alone in the middle of its own cell, fills about two thirds of it, and never touches or crosses the edge of the cell. All cells share the same seamless warm light surface, seen slightly from above. Style: ${LOOK}. ${NEVER}\n\nCells, left to right, top to bottom:\n${cells.join('\n')}`
}

/** A grid is never drawn exactly in thirds: around the expected line, find the calm gap between subjects and cut in its middle. */
function seam(p: Pic, at: number, span: number, upright: boolean): number {
  const len = upright ? p.height : p.width
  const noise: number[] = []
  for (let d = -span; d <= span; d++) {
    const c = Math.round(at) + d
    let sum = 0
    for (let i = 6; i < len; i += 6) {
      const a = (upright ? i * p.width + c : c * p.width + i) * 4
      const b = (upright ? (i - 6) * p.width + c : c * p.width + i - 6) * 4
      sum += Math.abs(p.data[a] - p.data[b]) + Math.abs(p.data[a + 1] - p.data[b + 1]) + Math.abs(p.data[a + 2] - p.data[b + 2])
    }
    noise.push(sum / (len / 6))
  }
  const low = Math.min(...noise)
  const calm = (i: number) => i >= 0 && i < noise.length && noise[i] <= low * 1.2 + 1.5
  let from = span // the calm place nearest to the expected line
  for (let d = 0; d <= span; d++) {
    if (calm(span - d)) { from = span - d; break }
    if (calm(span + d)) { from = span + d; break }
  }
  let to = from
  while (calm(from - 1)) from--
  while (calm(to + 1)) to++
  return Math.round(at) - span + Math.round((from + to) / 2)
}

export function boxes(p: Pic, cols: number, rows: number, wide: boolean): Box[] {
  const lines = (n: number, size: number, upright: boolean) =>
    [0, ...Array.from({ length: n - 1 }, (_, i) => seam(p, ((i + 1) * size) / n, Math.round((size / n) * 0.12), upright)), size]
  const xs = lines(cols, p.width, true)
  const ys = lines(rows, p.height, false)
  const out: Box[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const w0 = xs[c + 1] - xs[c]
    const h0 = ys[r + 1] - ys[r]
    const edge = Math.ceil(Math.min(w0, h0) * 0.02) // a thin line between cells goes out with it
    let w = w0 - edge * 2
    let h = h0 - edge * 2
    if (wide) { if (w > h * 3) w = Math.floor(h * 3); else h = Math.floor(w / 3) } else w = h = Math.min(w, h)
    out.push({ x: xs[c] + Math.floor((w0 - w) / 2), y: ys[r] + Math.floor((h0 - h) / 2), w, h })
  }
  return out
}

/** Cut one box out, made smaller when it is larger than needed (never enlarged). */
export function cut(p: Pic, b: Box, max: number): Pic {
  const k = Math.max(1, b.w / max)
  const width = Math.round(b.w / k)
  const height = Math.round(b.h / k)
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const y0 = b.y + Math.floor(y * k)
    const y1 = Math.max(y0 + 1, Math.min(b.y + b.h, b.y + Math.floor((y + 1) * k)))
    for (let x = 0; x < width; x++) {
      const x0 = b.x + Math.floor(x * k)
      const x1 = Math.max(x0 + 1, Math.min(b.x + b.w, b.x + Math.floor((x + 1) * k)))
      let r = 0, g = 0, bl = 0, n = 0
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * p.width + xx) * 4
        r += p.data[i]; g += p.data[i + 1]; bl += p.data[i + 2]; n++
      }
      const o = (y * width + x) * 4
      data[o] = r / n; data[o + 1] = g / n; data[o + 2] = bl / n; data[o + 3] = 255
    }
  }
  return { data, width, height }
}

/** What the checker said is in each cell: only known names, each one once. */
export function readCells(raw: unknown, concepts: string[], cells: number): (string | null)[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { cells?: unknown }).cells) ? (raw as { cells: unknown[] }).cells : []
  const used = new Set<string>()
  return Array.from({ length: cells }, (_, i) => {
    const x = list[i]
    if (typeof x !== 'string' || !concepts.includes(x) || used.has(x)) return null
    used.add(x)
    return x
  })
}
