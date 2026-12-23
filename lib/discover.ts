import fs from "node:fs";
import path from "node:path";
import { normalizeTitle } from "./normalize";
export type {
  BlockedListing,
  DiscoverEntry,
  NoResultMarker,
  Publication,
} from "./discover-types";
import type {
  BlockedListing,
  DiscoverEntry,
  NoResultMarker,
  Publication,
} from "./discover-types";
import { filterPublicDiscoverEntries } from "./public-visibility";

export function titleKeyFor(title: string): string {
  return normalizeTitle(title);
}

// NoResultMarker is written when a name is searched but nothing matches
// (e.g. publisher filter rejects everything). Prevents the warmup from
// retrying hopeless names on every run and burning daily eBay quota. After
// NO_RESULT_TTL_MS, the marker is treated as stale and the name becomes
// eligible for a fresh search.
export const NO_RESULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const CACHE_PATH = path.join(process.cwd(), "data", "discover-cache.json");

type CacheFile = {
  entries: DiscoverEntry[];
  noResults: NoResultMarker[];
  blocklist: BlockedListing[];
  updatedAt: string | null;
  // "Publication" metadata — only the weekly warmup bumps these.
  volume: number;
  publishedAt: string | null;
};

function emptyCache(): CacheFile {
  return {
    entries: [],
    noResults: [],
    blocklist: [],
    updatedAt: null,
    volume: 1,
    publishedAt: null,
  };
}

function readCacheFile(): CacheFile {
  try {
    if (!fs.existsSync(CACHE_PATH)) return emptyCache();
    const raw = fs.readFileSync(CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    // Legacy shape: a bare array
    if (Array.isArray(parsed))
      return { ...emptyCache(), entries: parsed };
    if (parsed && Array.isArray(parsed.entries)) {
      return {
        entries: parsed.entries,
        noResults: Array.isArray(parsed.noResults) ? parsed.noResults : [],
        blocklist: Array.isArray(parsed.blocklist) ? parsed.blocklist : [],
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
        // Backfill: pre-publication caches default to Vol. 1 and inherit
        // the previous updatedAt as their publication date so the site has
        // something meaningful to show until the next weekly warmup.
        volume:
          typeof parsed.volume === "number" && parsed.volume >= 1
            ? parsed.volume
            : 1,
        publishedAt:
          typeof parsed.publishedAt === "string"
            ? parsed.publishedAt
            : typeof parsed.updatedAt === "string"
              ? parsed.updatedAt
              : null,
      };
    }
    return emptyCache();
  } catch {
    return emptyCache();
  }
}

export function readDiscoverCacheUnfiltered(): DiscoverEntry[] {
  return readCacheFile().entries;
}

export function readDiscoverCache(): DiscoverEntry[] {
  return filterPublicDiscoverEntries(readDiscoverCacheUnfiltered());
}

export function readDiscoverCacheUpdatedAt(): string | null {
  return readCacheFile().updatedAt;
}

export function readPublication(): Publication {
  const file = readCacheFile();
  return { volume: file.volume, publishedAt: file.publishedAt };
}

export function readNoResults(): NoResultMarker[] {
  return readCacheFile().noResults;
}

export function readBlocklist(): BlockedListing[] {
  return readCacheFile().blocklist;
}

export function addToBlocklist(block: BlockedListing): void {
  const file = readCacheFile();
  // Dedup if any strong identifier already appears on another block entry.
  const exists = file.blocklist.some(
    (b) =>
      (block.itemId && b.itemId === block.itemId) ||
      (block.isbn && b.isbn === block.isbn) ||
      (!block.itemId &&
        !block.isbn &&
        b.titleKey === block.titleKey &&
        b.name === block.name),
  );
  if (exists) return;
  const payload: CacheFile = {
    ...file,
    updatedAt: new Date().toISOString(),
    blocklist: [...file.blocklist, block],
  };
  fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2));
}

export function removeFromBlocklist(signature: {
  itemId: string | null;
  isbn: string | null;
  titleKey: string;
  name: string;
}): boolean {
  const file = readCacheFile();
  const next = file.blocklist.filter((b) => {
    if (signature.itemId && b.itemId === signature.itemId) return false;
    if (signature.isbn && b.isbn === signature.isbn) return false;
    if (
      !signature.itemId &&
      !signature.isbn &&
      b.titleKey === signature.titleKey &&
      b.name === signature.name
    )
      return false;
    return true;
  });
  if (next.length === file.blocklist.length) return false;
  const payload: CacheFile = {
    ...file,
    updatedAt: new Date().toISOString(),
    blocklist: next,
  };
  fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2));
  return true;
}

export function readCachedNames(): Set<string> {
  return new Set(readDiscoverCache().map((e) => e.name.toLowerCase()));
}

export function updateCacheEntry(
  name: string,
  patch: Partial<Omit<DiscoverEntry, "name">>,
): DiscoverEntry | null {
  const entries = readDiscoverCacheUnfiltered();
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
  const entries = readDiscoverCacheUnfiltered();
  const next = entries.filter(
    (e) => e.name.toLowerCase() !== name.toLowerCase(),
  );
  if (next.length === entries.length) return false;
  writeDiscoverCache(next);
  return true;
}

export function writeDiscoverCache(
  entries: DiscoverEntry[],
  noResults?: NoResultMarker[],
  publication?: Publication,
): void {
  const dir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  // Preserve whatever isn't passed. Admin edits touch only entries; the
  // weekly warmup touches entries + noResults + publication. Blocklist is
  // managed independently via add/removeFromBlocklist.
  const current = readCacheFile();
  const payload: CacheFile = {
    updatedAt: new Date().toISOString(),
    entries,
    noResults: noResults ?? current.noResults,
    blocklist: current.blocklist,
    volume: publication?.volume ?? current.volume,
    publishedAt: publication?.publishedAt ?? current.publishedAt,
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
