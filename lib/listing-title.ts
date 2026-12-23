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

const SEARCH_NOISE_WORDS = [
  "hardcover",
  "paperback",
  "softcover",
  "hardback",
  "dust jacket",
  "dustjacket",
  "first edition",
  "signed",
  "used",
  "new",
];

const FORMAT_NOISE_WORDS = [
  "hardcover",
  "paperback",
  "softcover",
  "hardback",
  "dustjacket",
  "dust jacket",
];

export function foldBibliographicTitle(title: string): string {
  let t = title.normalize("NFD").replace(/\p{Diacritic}/gu, "");
  // Seller spellings such as Ma(r)king treat the parenthetical letter as optional.
  t = t.replace(/\(([A-Za-z]{1,2})\)/g, "");
  t = t.replace(/\(.*?\)/g, " ");
  t = t.replace(/\[.*?\]/g, " ");
  t = t.toLowerCase();
  t = t.replace(/[^\p{L}\p{N}\s]/gu, " ");
  t = t.replace(/\b(19|20)\d{2}\b/g, " ");
  for (const word of FORMAT_NOISE_WORDS) {
    t = t.replace(new RegExp(`\\b${word}\\b`, "g"), " ");
  }
  t = t.replace(/\s+/g, " ").trim();
  return t;
}

function isWeakRemainderToken(token: string): boolean {
  return (
    token.length <= 2 ||
    STOPWORDS.has(token) ||
    GENERIC_TITLE_TOKENS.has(token) ||
    FORMAT_NOISE_WORDS.includes(token)
  );
}

function remainderTokens(longer: string[], shorter: string[]): string[] {
  const remaining = [...longer];
  for (const token of shorter) {
    const index = remaining.indexOf(token);
    if (index >= 0) remaining.splice(index, 1);
  }
  return remaining;
}

function remainderLooksLikeSubtitle(longer: string[], shorter: string[]): boolean {
  const extra = remainderTokens(longer, shorter);
  return extra.length > 0 && extra.every(isWeakRemainderToken);
}

function authorTokens(author: string): string[] {
  return foldBibliographicTitle(author)
    .split(" ")
    .filter((word) => word.length > 1 && !STOPWORDS.has(word));
}

export function authorsCompatible(
  listingAuthor: string | null | undefined,
  matchedAuthors: string[] | null | undefined,
): boolean {
  if (!listingAuthor?.trim() || isUnusableSellerAuthor(listingAuthor)) return true;
  const matched = (matchedAuthors ?? []).filter(Boolean);
  if (matched.length === 0) return true;
  const listing = new Set(authorTokens(listingAuthor));
  if (listing.size === 0) return true;
  return matched.some((author) =>
    authorTokens(author).some((token) => listing.has(token)),
  );
}

export function combineTitleAndSubtitle(
  title: string | null | undefined,
  subtitle?: string | null,
): string {
  return [title?.trim(), subtitle?.trim()].filter(Boolean).join(" ");
}

export function significantTitleTokens(title: string): string[] {
  return foldBibliographicTitle(title)
    .split(" ")
    .filter(
      (word) => word.length > 1 && !STOPWORDS.has(word) && !/^\d+$/.test(word),
    );
}

export function isGenericOneWordTitle(title: string | null | undefined): boolean {
  if (!title?.trim()) return false;
  const tokens = significantTitleTokens(title);
  if (tokens.length !== 1) return false;
  return GENERIC_TITLE_TOKENS.has(tokens[0]);
}

export function cleanSearchTitle(title: string): string {
  let t = title.normalize("NFD").replace(/\p{Diacritic}/gu, "");
  t = t.replace(/\(([A-Za-z]{1,2})\)/g, "");
  t = t.replace(/\(.*?\)/g, " ");
  t = t.replace(/\[.*?\]/g, " ");
  t = t.replace(/\bisbn[-: ]*[\dxX-]+\b/gi, " ");
  for (const word of SEARCH_NOISE_WORDS) {
    t = t.replace(new RegExp(`\\b${word}\\b`, "gi"), " ");
  }
  t = t.replace(/[|]+/g, " ");
  t = t.replace(/\s+/g, " ").trim();
  return t || title.trim();
}

export function searchTitleQueries(title: string): string[] {
  const cleaned = cleanSearchTitle(title);
  const queries = [cleaned];
  const main = cleaned.split(/\s*[:/]\s*|\s+[–—-]\s+/)[0]?.trim();
  if (main && main !== cleaned && significantTitleTokens(main).length >= 1) {
    queries.push(main);
  }
  return [...new Set(queries.filter(Boolean))];
}

export function cleanSearchAuthor(
  author: string | null | undefined,
): string | null {
  if (!author?.trim() || isUnusableSellerAuthor(author)) return null;
  let cleaned = author
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(et al\.?|editors?|edited by|essay|contributions? by)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || isUnusableSellerAuthor(cleaned)) return null;
  return cleaned;
}

