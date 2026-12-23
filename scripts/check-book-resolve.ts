import { isBlockedBook } from "../lib/blocked";
import { readBlocklist, readDiscoverCache } from "../lib/discover";
import { bookHref, decodeSlug } from "../lib/book-href";
import {
  findCachedBook,
  findCachedBooksForQuery,
  resolveBookDetail,
} from "../lib/book-resolve";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const entries = readDiscoverCache();
const blocklist = readBlocklist();
assert(entries.length > 0, "discover cache should not be empty");

for (const entry of entries) {
  assert(
    !isBlockedBook(entry, blocklist),
    `blocked book leaked into resolve cache: ${entry.name} / ${entry.title}`,
  );
  const found = findCachedBook(entry.slug, entry.name);
  assert(found, `cache miss for ${entry.slug} / ${entry.name}`);
  assert(
    found.name === entry.name && found.slug === entry.slug,
    `lookup mismatch for ${entry.slug} / ${entry.name}: got ${found.name}`,
  );
  const href = bookHref(entry.slug, entry.name);
  assert(
    href.startsWith(`/book/${encodeURIComponent(entry.slug)}?q=`),
    `unexpected href ${href}`,
  );
  const resolved = resolveBookDetail(entry.slug, entry.name);
  assert(resolved.status === "ok", `detail resolve failed for ${entry.slug}`);
}

assert(
  findCachedBook("definitely-not-a-cached-book") === undefined,
  "unknown slug should not resolve from cache",
);
assert(
  decodeSlug("architecture-matters") === "architecture-matters",
  "plain slug decode",
);
assert(
  decodeSlug("sebasti%C3%A1n") === "sebastián",
  "percent-encoded slug decode",
);

const sample = entries[0];
const byName = findCachedBooksForQuery(sample.name);
assert(
  byName.some((e) => e.slug === sample.slug && e.name === sample.name),
  `query ${sample.name} should return its cached book`,
);

const stale = resolveBookDetail("live-slug-from-old-browse", sample.name);
assert(
  stale.status === "ok" && stale.book.slug === sample.slug,
  "stale browse slug should fall back to the cached book for that name",
);

const duplicate = entries.find((entry, i) =>
  entries.some((other, j) => j !== i && other.slug === entry.slug),
);
if (duplicate) {
  const found = findCachedBook(duplicate.slug, duplicate.name);
  assert(
    found?.name === duplicate.name,
    `duplicate slug ${duplicate.slug} should prefer q=${duplicate.name}`,
  );
}

console.log(
  `ok: resolved ${entries.length} cache entries, query fallback, hrefs, and slug decoding`,
);
