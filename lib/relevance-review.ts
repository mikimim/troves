import { filterBlockedBooks } from "./blocked";
import { readBlocklist, readDiscoverCacheUnfiltered } from "./discover";
import { ebayLinkForEntry } from "./ebay-url";
import {
  isBookRelevance,
  readAllSummaryRecords,
  readCachedSummaryRecord,
  summaryFingerprint,
  summaryKey,
  type BookSummaryInput,
} from "./book-summary";
import type { RelevanceReviewItem } from "./relevance-review-types";

export type { RelevanceReviewItem } from "./relevance-review-types";

function asSummaryInput(entry: {
  name: string;
  slug: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: string | null;
  isbn: string | null;
  category?: string | null;
}): BookSummaryInput {
  return {
    name: entry.name,
    slug: entry.slug,
    title: entry.title,
    author: entry.author,
    publisher: entry.publisher,
    year: entry.year,
    isbn: entry.isbn,
    category: entry.category ?? null,
  };
}

export function isQueuedRelevance(
  relevance: unknown,
  reviewDecision?: string,
): relevance is "irrelevant" | "uncertain" {
  if (reviewDecision === "kept") return false;
  return relevance === "irrelevant" || relevance === "uncertain";
}

function reviewableEntries() {
  // Held books stay in the admin catalogue, but a blocked book must not
  // reappear in review. Use the same ISBN-or-title matching as the public site.
  return filterBlockedBooks(readDiscoverCacheUnfiltered(), readBlocklist());
}

export function readRelevanceReviewQueue(): RelevanceReviewItem[] {
  const records = readAllSummaryRecords();
  const queue: RelevanceReviewItem[] = [];

  for (const entry of reviewableEntries()) {
    const book = asSummaryInput(entry);
    const key = summaryKey(book);
    const record = records[key];
    if (!record) continue;
    if (record.fingerprint !== summaryFingerprint(book)) continue;
    if (!isQueuedRelevance(record.relevance, record.reviewDecision)) continue;
    if (!isBookRelevance(record.relevance)) continue;
    const reason = record.relevanceReason?.trim();
    if (!reason) continue;

    const ebayLink = ebayLinkForEntry({
      url: entry.url ?? entry.listings?.[0]?.url,
      itemId: entry.itemId ?? entry.listings?.[0]?.itemId,
      title: entry.title,
      author: entry.author,
      listings: entry.listings,
    });

    const summary = record.text.trim();
    queue.push({
      key,
      name: entry.name,
      slug: entry.slug,
      title: entry.title,
      author: entry.author,
      publisher: entry.publisher,
      year: entry.year,
      isbn: entry.isbn,
      summary: summary || null,
      relevance: record.relevance,
      relevanceReason: reason,
      ebayHref: ebayLink?.href ?? null,
      ebayExact: ebayLink?.exact ?? false,
    });
  }

  return queue.sort((a, b) => {
    if (a.relevance !== b.relevance) {
      return a.relevance === "irrelevant" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export function findReviewableEntry(name: string) {
  return (
    reviewableEntries().find(
      (entry) => entry.name.toLowerCase() === name.toLowerCase(),
    ) ?? null
  );
}

export function reviewRecordForName(name: string) {
  const entry = findReviewableEntry(name);
  if (!entry) return null;
  return {
    entry,
    record: readCachedSummaryRecord(asSummaryInput(entry)),
  };
}
