// Shared blocked-book matching. Kept free of node:fs so warm scripts,
// cache loaders, and API/read paths can all use the same rules.

import type { BlockedListing } from "./discover-types";
import { normalizeTitle, slugify } from "./normalize";

export type BlockCandidate = {
  itemId?: string | null;
  isbn?: string | null;
  isbns?: Array<string | null | undefined>;
  title?: string | null;
  titles?: Array<string | null | undefined>;
  titleKey?: string | null;
  slug?: string | null;
  name?: string | null;
};

const GENERIC_TITLE_KEYS = new Set([
  "lot",
  "lots",
  "various",
  "guide",
  "assorted",
  "book",
  "books",
  "untitled",
  "misc",
  "miscellaneous",
  "collection",
  "set",
  "bundle",
]);

export function foldDiacritics(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

// ISBN-10 and ISBN-13 for the same book share a 9-digit core.
// Troves already stores that core in cache/blocklist records.
export function normalizeIsbn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\dXx]/g, "").toUpperCase();
  if (!digits || digits === "NA") return null;
  if (/^\d{9}$/.test(digits)) return digits;
  if (/^\d{9}[\dX]$/.test(digits)) return digits.slice(0, 9);
  if (
    digits.length === 13 &&
    (digits.startsWith("978") || digits.startsWith("979"))
  ) {
    return digits.slice(3, 12);
  }
  return null;
}

export function extractIsbnsFromText(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const patterns = [
    /\bISBN(?:-1[03])?[:\s-]*((?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx])\b/gi,
    /\b(97[89](?:[-\s]?\d){10})\b/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const normalized = normalizeIsbn(match[1] ?? match[0]);
      if (normalized) found.add(normalized);
    }
  }
  return [...found];
}

export function blockedTitleKey(title: string): string {
  return normalizeTitle(foldDiacritics(title));
}

export function blockedTitleKeys(
  title?: string | null,
  storedKey?: string | null,
): string[] {
  const keys = new Set<string>();
  const add = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed) return;
    keys.add(trimmed);
    const legacy = normalizeTitle(trimmed);
    if (legacy) keys.add(legacy);
    const folded = blockedTitleKey(trimmed);
    if (folded) keys.add(folded);
  };
  add(storedKey);
  add(title);
  if (storedKey) add(storedKey.replace(/-/g, " "));
  return [...keys];
}

function compactKey(key: string): string {
  return key.replace(/\s+/g, "");
}

export function titleKeyIsDistinctive(key: string): boolean {
  const tokens = key.split(" ").filter(Boolean);
  if (tokens.length === 0) return false;
  if (tokens.length === 1 && GENERIC_TITLE_KEYS.has(tokens[0])) return false;
  if (tokens.length >= 2) return true;
  return compactKey(key).length >= 12;
}