export function isMessyAuthor(author: string | null | undefined): boolean {
  if (!author?.trim()) return false;
  if (isUnusableSellerAuthor(author)) return true;
  const value = author.trim();
  if (value.length > 42) return true;
  if (/[;,]| et al\.?| and others|\bedited by\b|\(ed/i.test(value)) return true;
  if (/\bunknown\b|\bvarious\b/i.test(value)) return true;
  return false;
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

function tokensContainAll(longer: string[], shorter: string[]): boolean {
  return shorter.every((token) => longer.includes(token));
}

function tokensArePrefix(longer: string[], shorter: string[]): boolean {
  if (shorter.length === 0 || shorter.length > longer.length) return false;
  return shorter.every((token, index) => longer[index] === token);
}

function leadingTokensArePermutation(longer: string[], shorter: string[]): boolean {
  if (shorter.length === 0 || shorter.length > longer.length) return false;
  const lead = [...longer.slice(0, shorter.length)].sort();
  const expected = [...shorter].sort();
  return lead.every((token, index) => token === expected[index]);
}

// True when two titles can describe the same work. A generic one-word title
// such as "Military" must not match a longer unrelated work that merely
// contains that word.
export function titlesDescribeSameBook(a: string, b: string): boolean {
  const left = foldBibliographicTitle(a);
  const right = foldBibliographicTitle(b);
  if (!left || !right) return false;
  if (left === right) return true;

  const leftTokens = significantTitleTokens(a);
  const rightTokens = significantTitleTokens(b);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;

  if (leftTokens.length === 1 || rightTokens.length === 1) {
    const one = leftTokens.length === 1 ? leftTokens[0] : rightTokens[0];
    const otherTokens = leftTokens.length === 1 ? rightTokens : leftTokens;
    if (isGenericOneWordTitle(one)) {
      return otherTokens.length === 1 && otherTokens[0] === one;
    }
    if (otherTokens.length === 1) return otherTokens[0] === one;
    // A distinctive one-word work title such as "Stronghold" may match a
    // longer listing only when the listing begins with that word and the
    // rest is generic subtitle wording. A longer work that merely contains
    // the listing word, such as "Nietzsche und Die Lebenskunst", is a
    // different book.
    return (
      otherTokens[0] === one && remainderLooksLikeSubtitle(otherTokens, [one])
    );
  }

  const shorter = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
  const longer = leftTokens.length <= rightTokens.length ? rightTokens : leftTokens;
  if (shorter.length >= 2 && tokensContainAll(longer, shorter)) {
    const extra = remainderTokens(longer, shorter);
    if (extra.length === 0) return true;
    if (remainderLooksLikeSubtitle(longer, shorter)) return true;
    const foldedShorter = leftTokens.length <= rightTokens.length ? left : right;
    const foldedLonger = leftTokens.length <= rightTokens.length ? right : left;
    if (
      tokensArePrefix(longer, shorter) ||
      leadingTokensArePermutation(longer, shorter) ||
      foldedLonger === foldedShorter ||
      foldedLonger.startsWith(`${foldedShorter} `)
    ) {
      return true;
    }
  }

  return jaccard(tokenSet(a), tokenSet(b)) >= 0.72;
}

export function titlesStronglyAgree(a: string, b: string): boolean {
  const left = foldBibliographicTitle(a);
  const right = foldBibliographicTitle(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const leftTokens = significantTitleTokens(a);
  const rightTokens = significantTitleTokens(b);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;
  if (
    leftTokens.length === rightTokens.length &&
    leftTokens.every((token, index) => token === rightTokens[index])
  ) {
    return true;
  }
  return jaccard(tokenSet(a), tokenSet(b)) >= 0.72;
}

export function listingHeadlineDisagrees(
  bookTitle: string | null | undefined,
  listingHeadline: string | null | undefined,
): boolean {
  if (!bookTitle?.trim() || !listingHeadline?.trim()) return false;
  if (foldBibliographicTitle(bookTitle) === foldBibliographicTitle(listingHeadline)) {
    return false;
  }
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
  book: { title: string; listingTitle?: string | null; author?: string | null },
  matchedTitle: string | null | undefined,
  matchedSubtitle?: string | null,
  matchedAuthors?: string[] | null,
): boolean {
  const combined = combineTitleAndSubtitle(matchedTitle, matchedSubtitle);
  if (!combined) return false;
  const listingHeadline = book.listingTitle?.trim() || null;
  // A generic one-word stored title such as "Military" cannot identify a work
  // unless a recovered listing headline is available to check against.
  if (isGenericOneWordTitle(book.title) && !listingHeadline) return false;

  const identity = identityTitleForMatch(book);
  if (isGenericOneWordTitle(identity)) return false;
  if (!titlesDescribeSameBook(identity, combined)) return false;
  if (listingHeadline && !titlesDescribeSameBook(listingHeadline, combined)) {
    return false;
  }
  if (
    !titlesStronglyAgree(identity, combined) &&
    !authorsCompatible(book.author, matchedAuthors)
  ) {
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
  if (
    headline &&
    foldBibliographicTitle(headline) === foldBibliographicTitle(entry.title)
  ) {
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
