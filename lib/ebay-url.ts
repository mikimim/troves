import type { CachedListing } from "./discover-types";

// Rebuild an eBay listing URL from the Browse API's composite itemId, which
// looks like "v1|123456789012|0". The numeric middle segment is the legacy
// itemId that /itm/<id> accepts. Kept dependency-free so client components
// can import it without pulling in fs or sharp.
export function ebayItemUrl(itemId: string | null | undefined): string | null {
  if (!itemId) return null;
  const parts = itemId.split("|");
  const numeric = parts.length >= 2 ? parts[1] : itemId;
  if (!/^\d+$/.test(numeric)) return null;
  return `https://www.ebay.com/itm/${numeric}`;
}

export function ebaySearchUrl(query: string): string {
  return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}`;
}

export function ebayItemIdFromUrl(
  url: string | null | undefined,
): string | null {
  if (!url) return null;
  const match = url.match(/\/itm\/(?:[^/?#]+\/)?(\d{9,15})(?:[/?#]|$)/i);
  return match ? match[1] : null;
}

export function isEbayItemUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      /(^|\.)ebay\./i.test(parsed.hostname) && /\/itm\//i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

// Prefer the stored itemWebUrl when it already points at /itm/, so any
// affiliate or tracking query params on that URL are preserved. Fall back
// to reconstructing /itm/<id> from the Browse API itemId.
export function listingItemHref(listing: {
  url?: string | null;
  itemId?: string | null;
}): string | null {
  if (isEbayItemUrl(listing.url)) return listing.url ?? null;
  const fromId = ebayItemUrl(listing.itemId);
  if (fromId) return fromId;
  const fromUrl = ebayItemUrl(ebayItemIdFromUrl(listing.url));
  return fromUrl;
}

function listingFromFields(e: {
  itemId?: string | null;
  url?: string | null;
  title?: string | null;
  price?: string | null;
  currency?: string | null;
  image?: string | null;
}): CachedListing | null {
  const href = listingItemHref(e);
  if (!href) return null;
  const itemId =
    e.itemId?.trim() ||
    (ebayItemIdFromUrl(e.url) ? `v1|${ebayItemIdFromUrl(e.url)}|0` : null);
  if (!itemId) return null;
  return {
    itemId,
    title: e.title ?? "",
    price: e.price ?? "",
    currency: e.currency ?? "USD",
    image: e.image ?? null,
    url: href,
    condition: null,
    seller: null,
  };
}

// Resolve every cached seller listing for a book. Uses the stored listings
// array when present; otherwise synthesizes a single listing from the
// representative itemId/url so older cache rows still deep-link.
export function listingsForEntry(e: {
  listings?: CachedListing[] | null;
  itemId?: string | null;
  url?: string | null;
  title?: string | null;
  price?: string | null;
  currency?: string | null;
  image?: string | null;
}): CachedListing[] {
  const stored = (e.listings ?? [])
    .map((listing) => {
      const href = listingItemHref(listing);
      if (!href) return null;
      return { ...listing, url: href };
    })
    .filter((listing): listing is CachedListing => listing !== null);

  if (stored.length > 0) return stored;

  const synthesized = listingFromFields(e);
  return synthesized ? [synthesized] : [];
}

export function entryHasCompleteListings(e: {
  listings?: CachedListing[] | null;
}): boolean {
  const listings = e.listings ?? [];
  return (
    listings.length > 0 &&
    listings.every((listing) => Boolean(listingItemHref(listing)))
  );
}

// Resolve the best eBay link for a cache entry. Prefers the exact listing
// URL; falls back to a title+author search. We don't search by the stored
// `isbn` — it's a 9-digit dedup core (see canonicalIsbn in lib/ebay.ts),
// not a real ISBN, so sellers never match on it.
export function ebayLinkForEntry(e: {
  url?: string | null;
  itemId?: string | null;
  title?: string | null;
  author?: string | null;
  listings?: CachedListing[] | null;
}): { href: string; exact: boolean } | null {
  const listings = listingsForEntry(e);
  if (listings[0]) return { href: listings[0].url, exact: true };
  const direct = listingItemHref(e);
  if (direct) return { href: direct, exact: true };
  const q = [e.title, e.author].filter(Boolean).join(" ").trim();
  if (q) return { href: ebaySearchUrl(q), exact: false };
  return null;
}
