// Client-safe URL helpers for book detail pages. Kept separate from
// lib/book-resolve.ts so client components never pull in node:fs or eBay.

export function bookHref(slug: string, query: string): string {
  return `/book/${encodeURIComponent(slug)}?q=${encodeURIComponent(query)}`;
}

export function decodeSlug(slug: string): string {
  try {
    return decodeURIComponent(slug).trim();
  } catch {
    return slug.trim();
  }
}
