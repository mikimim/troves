import {
  pruneBlockedFromDiscoverCache,
  readBlocklist,
  readDiscoverCacheUnfiltered,
} from "../lib/discover";
import { isBlockedBook } from "../lib/blocked";
import { pruneBlockedSummaries, summaryKey } from "../lib/book-summary";

const pruned = pruneBlockedFromDiscoverCache();
const remaining = readDiscoverCacheUnfiltered();
const removedSummaries = pruneBlockedSummaries(
  remaining.map((entry) => summaryKey(entry)),
);
const blocklist = readBlocklist();
const leftover = remaining.filter((entry) => isBlockedBook(entry, blocklist));

console.log(
  `Swept ${pruned.removed.length} blocked cache entr${pruned.removed.length === 1 ? "y" : "ies"}; ${remaining.length} remain.`,
);
if (removedSummaries > 0) {
  console.log(`Removed ${removedSummaries} stale summar${removedSummaries === 1 ? "y" : "ies"}.`);
}
if (leftover.length > 0) {
  console.error(
    `Blocked books still present after sweep: ${leftover
      .map((entry) => `${entry.name} / ${entry.title}`)
      .join("; ")}`,
  );
  process.exit(1);
}
