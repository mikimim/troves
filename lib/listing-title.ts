import type { CachedListing, DiscoverEntry } from "./discover-types";
import { normalizeTitle, slugify } from "./normalize";

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "of",
  "in",
  "on",
  "for",
  "with",
  "by",
  "to",
  "from",
  "at",
]);

// Seller item specifics often store a topic word, format, or other stub in
// "Book Title". Those fragments are too weak to identify a work on their own.
const GENERIC_TITLE_TOKENS = new Set([
  "military",
  "history",
  "architecture",
  "art",
  "design",
  "book",
  "books",
  "catalog",
  "catalogue",
  "biography",
  "living",
  "color",
  "colour",
  "houses",
  "writings",
  "mixed",
  "unbranded",
  "guide",
  "collection",
  "set",
  "lot",
  "lots",
  "untitled",
  "misc",
  "miscellaneous",
  "various",
  "sketchbook",
  "manual",
  "dictionary",
  "text",
  "see",
  "description",
  "author",
  "authors",
  "unknown",
  "novel",
  "story",
  "stories",
  "life",
  "works",
  "work",
  "paperback",
  "hardcover",
]);

const GENERIC_AUTHOR_VALUES = new Set([
  "history",
  "book",
  "books",
  "dictionary",
  "mixed",
  "mixed authors",
  "see text",
  "catalog",
  "catalogue",
  "unknown",
  "author",
  "various",
  "various authors",
]);

export function significantTitleTokens(title: string): string[] {
  return normalizeTitle(title)
    .split(" ")
    .filter(
      (word) => word.length > 1 && !STOPWORDS.has(word) && !/^\d+$/.test(word),
    );
}

export function isGenericOneWordTitle(title: string | null | undefined): boolean {
  if (!title?.trim()) return false;
  const tokens = significantTitleTokens(title);
  if (tokens.length !== 1) return false;
  const token = tokens[0];
  return GENERIC_TITLE_TOKENS.has(token) || token.length <= 3;
}

export function isShortOrGenericTitleFragment(
  title: string | null | undefined,
): boolean {
  if (!title?.trim()) return false;
  const tokens = significantTitleTokens(title);
  if (tokens.length <= 1) return true;
  return tokens.length === 2 && tokens.every((token) => GENERIC_TITLE_TOKENS.has(token));
}

export function isUnusableSellerAuthor(
  author: string | null | undefined,
): boolean {
  if (!author?.trim()) return false;
  const normalized = author.trim().toLowerCase().replace(/\s+/g, " ");
  if (GENERIC_AUTHOR_VALUES.has(normalized)) return true;
  return isGenericOneWordTitle(author);
}

