import { filterBlockedBooks } from "./blocked";
import {
  addManyToBlocklist,
  blockedListingFromBook,
  readBlocklist,
  readDiscoverCacheUnfiltered,
} from "./discover";
import {
  keepSummaryReviews,
  pruneBlockedSummaries,
  summaryKey,
  type ReviewActionFailure,
} from "./book-summary";
import { ebayItemUrl } from "./ebay-url";
import type { DiscoverEntry } from "./discover-types";

export type ReviewBulkResult = {
  succeeded: Array<{ key: string; name: string; title: string }>;
  failed: ReviewActionFailure[];
};

function entryKey(entry: Pick<DiscoverEntry, "name" | "slug">): string {
  return summaryKey(entry);
}

function findEntryByKey(
  entries: DiscoverEntry[],
  key: string,
): DiscoverEntry | null {
  return entries.find((entry) => entryKey(entry) === key) ?? null;
}

function reviewableEntries(): DiscoverEntry[] {
  return filterBlockedBooks(readDiscoverCacheUnfiltered(), readBlocklist());
}

export function keepReviewItems(keys: string[]): ReviewBulkResult {
  const entries = reviewableEntries();
  const resolved: Array<{ key: string; name: string; title: string }> = [];
  const failed: ReviewActionFailure[] = [];
  const uniqueKeys = [...new Set(keys.map((key) => key.trim()).filter(Boolean))];

  for (const key of uniqueKeys) {
    const entry = findEntryByKey(entries, key);
    if (!entry) {
      failed.push({ key, reason: "Book is no longer in the catalogue." });
      continue;
    }
    resolved.push({ key, name: entry.name, title: entry.title });
  }

  const keepResult = keepSummaryReviews(resolved.map((item) => item.key));
  const kept = new Set(keepResult.kept);
  return {
    succeeded: resolved.filter((item) => kept.has(item.key)),
    failed: [...failed, ...keepResult.failed],
  };
}

export function blockReviewItems(keys: string[]): ReviewBulkResult {
  const entries = reviewableEntries();
  const succeeded: Array<{ key: string; name: string; title: string }> = [];
  const failed: ReviewActionFailure[] = [];
  const blocks = [];
  const uniqueKeys = [...new Set(keys.map((key) => key.trim()).filter(Boolean))];

  for (const key of uniqueKeys) {
    const entry = findEntryByKey(entries, key);
    if (!entry) {
      failed.push({ key, reason: "Book is no longer in the catalogue." });
      continue;
    }
    blocks.push(
      blockedListingFromBook({
        itemId: entry.itemId ?? null,
        isbn: entry.isbn ?? null,
        title: entry.title,
        slug: entry.slug,
        name: entry.name,
        url: entry.url ?? ebayItemUrl(entry.itemId),
      }),
    );
    succeeded.push({ key, name: entry.name, title: entry.title });
  }

  if (blocks.length > 0) {
    addManyToBlocklist(blocks);
    const remaining = readDiscoverCacheUnfiltered();
    pruneBlockedSummaries(remaining.map((item) => summaryKey(item)));
  }

  return { succeeded, failed };
}