function sameName(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function keysMatchExactly(a: string, b: string): boolean {
  return a === b;
}

function keysMatchSubtitle(a: string, b: string): boolean {
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (!titleKeyIsDistinctive(shorter)) return false;
  const tokens = shorter.split(" ").filter(Boolean);
  if (tokens.length < 3 && compactKey(shorter).length < 16) return false;
  return longer.startsWith(`${shorter} `);
}

function titlesMatch(
  candidateKeys: string[],
  blockKeys: string[],
  candidateName: string | null | undefined,
  blockName: string | null | undefined,
): boolean {
  for (const candidateKey of candidateKeys) {
    if (!candidateKey) continue;
    for (const blockKey of blockKeys) {
      if (!blockKey) continue;
      const exact = keysMatchExactly(candidateKey, blockKey);
      const subtitle = !exact && keysMatchSubtitle(candidateKey, blockKey);
      if (!exact && !subtitle) continue;
      if (titleKeyIsDistinctive(blockKey) || titleKeyIsDistinctive(candidateKey)) {
        return true;
      }
      if (sameName(candidateName, blockName)) return true;
    }
  }
  return false;
}

function candidateIsbns(candidate: BlockCandidate): Set<string> {
  const out = new Set<string>();
  const add = (raw: string | null | undefined) => {
    const normalized = normalizeIsbn(raw);
    if (normalized) out.add(normalized);
  };
  add(candidate.isbn);
  for (const isbn of candidate.isbns ?? []) add(isbn);
  for (const isbn of extractIsbnsFromText(candidate.title)) out.add(isbn);
  for (const title of candidate.titles ?? []) {
    for (const isbn of extractIsbnsFromText(title)) out.add(isbn);
  }
  return out;
}

function blockIsbns(block: BlockedListing): Set<string> {
  const out = new Set<string>();
  const add = (raw: string | null | undefined) => {
    const normalized = normalizeIsbn(raw);
    if (normalized) out.add(normalized);
  };
  add(block.isbn);
  for (const isbn of block.isbns ?? []) add(isbn);
  for (const isbn of extractIsbnsFromText(block.title)) out.add(isbn);
  return out;
}

function candidateTitleKeys(candidate: BlockCandidate): string[] {
  const keys = new Set<string>();
  for (const key of blockedTitleKeys(candidate.title, candidate.titleKey)) {
    keys.add(key);
  }
  for (const title of candidate.titles ?? []) {
    for (const key of blockedTitleKeys(title)) keys.add(key);
  }
  if (candidate.slug) {
    for (const key of blockedTitleKeys(candidate.slug.replace(/-/g, " "))) {
      keys.add(key);
    }
  }
  return [...keys];
}

function blockTitleKeys(block: BlockedListing): string[] {
  const keys = new Set(blockedTitleKeys(block.title, block.titleKey));
  if (block.slug) {
    for (const key of blockedTitleKeys(block.slug.replace(/-/g, " "))) {
      keys.add(key);
    }
  }
  return [...keys];
}

function itemIdsMatch(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const numeric = (id: string) => {
    const parts = id.split("|");
    return parts.length >= 2 ? parts[1] : id;
  };
  const left = numeric(a);
  const right = numeric(b);
  return Boolean(left && right && left === right);
}

function slugsMatch(
  candidate: BlockCandidate,
  block: BlockedListing,
): boolean {
  const candidateSlug = candidate.slug?.trim();
  if (!candidateSlug) return false;
  const blockSlug =
    block.slug?.trim() ||
    slugify(blockedTitleKey(block.title || block.titleKey));
  if (!blockSlug || candidateSlug !== blockSlug) return false;
  return (
    titleKeyIsDistinctive(blockedTitleKey(block.title || block.titleKey)) ||
    sameName(candidate.name, block.name)
  );
}

type IndexedBlock = {
  block: BlockedListing;
  itemIds: string[];
  isbns: string[];
  titleKeys: string[];
  slug: string | null;
};

type BlockIndex = {
  blocks: IndexedBlock[];
  byItemId: Map<string, BlockedListing>;
  byIsbn: Map<string, BlockedListing>;
  byDistinctiveTitle: Map<string, BlockedListing>;
  byNameTitle: Map<string, BlockedListing>;
  byDistinctiveSlug: Map<string, BlockedListing>;
  byNameSlug: Map<string, BlockedListing>;
};

const indexCache = new WeakMap<readonly BlockedListing[], BlockIndex>();

function numericItemId(id: string): string {
  const parts = id.split("|");
  return parts.length >= 2 ? parts[1] : id;
}

function nameTitleKey(name: string, titleKey: string): string {
  return `${name.trim().toLowerCase()}::${titleKey}`;
}

function indexBlocklist(blocklist: readonly BlockedListing[]): BlockIndex {
  const cached = indexCache.get(blocklist);
  if (cached) return cached;

  const index: BlockIndex = {
    blocks: [],
    byItemId: new Map(),
    byIsbn: new Map(),
    byDistinctiveTitle: new Map(),
    byNameTitle: new Map(),
    byDistinctiveSlug: new Map(),
    byNameSlug: new Map(),
  };

  for (const block of blocklist) {
    const itemIds = block.itemId
      ? [block.itemId, numericItemId(block.itemId)]
      : [];
    const isbns = [...blockIsbns(block)];
    const titleKeys = blockTitleKeys(block);
    const slug =
      block.slug?.trim() ||
      slugify(blockedTitleKey(block.title || block.titleKey)) ||
      null;
    index.blocks.push({ block, itemIds, isbns, titleKeys, slug });

    for (const itemId of itemIds) {
      if (itemId && !index.byItemId.has(itemId)) index.byItemId.set(itemId, block);
    }
    for (const isbn of isbns) {
      if (!index.byIsbn.has(isbn)) index.byIsbn.set(isbn, block);
    }
    for (const titleKey of titleKeys) {
      if (!titleKey) continue;
      if (titleKeyIsDistinctive(titleKey)) {
        if (!index.byDistinctiveTitle.has(titleKey)) {
          index.byDistinctiveTitle.set(titleKey, block);
        }
      } else if (block.name) {
        const key = nameTitleKey(block.name, titleKey);
        if (!index.byNameTitle.has(key)) index.byNameTitle.set(key, block);
      }
    }
    if (slug) {
      const slugKey = blockedTitleKey(slug.replace(/-/g, " "));
      if (titleKeyIsDistinctive(slugKey) || titleKeyIsDistinctive(block.titleKey)) {
        if (!index.byDistinctiveSlug.has(slug)) {
          index.byDistinctiveSlug.set(slug, block);
        }
      } else if (block.name) {
        const key = nameTitleKey(block.name, slug);
        if (!index.byNameSlug.has(key)) index.byNameSlug.set(key, block);
      }
    }
  }

  indexCache.set(blocklist, index);
  return index;
}

export function isBlockedBook(
  candidate: BlockCandidate,
  blocklist: readonly BlockedListing[],
): boolean {
  return findBlockedMatch(candidate, blocklist) != null;
}

export function findBlockedMatch(
  candidate: BlockCandidate,
  blocklist: readonly BlockedListing[],
): BlockedListing | undefined {
  if (blocklist.length === 0) return undefined;
  const index = indexBlocklist(blocklist);

  if (candidate.itemId) {
    const byId =
      index.byItemId.get(candidate.itemId) ??
      index.byItemId.get(numericItemId(candidate.itemId));
    if (byId) return byId;
  }

  for (const isbn of candidateIsbns(candidate)) {
    const byIsbn = index.byIsbn.get(isbn);
    if (byIsbn) return byIsbn;
  }

  const candidateSlug = candidate.slug?.trim();
  if (candidateSlug) {
    const distinctiveSlug = index.byDistinctiveSlug.get(candidateSlug);
    if (distinctiveSlug) return distinctiveSlug;
    if (candidate.name) {
      const namedSlug = index.byNameSlug.get(
        nameTitleKey(candidate.name, candidateSlug),
      );
      if (namedSlug) return namedSlug;
    }
  }

  const titleKeys = candidateTitleKeys(candidate);
  for (const titleKey of titleKeys) {
    const distinctive = index.byDistinctiveTitle.get(titleKey);
    if (distinctive) return distinctive;
    if (candidate.name) {
      const named = index.byNameTitle.get(nameTitleKey(candidate.name, titleKey));
      if (named) return named;
    }
  }

  // Subtitle / prefix matches are rarer, so scan only after exact keys miss.
  for (const indexed of index.blocks) {
    if (slugsMatch(candidate, indexed.block)) return indexed.block;
    if (
      titlesMatch(
        titleKeys,
        indexed.titleKeys,
        candidate.name,
        indexed.block.name,
      )
    ) {
      return indexed.block;
    }
  }
  return undefined;
}

export function filterBlockedBooks<T extends BlockCandidate>(
  items: readonly T[],
  blocklist: readonly BlockedListing[],
): T[] {
  if (blocklist.length === 0) return [...items];
  return items.filter((item) => !isBlockedBook(item, blocklist));
}

export function blockedRecordsMatch(
  a: BlockCandidate,
  b: BlockedListing,
): boolean {
  return isBlockedBook(a, [b]);
}

export function enrichBlockedListing(
  block: BlockedListing,
): BlockedListing {
  const isbn = normalizeIsbn(block.isbn) ?? block.isbn ?? null;
  const extra = new Set<string>();
  if (isbn) extra.add(isbn);
  for (const value of block.isbns ?? []) {
    const normalized = normalizeIsbn(value);
    if (normalized) extra.add(normalized);
  }
  for (const value of extractIsbnsFromText(block.title)) extra.add(value);
  const titleKey = blockedTitleKey(block.title || block.titleKey) || block.titleKey;
  return {
    ...block,
    isbn,
    isbns: extra.size > 0 ? [...extra] : undefined,
    titleKey,
    slug: block.slug ?? (titleKey ? slugify(titleKey) : undefined),
    url: block.url ?? null,
  };
}

export function mergeBlockedListings(
  existing: BlockedListing,
  incoming: BlockedListing,
): BlockedListing {
  const left = enrichBlockedListing(existing);
  const right = enrichBlockedListing(incoming);
  const isbns = new Set<string>([
    ...(left.isbns ?? []),
    ...(right.isbns ?? []),
  ]);
  return {
    itemId: left.itemId ?? right.itemId,
    isbn: left.isbn ?? right.isbn,
    isbns: isbns.size > 0 ? [...isbns] : undefined,
    titleKey: left.titleKey || right.titleKey,
    slug: left.slug ?? right.slug,
    name: left.name || right.name,
    title: left.title || right.title,
    url: left.url ?? right.url,
    blockedAt: left.blockedAt || right.blockedAt,
  };
}

export function blockedListingFromBook(book: {
  itemId?: string | null;
  isbn?: string | null;
  title: string;
  slug?: string | null;
  name: string;
  url?: string | null;
  blockedAt?: string;
}): BlockedListing {
  return enrichBlockedListing({
    itemId: book.itemId ?? null,
    isbn: book.isbn ?? null,
    titleKey: blockedTitleKey(book.title),
    slug: book.slug ?? undefined,
    name: book.name,
    title: book.title,
    url: book.url ?? null,
    blockedAt: book.blockedAt ?? new Date().toISOString(),
  });
}
