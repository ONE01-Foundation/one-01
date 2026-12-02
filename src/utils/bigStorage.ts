/**
 * bigStorage — a StateStorage for values of any size.
 *
 * `storage` (utils/session) is SecureStore on native, which is meant for small
 * secrets and may reject values over ~2KB. A store that keeps a person's own
 * words has to survive being long, so native values are split into chunks.
 *
 * Writes are crash-safe: the new generation's chunks land first, and only then
 * does the head key switch to them. A write that dies half-way leaves the
 * previous value readable. Writes are queued so two quick updates can't mix.
 * Web (localStorage) has no such limit and passes straight through.
 */
import { Platform } from 'react-native';
import type { StateStorage } from 'zustand/middleware';
import { storage } from './session';

/** Hebrew is 2 bytes per char in UTF-8 (emoji 4), so this stays under 2048. */
const CHUNK = 500;

interface Head { g: number; n: number }

let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

async function readHead(key: string): Promise<Head | null> {
  const raw = await storage.getItem(`${key}.head`);
  if (!raw) return null;
  try {
    const h = JSON.parse(raw) as Head;
    return typeof h.g === 'number' && typeof h.n === 'number' ? h : null;
  } catch {
    return null;
  }
}

async function dropChunks(key: string, h: Head) {
  for (let i = 0; i < h.n; i++) await storage.removeItem(`${key}.${h.g}.${i}`);
}

const chunked: StateStorage = {
  getItem: (key) =>
    enqueue(async () => {
      const h = await readHead(key);
      if (!h) return null;
      const parts = await Promise.all(
        Array.from({ length: h.n }, (_, i) => storage.getItem(`${key}.${h.g}.${i}`)),
      );
      return parts.some((p) => p === null) ? null : parts.join('');
    }),
  setItem: (key, value) =>
    enqueue(async () => {
      const prev = await readHead(key);
      const g = (prev?.g ?? 0) + 1;
      const n = Math.max(1, Math.ceil(value.length / CHUNK));
      for (let i = 0; i < n; i++) {
        await storage.setItem(`${key}.${g}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
      }
      await storage.setItem(`${key}.head`, JSON.stringify({ g, n }));
      if (prev) await dropChunks(key, prev);
    }),
  removeItem: (key) =>
    enqueue(async () => {
      const prev = await readHead(key);
      await storage.removeItem(`${key}.head`);
      if (prev) await dropChunks(key, prev);
    }),
};

export const bigStorage: StateStorage = Platform.OS === 'web' ? storage : chunked;
