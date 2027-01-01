import { cache } from "react";
import { findBlockedMatch, isBlockedBook } from "./blocked";
import { isHeldForRelevanceReview } from "./public-visibility";
import {
  readBlocklist,
  readDiscoverCache,
  readDiscoverCacheUnfiltered,
} from "./discover";
import type { BlockedListing, CachedListing, DiscoverEntry } from "./discover-types";
import { decodeSlug } from "./book-href";
import { listingsForEntry } from "./ebay-url";
import {
  listingLooksLikeSameBook,
  parseListingPrice,
  sortListingsByPrice,
} from "./listing-match";

export { bookHref, decodeSlug } from "./book-href";

export type BookDetail = {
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
  itemId?: string | null;
  url?: string | null;
  listings: CachedListing[];
  listingsPopulated: boolean;
};

export type ResolvedBook =
  | { status: "ok"; book: BookDetail; query: string }
  | { status: "blocked"; blocked: BlockedListing }
  | { status: "missing" };

function detailFromCache(entry: DiscoverEntry): BookDetail {
  const blocklist = readBlocklist();
  const storedListings = Array.isArray(entry.listings) ? entry.listings : [];
  const listings = sortListingsByPrice(
    listingsForEntry(entry).filter(
      (listing) =>
        listingLooksLikeSameBook(listing, entry) &&
        !isBlockedBook(
          {
            itemId: listing.itemId,
            title: listing.title,
            name: entry.name,
          },
          blocklist,
        ),
    ),
  );
  const cheapest = listings[0];
  const cheapestPrice = cheapest ? parseListingPrice(cheapest.price) : Number.NaN;
  const representativeStillListed =
    Boolean(entry.itemId) &&
    listings.some((listing) => listing.itemId === entry.itemId);
  // If stored copies were attached by a loose ISBN search, do not keep a
  // representative item whose listing title is a different book.
  const keepRepresentative =
    storedListings.length === 0 || representativeStillListed;
  return {
    name: entry.name,
    category: entry.category,
    title: entry.title,
    author: entry.author,
    publisher: entry.publisher,
    year: entry.year,
    image: entry.image,
    isbn: entry.isbn,
    slug: entry.slug,
    price: Number.isFinite(cheapestPrice) ? cheapest.price : entry.price,
    currency: cheapest?.currency ?? entry.currency,
    itemId: keepRepresentative
      ? (entry.itemId ?? cheapest?.itemId ?? null)
      : (cheapest?.itemId ?? null),
    url: keepRepresentative
      ? (entry.url ?? cheapest?.url ?? null)
      : (cheapest?.url ?? null),
    listings,
    listingsPopulated: storedListings.length > 0,
  };
}

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase();
}

// Cache stores one snapshot per name, and slugs are not globally unique.
// Prefer the entry whose name matches the `q` that listing pages already put
// on the URL so duplicate slugs open the book the visitor actually clicked.
export function findCachedBook(
  slug: string,
  query?: string,
): DiscoverEntry | undefined {
  const decoded = decodeSlug(slug);
  const entries = readDiscoverCache();
  const blocklist = readBlocklist();
  const q = query?.trim().toLowerCase();
  if (q) {
    const named = entries.find(
      (e) =>
        e.slug === decoded &&
        e.name.toLowerCase() === q &&
        !isBlockedBook(e, blocklist),
    );
    if (named) return named;
    // Duplicate slugs exist, including promotional titles shared by several
    // catalogue names. If this name's book is held or blocked, do not open a
    // different public book that happens to reuse the slug.
    const storedNamed = readDiscoverCacheUnfiltered().find(
      (e) => e.slug === decoded && e.name.toLowerCase() === q,
    );
    if (storedNamed) return undefined;
  }
  return entries.find(
    (e) => e.slug === decoded && !isBlockedBook(e, blocklist),
  );
}

export function findCachedBooksForQuery(query: string): DiscoverEntry[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const blocklist = readBlocklist();
  const entries = readDiscoverCache().filter(
    (entry) => !isBlockedBook(entry, blocklist),
  );
  const exactName = entries.filter((e) => e.name.toLowerCase() === q);
  if (exactName.length > 0) return exactName;
  return entries.filter((e) => {
    if (e.name.toLowerCase().includes(q)) return true;
    if (e.title.toLowerCase().includes(q)) return true;
    if (e.author?.toLowerCase().includes(q)) return true;
    if (e.slug.includes(q.replace(/\s+/g, "-"))) return true;
    return false;
  });
}

function findBlockedBook(
  slug: string,
  query?: string,
): BlockedListing | undefined {
  const decoded = decodeSlug(slug);
  return findBlockedMatch(
    {
      slug: decoded,
      title: decoded.replace(/-/g, " "),
      titleKey: decoded.replace(/-/g, " "),
      name: query,
    },
    readBlocklist(),
  );
}

export function resolveBookDetailUncached(
  slug: string,
  queryParam?: string,
): ResolvedBook {
  const decoded = decodeSlug(slug);
  const query = queryParam?.trim() ?? "";
  const cached = findCachedBook(decoded, query);
  if (cached) {
    const blockedCached = findBlockedMatch(cached, readBlocklist());
    if (blockedCached) return { status: "blocked", blocked: blockedCached };
    return {
      status: "ok",
      book: detailFromCache(cached),
      query: query || cached.name,
    };
  }

  const storedNamed = query
    ? readDiscoverCacheUnfiltered().find(
        (entry) =>
          entry.slug === decoded &&
          entry.name.toLowerCase() === query.toLowerCase(),
      )
    : readDiscoverCacheUnfiltered().find((entry) => entry.slug === decoded);
  if (storedNamed && isHeldForRelevanceReview(storedNamed)) {
    return { status: "missing" };
  }

  const blocked = findBlockedBook(decoded, query);
  if (blocked) return { status: "blocked", blocked };

  // Older browse links used live eBay slugs that are not in the weekly
  // cache. If the URL still carries the architect/search name, open that
  // name's cached snapshot instead of 404ing or calling eBay again.
  if (query) {
    const matches = findCachedBooksForQuery(query);
    const exactName = matches.filter(
      (e) => e.name.toLowerCase() === query.toLowerCase(),
    );
    const fallback = exactName[0] ?? (matches.length === 1 ? matches[0] : null);
    if (fallback) {
      const blockedFallback = findBlockedMatch(fallback, readBlocklist());
      if (blockedFallback) {
        return { status: "blocked", blocked: blockedFallback };
      }
      return {
        status: "ok",
        book: detailFromCache(fallback),
        query: fallback.name,
      };
    }
  }

  return { status: "missing" };
}

export const resolveBookDetail = cache(resolveBookDetailUncached);
