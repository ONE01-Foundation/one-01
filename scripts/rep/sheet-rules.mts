// Cutting a grid of pictures, on drawn test images. Free: no AI.
// node --experimental-strip-types scripts/rep/sheet-rules.mts
const s = await import(new URL('../../supabase/functions/studio/sheet.ts', import.meta.url).href);
let bad = 0;
const ok = (name: string, v: boolean, more: unknown = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v ? '' : more); };

/** A grid whose inner lines are off by `off` pixels, with a disc in every cell and an optional white line. */
function grid(W: number, cols: number, rows: number, off: number, line = 0) {
  const data = new Uint8Array(W * W * 4), xs = [0, ...Array.from({ length: cols - 1 }, (_, i) => Math.round(((i + 1) * W) / cols) + off), W], ys = [0, ...Array.from({ length: rows - 1 }, (_, i) => Math.round(((i + 1) * W) / rows) - off), W];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const c = xs.findIndex((v, i) => x >= v && x < xs[i + 1]), r = ys.findIndex((v, i) => y >= v && y < ys[i + 1]), i = (y * W + x) * 4;
    const w = xs[c + 1] - xs[c], h = ys[r + 1] - ys[r], d = Math.hypot(x - xs[c] - w / 2, y - ys[r] - h / 2) < Math.min(w, h) * 0.44;
    const on = line && ((c > 0 && x - xs[c] < line) || (r > 0 && y - ys[r] < line));
    const rgb = on ? [255, 255, 255] : d ? [20 + c * 60 + ((x >> 2) % 2) * 30, 20 + r * 60 + ((y >> 2) % 2) * 30, 40] : [236, 224, 206];
    data.set([...rgb, 255], i);
  }
  return { data, width: W, height: W };
}
const clean = (p: any) => { // the frame of a good cut is only the surface
  let n = 0, all = 0;
  for (let i = 0; i < p.width; i++) for (const y of [0, p.height - 1]) { all++; if (p.data[(y * p.width + i) * 4] === 236) n++; }
  for (let i = 0; i < p.height; i++) for (const x of [0, p.width - 1]) { all++; if (p.data[(i * p.width + x) * 4] === 236) n++; }
  return n / all;
};
for (const [W, off, line] of [[1024, 0, 0], [1024, 14, 0], [1536, -24, 0], [1254, 10, 6]]) {
  const g = grid(W, 3, 3, off, line), b = s.boxes(g, 3, 3, false), cells = b.map((x: any) => s.cut(g, x, 640));
  ok(`3x3 ${W}px, lines off by ${off}, separator ${line}: nine whole subjects`, cells.length === 9 && cells.every((c: any) => c.width === c.height && clean(c) > 0.97), cells.map(clean));
}
const two = grid(1024, 2, 2, 8);
ok('2x2', s.boxes(two, 2, 2, false).every((b: any) => clean(s.cut(two, b, 640)) > 0.97));
const strips = s.boxes(grid(1536, 1, 3, 0), 1, 3, true);
ok('banners are three times as wide as high', strips.length === 3 && strips.every((b: any) => Math.abs(b.w / b.h - 3) < 0.02), strips);
const big = s.cut(grid(1536, 2, 2, 0), { x: 10, y: 10, w: 700, h: 700 }, 350);
ok('larger than needed is made smaller, and stays opaque', big.width === 350 && big.height === 350 && big.data[3] === 255);
ok('never enlarged', s.cut(two, { x: 0, y: 0, w: 200, h: 200 }, 640).width === 200);
const p9 = s.sheetPrompt(['a', 'b', 'c', 'd', 'e'], false);
ok('five things are asked for in a 3 by 3 grid, the rest empty', p9.includes('3 by 3') && p9.includes('5. e') && p9.includes('9. only the empty surface'));
ok('a banner sheet asks for strips', s.sheetPrompt(['a', 'b', 'c'], true).includes('3 equal horizontal strips'));
const r = s.readCells({ cells: ['x', 'x', 'zzz', null, 'y', 7] }, ['x', 'y'], 6);
ok('the checker can only name what was asked, once', JSON.stringify(r) === JSON.stringify(['x', null, null, null, 'y', null]), r);
ok('a broken answer keeps nothing', s.readCells('nope', ['x'], 4).every((x: any) => x === null));
console.log(bad ? `\n${bad} failed` : '\nall ok');
process.exit(bad ? 1 : 0);
