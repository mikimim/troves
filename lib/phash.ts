import sharp from "sharp";

// dHash: resize image to 9x8 grayscale, compare adjacent pixels row-wise → 64-bit hash.
// Hamming distance of ≤10 between two hashes indicates visually similar images.
export async function dhash(buffer: Buffer): Promise<bigint> {
  const { data } = await sharp(buffer)
    .resize(9, 8, { fit: "fill" })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let hash = 0n;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = data[row * 9 + col];
      const right = data[row * 9 + col + 1];
      hash = (hash << 1n) | (left > right ? 1n : 0n);
    }
  }
  return hash;
}

export function hamming(a: bigint, b: bigint): number {
  let x = a ^ b;
  let count = 0;
  while (x !== 0n) {
    count += Number(x & 1n);
    x >>= 1n;
  }
  return count;
}

const cache = new Map<string, bigint | null>();
const MAX_CACHE = 2000;
const DOWNLOAD_TIMEOUT_MS = 3500;

async function fetchImage(url: string): Promise<Buffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    return Buffer.from(ab);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function hashImages(
  urls: readonly (string | null)[],
): Promise<Map<string, bigint>> {
  const unique = Array.from(new Set(urls.filter((u): u is string => !!u)));
  const toFetch = unique.filter((u) => !cache.has(u));

  await Promise.all(
    toFetch.map(async (url) => {
      const buf = await fetchImage(url);
      if (!buf) {
        cache.set(url, null);
        return;
      }
      try {
        const h = await dhash(buf);
        cache.set(url, h);
      } catch {
        cache.set(url, null);
      }
    }),
  );

  // Trim cache if it grew past the cap.
  if (cache.size > MAX_CACHE) {
    const excess = cache.size - MAX_CACHE;
    const keys = cache.keys();
    for (let i = 0; i < excess; i++) {
      const next = keys.next();
      if (next.done) break;
      cache.delete(next.value);
    }
  }

  const out = new Map<string, bigint>();
  for (const url of unique) {
    const h = cache.get(url);
    if (h != null) out.set(url, h);
  }
  return out;
}
