// Shared type-only definitions for the discover cache. Kept in a separate
// file (no runtime imports) so client components can safely reference these
// types without pulling lib/discover.ts (which uses node:fs) into the client
// bundle through Turbopack's module graph.

export type CachedListing = {
  itemId: string;
  title: string;
  price: string;
  currency: string;
  image: string | null;
  url: string;
  condition: string | null;
  seller: string | null;
};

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
  itemId?: string | null;
  url?: string | null;
  listings?: CachedListing[];
  // Original eBay listing headline, kept when seller item specifics overwrite
  // `title` with a short fragment such as "Military".
  listingTitle?: string | null;
};

export type NoResultMarker = {
  name: string;
  category: string;
  noResult: true;
  lastTried: string;
};

export type BlockedListing = {
  itemId: string | null;
  isbn: string | null;
  isbns?: string[];
  titleKey: string;
  slug?: string;
  name: string;
  title: string;
  url: string | null;
  blockedAt: string;
};

// The "publication" metadata: incremented by the weekly warm-cache run so
// the site can brand itself as issue-based ("Vol. 3 · Published Dec 20").
// Admin edits touch `updatedAt` but NOT these fields.
export type Publication = {
  volume: number;
  publishedAt: string | null;
};