function tokenSet(title: string): Set<string> {
  return new Set(significantTitleTokens(title));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const value of a) if (b.has(value)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function wholeWordContains(haystack: string, needle: string): boolean {
  const hay = ` ${normalizeTitle(haystack)} `;
  const pin = normalizeTitle(needle);
  if (!pin) return false;
  return hay.includes(` ${pin} `);
}

// True when two titles can describe the same work. A generic one-word title
// such as "Military" must not match a longer unrelated work that merely
// contains that word.
export function titlesDescribeSameBook(a: string, b: string): boolean {
  const left = normalizeTitle(a);
  const right = normalizeTitle(b);
  if (!left || !right) return false;
  if (left === right) return true;

  const leftTokens = significantTitleTokens(a);
  const rightTokens = significantTitleTokens(b);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;

  if (leftTokens.length === 1 || rightTokens.length === 1) {
    const one = leftTokens.length === 1 ? leftTokens[0] : rightTokens[0];
    const otherTitle = leftTokens.length === 1 ? b : a;
    const otherTokens = leftTokens.length === 1 ? rightTokens : leftTokens;
    if (!otherTokens.includes(one) && !wholeWordContains(otherTitle, one)) {
      return false;
    }
    if (isGenericOneWordTitle(one)) {
      return otherTokens.length === 1 && otherTokens[0] === one;
    }
    return otherTokens.includes(one);
  }

  if (left.includes(right) || right.includes(left)) {
    const shorter = left.length <= right.length ? leftTokens : rightTokens;
    const longer = left.length <= right.length ? rightTokens : leftTokens;
    if (shorter.length >= 2 && shorter.every((token) => longer.includes(token))) {
      return true;
    }
  }

  return jaccard(tokenSet(a), tokenSet(b)) >= 0.72;
}

export function listingHeadlineDisagrees(
  bookTitle: string | null | undefined,
  listingHeadline: string | null | undefined,
): boolean {
  if (!bookTitle?.trim() || !listingHeadline?.trim()) return false;
  if (normalizeTitle(bookTitle) === normalizeTitle(listingHeadline)) return false;
  return !titlesDescribeSameBook(bookTitle, listingHeadline);
}

// Prefer the seller "Book Title" aspect when it is a real title that agrees
// with the listing. Keep the listing headline when the aspect is a short or
// generic fragment that disagrees with what the listing is selling.
export function chooseCatalogueTitle(
  listingHeadline: string | null | undefined,
  bookTitleAspect: string | null | undefined,
): string {
  const headline = listingHeadline?.trim() ?? "";
  const aspect = bookTitleAspect?.trim() ?? "";
  if (!aspect) return headline;
  if (!headline) return aspect;
  if (
    isShortOrGenericTitleFragment(aspect) &&
    listingHeadlineDisagrees(aspect, headline)
  ) {
    return headline;
  }
  return aspect;
}

export function identityTitleForMatch(book: {
  title: string;
  listingTitle?: string | null;
}): string {
  const listingTitle = book.listingTitle?.trim() || null;
  if (
    listingTitle &&
    isShortOrGenericTitleFragment(book.title) &&
    listingHeadlineDisagrees(book.title, listingTitle)
  ) {
    return listingTitle;
  }
  return listingTitle || book.title;
}

export function bibliographicMatchAgrees(
  book: { title: string; listingTitle?: string | null },
  matchedTitle: string | null | undefined,
): boolean {
  if (!matchedTitle?.trim()) return false;
  const listingHeadline = book.listingTitle?.trim() || null;
  // A generic one-word stored title such as "Military" cannot identify a work
  // unless a recovered listing headline is available to check against.
  if (isGenericOneWordTitle(book.title) && !listingHeadline) return false;

  const identity = identityTitleForMatch(book);
  if (isGenericOneWordTitle(identity)) return false;
  if (!titlesDescribeSameBook(identity, matchedTitle)) return false;
  if (listingHeadline && !titlesDescribeSameBook(listingHeadline, matchedTitle)) {
    return false;
  }
  return true;
}

export function listingHeadlineFromCache(entry: {
  title?: string | null;
  itemId?: string | null;
  listingTitle?: string | null;
  listings?: CachedListing[] | null;
}): string | null {
  const stored = entry.listingTitle?.trim();
  if (stored) return stored;
  const listings = entry.listings ?? [];
  const representative =
    (entry.itemId
      ? listings.find((listing) => listing.itemId === entry.itemId)
      : null) ?? listings[0];
  const headline = representative?.title?.trim();
  return headline || null;
}

export function needsListingHeadlineRecovery(entry: {
  title: string;
  listingTitle?: string | null;
  listings?: CachedListing[] | null;
  itemId?: string | null;
}): boolean {
  if (!isShortOrGenericTitleFragment(entry.title) && !isGenericOneWordTitle(entry.title)) {
    return false;
  }
  const headline = listingHeadlineFromCache(entry);
  if (headline && listingHeadlineDisagrees(entry.title, headline)) return true;
  // Cached listings may have been synthesized from the overwritten title, so a
  // fragment still needs the live listing headline when an item id is known.
  if (headline && normalizeTitle(headline) === normalizeTitle(entry.title)) {
    return Boolean(entry.itemId);
  }
  return Boolean(entry.itemId) || (entry.listings?.length ?? 0) > 0;
}

export type TitleRepairResult<T extends DiscoverEntry> = {
  entry: T;
  repaired: boolean;
  previousSlug: string;
  previousTitle: string;
};

export function repairDiscoverEntryTitle<T extends DiscoverEntry>(
  entry: T,
  listingHeadline?: string | null,
): TitleRepairResult<T> {
  const headline = listingHeadline?.trim() || listingHeadlineFromCache(entry);
  const previousSlug = entry.slug;
  const previousTitle = entry.title;
  if (!headline) {
    return { entry, repaired: false, previousSlug, previousTitle };
  }

  const nextTitle = chooseCatalogueTitle(headline, entry.title);
  const nextAuthor =
    entry.author && isUnusableSellerAuthor(entry.author) ? null : entry.author;
  const nextListingTitle = headline;
  const titleChanged = nextTitle !== entry.title;
  const authorChanged = nextAuthor !== entry.author;
  const listingTitleChanged = (entry.listingTitle ?? null) !== nextListingTitle;

  if (!titleChanged && !authorChanged && !listingTitleChanged) {
    return { entry, repaired: false, previousSlug, previousTitle };
  }

  const repairedEntry = {
    ...entry,
    title: nextTitle,
    author: nextAuthor,
    listingTitle: nextListingTitle,
    slug: titleChanged ? slugify(normalizeTitle(nextTitle)) : entry.slug,
  };
  return {
    entry: repairedEntry,
    repaired: titleChanged || authorChanged,
    previousSlug,
    previousTitle,
  };
}
