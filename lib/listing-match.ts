import { normalizeTitle } from "./normalize";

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

const JACCARD_THRESHOLD = 0.72;

export function imageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/\/images\/g\/([^/]+)\//);
  if (match) return match[1];
  return url.split("?")[0] ?? null;
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalizeTitle(title)
      .split(" ")
      .filter((word) => word.length > 1 && !STOPWORDS.has(word) && !/^\d+$/.test(word)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const value of a) if (b.has(value)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function listingMatchesBook(
  listing: {
    itemId?: string | null;
    title: string;
    image?: string | null;
  },
  book: {
    itemId?: string | null;
    title: string;
    image?: string | null;
  },
): boolean {
  if (listing.itemId && book.itemId && listing.itemId === book.itemId) {
    return true;
  }

  const listingImage = imageKey(listing.image);
  const bookImage = imageKey(book.image);
  if (listingImage && bookImage && listingImage === bookImage) return true;

  const listingTitle = normalizeTitle(listing.title);
  const bookTitle = normalizeTitle(book.title);
  if (listingTitle && bookTitle && listingTitle === bookTitle) return true;

  const listingTokens = titleTokens(listing.title);
  const bookTokens = titleTokens(book.title);
  if (listingTokens.size < 2 || bookTokens.size < 2) return false;
  return jaccard(listingTokens, bookTokens) >= JACCARD_THRESHOLD;
}

// ISBN/gtin copy search must not treat a shared itemId as proof that two
// listings are the same book. A previous bad match can already have stored
// an unrelated representative item on the catalogue entry.
export function listingLooksLikeSameBook(
  listing: {
    title: string;
    image?: string | null;
  },
  book: {
    title: string;
    image?: string | null;
  },
): boolean {
  return listingMatchesBook(
    { title: listing.title, image: listing.image, itemId: null },
    { title: book.title, image: book.image, itemId: null },
  );
}

export function parseListingPrice(price: string): number {
  const value = Number.parseFloat(price);
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

export function sortListingsByPrice<T extends { price: string }>(
  listings: T[],
): T[] {
  return [...listings].sort(
    (a, b) => parseListingPrice(a.price) - parseListingPrice(b.price),
  );
}
