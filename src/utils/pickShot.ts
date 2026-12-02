/**
 * pickShot — one picture from the person's device.
 *   pickShot     a screenshot to be read by the AI. On the web it is cut into
 *                overlapping parts at full size: a whole desktop screenshot gets
 *                shrunk before it is read, and then digits come out wrong. Small
 *                parts are enlarged, and a page dimmed by a popup is brightened.
 *   pickPicture  a profile picture or banner, cropped to its shape.
 */
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const MAX_SIDE = 2600;
const READ_SIDE = 900; // small parts are enlarged to this, so letters are big enough to read

export async function pickShot(): Promise<string[] | null> {
  if (Platform.OS !== 'web') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.8 });
    const a = r.canceled ? null : r.assets[0];
    return a?.base64 ? [`data:${a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${a.base64}`] : null;
  }
  const file = await chooseFile();
  return file ? cut(file) : null;
}

/** `n` overlapping parts of a side: where each starts, and how long it is. */
function parts(size: number, n: number): { at: number[]; len: number } {
  const len = n === 1 ? size : Math.ceil(size * (1 / n + 0.08));
  return { len, at: Array.from({ length: n }, (_, i) => (n === 1 ? 0 : Math.round((i * (size - len)) / (n - 1)))) };
}

async function cut(file: File): Promise<string[]> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const W = Math.round(img.width * k);
  const H = Math.round(img.height * k);
  // A tall screenshot is cut only lengthwise, so a price stays next to its name. A wide one has
  // cards in the middle, so three columns: with two, the middle card was cut in both.
  const tall = H > W;
  const x = parts(W, !tall && W > 900 ? 3 : 1);
  const y = parts(H, tall ? Math.min(5, Math.ceil(H / 900)) : H > 900 ? 2 : 1);
  const light = brighten(img);
  const draw = (sx: number, sy: number, w: number, h: number, z: number) => {
    const el = document.createElement('canvas');
    el.width = Math.round(w * z); el.height = Math.round(h * z);
    const ctx = el.getContext('2d');
    if (!ctx) return [];
    const put = () => ctx.drawImage(img, sx / k, sy / k, w / k, h / k, 0, 0, el.width, el.height);
    put();
    ctx.globalCompositeOperation = 'lighter'; // adding the picture to itself brightens it, in Safari too (it has no canvas filters)
    for (let more = light - 1; more > 0.05; more -= 1) { ctx.globalAlpha = Math.min(1, more); put(); }
    return [el.toDataURL('image/jpeg', 0.84)];
  };
  const near = Math.min(2, Math.max(1, READ_SIDE / Math.min(x.len, y.len)));
  const out = y.at.flatMap((sy) => x.at.flatMap((sx) => draw(sx, sy, x.len, y.len, near)));
  // the whole picture first, so the parts can be put in their place
  if (out.length > 1) out.unshift(...draw(0, 0, W, H, Math.min(1, 1600 / Math.max(W, H))));
  img.close();
  return out;
}

/** An image made outside, for cutting: JPEG, not larger than needed. */
export async function pickSheet(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.85 });
    const a = r.canceled ? null : r.assets[0];
    return a?.base64 ? `data:image/jpeg;base64,${a.base64}` : null;
  }
  const file = await chooseFile();
  if (!file) return null;
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const el = document.createElement('canvas');
  el.width = Math.round(img.width * k); el.height = Math.round(img.height * k);
  const ctx = el.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, el.width, el.height);
  ctx.drawImage(img, 0, 0, el.width, el.height);
  img.close();
  return el.toDataURL('image/jpeg', 0.9);
}

/** How much to brighten so the lightest parts become white. 1 for a normal picture. */
function brighten(img: ImageBitmap): number {
  const el = document.createElement('canvas');
  el.width = 80; el.height = 80;
  const ctx = el.getContext('2d');
  if (!ctx) return 1;
  ctx.drawImage(img, 0, 0, 80, 80);
  const d = ctx.getImageData(0, 0, 80, 80).data;
  const l: number[] = [];
  for (let i = 0; i < d.length; i += 4) l.push(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]);
  const top = l.sort((a, b) => a - b)[Math.floor(l.length * 0.9)];
  return top > 60 && top < 200 ? Math.min(3, 250 / top) : 1; // darker than that is a dark design, not a dimmed page
}

const chooseFile = () => new Promise<File | null>((done) => {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'image/*';
  i.onchange = () => done(i.files?.[0] ?? null);
  i.addEventListener('cancel', () => done(null));
  i.click();
});

const SHAPE = { avatar: [400, 400], banner: [1200, 400] } as const;

export async function pickPicture(kind: keyof typeof SHAPE): Promise<string | null> {
  const [w, h] = SHAPE[kind];
  if (Platform.OS !== 'web') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [w / h, 1], base64: true, quality: 0.5 });
    const a = r.canceled ? null : r.assets[0];
    return a?.base64 ? `data:${a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${a.base64}` : null;
  }
  const file = await chooseFile();
  if (!file) return null;
  const img = await createImageBitmap(file);
  const k = Math.max(w / img.width, h / img.height); // fill the shape, cut what's outside
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  const ctx = el.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // a see-through logo on white, not on black
  ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
  img.close();
  return el.toDataURL('image/jpeg', 0.86);
}
