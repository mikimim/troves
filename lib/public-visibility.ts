import { readCachedSummaryRecord } from "./book-summary";
import type { DiscoverEntry } from "./discover-types";

type VisibilityEntry = Pick<
  DiscoverEntry,
  "name" | "slug" | "title" | "author" | "publisher" | "year" | "isbn"
>;

export function isHeldForRelevanceReview(entry: VisibilityEntry): boolean {
  const record = readCachedSummaryRecord({
    name: entry.name,
    slug: entry.slug,
    title: entry.title,
    author: entry.author,
    publisher: entry.publisher,
    year: entry.year,
    isbn: entry.isbn,
  });
  // Unclassified books stay public until warmup writes a current verdict.
  // That keeps a deploy from hiding hundreds of titles before classification.
  if (!record) return false;
  if (record.reviewDecision === "kept") return false;
  return record.relevance === "irrelevant" || record.relevance === "uncertain";
}

export function filterPublicDiscoverEntries(
  entries: DiscoverEntry[],
): DiscoverEntry[] {
  return entries.filter((entry) => !isHeldForRelevanceReview(entry));
}
