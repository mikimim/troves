import fs from "node:fs";
import path from "node:path";
import {
  blockedListingFromBook,
  blockedRecordsMatch,
  blockedTitleKey,
  enrichBlockedListing,
  filterBlockedBooks,
  mergeBlockedListings,
} from "./blocked";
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
import { writeJsonAtomic } from "./atomic-json";

export function titleKeyFor(title: string): string {
  return blockedTitleKey(title);
}

// NoResultMarker is written when a name is searched but nothing matches
// (e.g. publisher filter rejects everything). Prevents the warmup from
// retrying hopeless names on every run and burning daily eBay quota. After
// NO_RESULT_TTL_MS, the marker is treated as stale and the name becomes
// eligible for a fresh search.
export const NO_RESULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const CACHE_PATH = path.join(process.cwd(), "data", "discover-cache.json");

let cachedFile: { mtimeMs: number; file: CacheFile } | null = null;
let cachedVisible: {
  mtimeMs: number;
  summariesMtimeMs: number;
  entries: DiscoverEntry[];
} | null = null;

function cacheMtimeMs(): number {
  try {
    return fs.statSync(CACHE_PATH).mtimeMs;
  } catch {
    return -1;
  }
}

function rememberCache(file: CacheFile): CacheFile {
  cachedFile = { mtimeMs: cacheMtimeMs(), file };
  cachedVisible = null;
  return file;
}

function writeCacheFile(file: CacheFile): void {
  const dir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  writeJsonAtomic(CACHE_PATH, file);
  cachedFile = null;
  cachedVisible = null;
}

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
    const mtimeMs = cacheMtimeMs();
    if (cachedFile && cachedFile.mtimeMs === mtimeMs) return cachedFile.file;
    const raw = fs.readFileSync(CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    // Legacy shape: a bare array
    if (Array.isArray(parsed))
      return rememberCache({ ...emptyCache(), entries: parsed });
    if (parsed && Array.isArray(parsed.entries)) {
      return rememberCache({
        entries: parsed.entries,
        noResults: Array.isArray(parsed.noResults) ? parsed.noResults : [],
        blocklist: Array.isArray(parsed.blocklist)
          ? parsed.blocklist.map((entry: BlockedListing) =>
              enrichBlockedListing(entry),
            )
          : [],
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
      });
    }
    return rememberCache(emptyCache());
  } catch {
    return emptyCache();
  }
}

export function readDiscoverCacheUnfiltered(): DiscoverEntry[] {
  return readCacheFile().entries;
}

const SUMMARIES_PATH = path.join(process.cwd(), "data", "book-summaries.json");

function summariesMtimeMs(): number {
  try {
    return fs.statSync(SUMMARIES_PATH).mtimeMs;
  } catch {
    return -1;
  }
}

export function readDiscoverCache(): DiscoverEntry[] {
  const file = readCacheFile();
  const mtimeMs = cacheMtimeMs();
  const summariesMtime = summariesMtimeMs();
  if (
    cachedVisible &&
    cachedVisible.mtimeMs === mtimeMs &&
    cachedVisible.summariesMtimeMs === summariesMtime
  ) {
    return cachedVisible.entries;
  }
  const entries = filterPublicDiscoverEntries(
    filterBlockedBooks(file.entries, file.blocklist),
  );
  cachedVisible = { mtimeMs, summariesMtimeMs: summariesMtime, entries };
  return entries;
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

function mergeBlockIntoList(
  blocklist: BlockedListing[],
  block: BlockedListing,
): BlockedListing[] {
  const incoming = enrichBlockedListing(block);
  const idx = blocklist.findIndex((existing) =>
    blockedRecordsMatch(incoming, existing),
  );
  if (idx < 0) return [...blocklist, incoming];
  return blocklist.map((existing, i) =>
    i === idx ? mergeBlockedListings(existing, incoming) : existing,
  );
}

export function addToBlocklist(block: BlockedListing): void {
  addManyToBlocklist([block]);
}

// One read-modify-write for the whole batch so concurrent or bulk blocks
// cannot drop an earlier blocklist entry.
export function addManyToBlocklist(blocks: BlockedListing[]): void {
  if (blocks.length === 0) return;
  const file = readCacheFile();
  let blocklist = file.blocklist;
  for (const block of blocks) {
    blocklist = mergeBlockIntoList(blocklist, block);
  }
  const payload: CacheFile = {
    ...file,
    updatedAt: new Date().toISOString(),
    entries: filterBlockedBooks(file.entries, blocklist),
    blocklist,
  };
  writeCacheFile(payload);
}

export function removeFromBlocklist(signature: {
  itemId: string | null;
  isbn: string | null;
  titleKey: string;
  name: string;
}): boolean {
  const file = readCacheFile();
  const needle = enrichBlockedListing({
    itemId: signature.itemId,
    isbn: signature.isbn,
    titleKey: signature.titleKey,
    name: signature.name,
    title: signature.titleKey,
    url: null,
    blockedAt: "",
  });
  const next = file.blocklist.filter(
    (blocked) => !blockedRecordsMatch(needle, blocked),
  );
  if (next.length === file.blocklist.length) return false;
  const payload: CacheFile = {
    ...file,
    updatedAt: new Date().toISOString(),
    blocklist: next,
  };
  writeCacheFile(payload);
  return true;
}

export function pruneBlockedFromDiscoverCache(): {
  removed: DiscoverEntry[];
  remaining: number;
} {
  const file = readCacheFile();
  const remaining = filterBlockedBooks(file.entries, file.blocklist);
  const remainingKeys = new Set(
    remaining.map((entry) => `${entry.name}::${entry.slug}`),
  );
  const removed = file.entries.filter(
    (entry) => !remainingKeys.has(`${entry.name}::${entry.slug}`),
  );
  const payload: CacheFile = {
    ...file,
    updatedAt: new Date().toISOString(),
    entries: remaining,
    blocklist: file.blocklist.map((entry) => enrichBlockedListing(entry)),
  };
  writeCacheFile(payload);
  return { removed, remaining: remaining.length };
}

export { blockedListingFromBook };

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
    entries: filterBlockedBooks(entries, current.blocklist),
    noResults: noResults ?? current.noResults,
    blocklist: current.blocklist.map((entry) => enrichBlockedListing(entry)),
    volume: publication?.volume ?? current.volume,
    publishedAt: publication?.publishedAt ?? current.publishedAt,
  };
  writeCacheFile(payload);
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
