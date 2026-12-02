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
const OVERLAP = 0.53;
const READ_SIDE = 768; // the short side the AI reads at

export async function pickShot(): Promise<string[] | null> {
  if (Platform.OS !== 'web') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.8 });
    const a = r.canceled ? null : r.assets[0];
    return a?.base64 ? [`data:${a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${a.base64}`] : null;
  }
  const file = await chooseFile();
  return file ? cut(file) : null;
}

async function cut(file: File): Promise<string[]> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const W = Math.round(img.width * k);
  const H = Math.round(img.height * k);
  // a phone screenshot is cut only lengthwise, a desktop one both ways
  const cols = W > 900 ? 2 : 1;
  const rows = H > 900 || (cols === 2 && H > 500) ? 2 : 1;
  const w = cols === 2 ? Math.ceil(W * OVERLAP) : W;
  const h = rows === 2 ? Math.ceil(H * OVERLAP) : H;
  const z = Math.min(2, Math.max(1, READ_SIDE / Math.min(w, h)));
  const light = brighten(img);
  const out: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const el = document.createElement('canvas');
    el.width = Math.round(w * z); el.height = Math.round(h * z);
    const x = c === 1 ? W - w : 0;
    const y = r === 1 ? H - h : 0;
    const ctx = el.getContext('2d');
    if (!ctx) return [];
    const put = () => ctx.drawImage(img, x / k, y / k, w / k, h / k, 0, 0, el.width, el.height);
    put();
    ctx.globalCompositeOperation = 'lighter'; // adding the picture to itself brightens it, in Safari too (it has no canvas filters)
    for (let more = light - 1; more > 0.05; more -= 1) { ctx.globalAlpha = Math.min(1, more); put(); }
    out.push(el.toDataURL('image/jpeg', 0.88));
  }
  img.close();
  return out;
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
