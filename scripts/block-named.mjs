// One-off: block the current cache pick for each name in NAMES by running
// the same addToBlocklist + deleteCacheEntry path the admin UI uses. Keeps
// titleKey / blocklist semantics identical to the live app.

import {
  addToBlocklist,
  blockedListingFromBook,
  deleteCacheEntry,
  pruneBlockedFromDiscoverCache,
  readDiscoverCacheUnfiltered,
} from "../lib/discover.ts";
import { pruneBlockedSummaries, summaryKey } from "../lib/book-summary.ts";
import { ebayItemUrl } from "../lib/ebay-url.ts";

const NAMES = [
  "Alan Fletcher",
  "Alvin Lustig",
  "Herbert Matter",
  "Milton Glaser",
  "SuperNormal",
];

const entries = readDiscoverCacheUnfiltered();
const now = new Date().toISOString();

for (const name of NAMES) {
  const entry = entries.find(
    (e) => e.name.toLowerCase() === name.toLowerCase(),
  );
  if (!entry) {
    console.log(`SKIP ${name} — no entry in cache`);
    continue;
  }
  addToBlocklist(
    blockedListingFromBook({
      itemId: entry.itemId ?? null,
      isbn: entry.isbn ?? null,
      title: entry.title,
      slug: entry.slug,
      name: entry.name,
      url: entry.url ?? ebayItemUrl(entry.itemId),
      blockedAt: now,
    }),
  );
  deleteCacheEntry(entry.name);
  const pruned = pruneBlockedFromDiscoverCache();
  pruneBlockedSummaries(
    readDiscoverCacheUnfiltered().map((item) => summaryKey(item)),
  );
  console.log(
    `${pruned.removed.length > 0 ? "BLOCKED" : "BLOCK-ONLY"}  ${name}  ←  "${entry.title}"`,
  );
}
