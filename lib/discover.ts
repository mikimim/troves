import fs from "node:fs";
import path from "node:path";

export type DiscoverEntry = {
  name: string;
  category: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: string | null;
  image: string | null;
  isbn: string | null;
  slug: string;
  price: string;
  currency: string;
};

const CACHE_PATH = path.join(process.cwd(), "data", "discover-cache.json");

type CacheFile = {
  entries: DiscoverEntry[];
  updatedAt: string | null;
};

function readCacheFile(): CacheFile {
  try {
    if (!fs.existsSync(CACHE_PATH)) return { entries: [], updatedAt: null };
    const raw = fs.readFileSync(CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    // Legacy shape: a bare array
    if (Array.isArray(parsed)) return { entries: parsed, updatedAt: null };
    if (parsed && Array.isArray(parsed.entries)) {
      return {
        entries: parsed.entries,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
      };
    }
    return { entries: [], updatedAt: null };
  } catch {
    return { entries: [], updatedAt: null };
  }
}

export function readDiscoverCache(): DiscoverEntry[] {
  return readCacheFile().entries;
}

export function readDiscoverCacheUpdatedAt(): string | null {
  return readCacheFile().updatedAt;
}

export function readCachedNames(): Set<string> {
  return new Set(readDiscoverCache().map((e) => e.name.toLowerCase()));
}

export function updateCacheEntry(
  name: string,
  patch: Partial<Omit<DiscoverEntry, "name">>,
): DiscoverEntry | null {
  const entries = readDiscoverCache();
  const idx = entries.findIndex(
    (e) => e.name.toLowerCase() === name.toLowerCase(),
  );
  if (idx < 0) return null;
  const updated = { ...entries[idx], ...patch, name: entries[idx].name };
  entries[idx] = updated;
  writeDiscoverCache(entries);
  return updated;
}

export function deleteCacheEntry(name: string): boolean {
  const entries = readDiscoverCache();
  const next = entries.filter(
    (e) => e.name.toLowerCase() !== name.toLowerCase(),
  );
  if (next.length === entries.length) return false;
  writeDiscoverCache(next);
  return true;
}

export function writeDiscoverCache(entries: DiscoverEntry[]): void {
  const dir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const payload: CacheFile = {
    updatedAt: new Date().toISOString(),
    entries,
  };
  fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2));
}

// Deterministic-ish shuffle using a seeded fraction. If no seed, uses Math.random.
export function shuffle<T>(arr: T[], seed?: number): T[] {
  const out = [...arr];
  let s = seed ?? Math.floor(Math.random() * 1e9);
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
