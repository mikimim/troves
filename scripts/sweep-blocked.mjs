// One-off cleanup: remove cache entries that match the current blocklist by
// itemId, ISBN, or normalized title. Happens when the warmup picked a book
// whose search-result title didn't match the blocked titleKey but whose
// details title did — the pre-filter missed it. The warmup has since been
// patched to re-check the details title; this script sweeps the leftovers.

import { readBlocklist, readDiscoverCache, writeDiscoverCache } from "../lib/discover.ts";
import { normalizeTitle } from "../lib/normalize.ts";

const blocklist = readBlocklist();
const blockedItemIds = new Set(blocklist.map((b) => b.itemId).filter(Boolean));
const blockedIsbns = new Set(blocklist.map((b) => b.isbn).filter(Boolean));
const blockedTitleKeys = new Set(blocklist.map((b) => b.titleKey).filter(Boolean));

const entries = readDiscoverCache();
const kept = [];
const dropped = [];
for (const e of entries) {
  const reasons = [];
  if (e.itemId && blockedItemIds.has(e.itemId)) reasons.push(`itemId=${e.itemId}`);
  if (e.isbn && blockedIsbns.has(e.isbn)) reasons.push(`isbn=${e.isbn}`);
  const key = normalizeTitle(e.title);
  if (key && blockedTitleKeys.has(key)) reasons.push(`titleKey=${JSON.stringify(key)}`);
  if (reasons.length === 0) {
    kept.push(e);
  } else {
    dropped.push({ entry: e, reasons });
  }
}

if (dropped.length === 0) {
  console.log("No blocked entries present. Cache is clean.");
  process.exit(0);
}

writeDiscoverCache(kept);
console.log(`Removed ${dropped.length} blocked entries from the cache.`);
for (const { entry, reasons } of dropped) {
  console.log(`  ${entry.name} → "${entry.title}"`);
  for (const r of reasons) console.log(`    ↳ ${r}`);
}
