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

// Resolve the best eBay link for a cache entry. Prefers the exact listing
// URL; falls back to a title+author search. We don't search by the stored
// `isbn` — it's a 9-digit dedup core (see canonicalIsbn in lib/ebay.ts),
// not a real ISBN, so sellers never match on it.
export function ebayLinkForEntry(e: {
  url?: string | null;
  itemId?: string | null;
  title?: string | null;
  author?: string | null;
}): { href: string; exact: boolean } | null {
  const direct = e.url ?? ebayItemUrl(e.itemId);
  if (direct) return { href: direct, exact: true };
  const q = [e.title, e.author].filter(Boolean).join(" ").trim();
  if (q) return { href: ebaySearchUrl(q), exact: false };
  return null;
}
