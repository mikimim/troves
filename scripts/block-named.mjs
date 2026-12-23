// One-off: block the current cache pick for each name in NAMES by running
// the same addToBlocklist + deleteCacheEntry path the admin UI uses. Keeps
// titleKey / blocklist semantics identical to the live app.

import {
  addToBlocklist,
  deleteCacheEntry,
  readDiscoverCacheUnfiltered,
  titleKeyFor,
} from "../lib/discover.ts";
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
  addToBlocklist({
    itemId: entry.itemId ?? null,
    isbn: entry.isbn ?? null,
    titleKey: titleKeyFor(entry.title),
    name: entry.name,
    title: entry.title,
    url: entry.url ?? ebayItemUrl(entry.itemId),
    blockedAt: now,
  });
  const removed = deleteCacheEntry(entry.name);
  console.log(
    `${removed ? "BLOCKED" : "BLOCK-ONLY"}  ${name}  ←  "${entry.title}"`,
  );
}
