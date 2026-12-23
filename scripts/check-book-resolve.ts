import fs from "node:fs";
import path from "node:path";
import { isBlockedBook } from "../lib/blocked";
import {
  readBlocklist,
  readDiscoverCache,
  readDiscoverCacheUnfiltered,
} from "../lib/discover";
import { bookHref, decodeSlug } from "../lib/book-href";
import {
  findCachedBook,
  findCachedBooksForQuery,
  resolveBookDetailUncached,
} from "../lib/book-resolve";
import {
  keepSummaryReview,
  summaryFingerprint,
  summaryKey,
} from "../lib/book-summary";
import { isHeldForRelevanceReview } from "../lib/public-visibility";
import { readRelevanceReviewQueue } from "../lib/relevance-review";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const SUMMARIES_PATH = path.join(process.cwd(), "data", "book-summaries.json");

function readSummariesFile(): string {
  return fs.existsSync(SUMMARIES_PATH)
    ? fs.readFileSync(SUMMARIES_PATH, "utf8")
    : JSON.stringify({ updatedAt: null, summaries: {} }, null, 2);
}

const stored = readDiscoverCacheUnfiltered();
assert(stored.length > 0, "discover cache should not be empty");

const blocklist = readBlocklist();
const entries = readDiscoverCache();
assert(entries.length > 0, "public discover cache should not be empty");

for (const entry of stored) {
  if (isHeldForRelevanceReview(entry)) {
    assert(
      findCachedBook(entry.slug, entry.name) === undefined,
      `held book ${entry.slug} / ${entry.name} should stay off public lookups`,
    );
    const resolved = resolveBookDetailUncached(entry.slug, entry.name);
    assert(
      resolved.status === "missing",
      `held book ${entry.slug} should 404 until kept`,
    );
    continue;
  }

  assert(
    !isBlockedBook(entry, blocklist),
    `blocked book leaked into unfiltered cache: ${entry.name} / ${entry.title}`,
  );
}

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
  const resolved = resolveBookDetailUncached(entry.slug, entry.name);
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

const stale = resolveBookDetailUncached("live-slug-from-old-browse", sample.name);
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

const irrelevant = stored.find((entry) => entry.name === "Forensic Architecture");
const uncertain = stored.find((entry) => entry.name === "ACC Art Books");
const relevant = stored.find((entry) => entry.name === "Aaron Betsky");
const unsummarized = stored.find(
  (entry) =>
    entry.name !== "Forensic Architecture" &&
    entry.name !== "ACC Art Books" &&
    entry.name !== "Aaron Betsky",
);
assert(irrelevant && uncertain && relevant && unsummarized, "fixture books should exist");

const originalSummaries = readSummariesFile();
try {
  const summaries = {
    [summaryKey(irrelevant)]: {
      text: "The Duke of Brooklyn follows a comic civic saga far from buildings or urban design practice. Its plot turns on neighborhood intrigue rather than architecture, planning, or spatial art.",
      fingerprint: summaryFingerprint(irrelevant),
      generatedAt: "2026-12-23T00:00:00.000Z",
      sources: [],
      relevance: "irrelevant",
      relevanceReason:
        "Fiction novel unrelated to architecture, design, or the matched collective.",
    },
    [summaryKey(uncertain)]: {
      text: "This paperback surveys World Cup Panini football sticker collections from 1970 onward. The subject is sports memorabilia collecting, with the publisher name as the only catalogue connection.",
      fingerprint: summaryFingerprint(uncertain),
      generatedAt: "2026-12-23T00:00:00.000Z",
      sources: [],
      relevance: "uncertain",
      relevanceReason:
        "The matched publisher is in scope, but the listed title is a sports sticker collection rather than a design monograph.",
    },
    [summaryKey(relevant)]: {
      text: "Architecture Matters, Aaron Betsky's 2017 Thames & Hudson essay, argues that buildings shape civic life as much as they shelter it. The book remains a compact primer for readers who want criticism tied to lived cities rather than isolated monuments.",
      fingerprint: summaryFingerprint(relevant),
      generatedAt: "2026-12-23T00:00:00.000Z",
      sources: [],
      relevance: "relevant",
      relevanceReason:
        "Architecture criticism by the matched theorist, grounded in the retrieved description.",
    },
  };
  fs.writeFileSync(
    SUMMARIES_PATH,
    JSON.stringify({ updatedAt: "2026-12-23T00:00:00.000Z", summaries }, null, 2),
  );

  assert(
    isHeldForRelevanceReview(irrelevant),
    "an irrelevant book should be held for review",
  );
  assert(
    isHeldForRelevanceReview(uncertain),
    "an uncertain book should be held for review",
  );
  assert(
    !isHeldForRelevanceReview(relevant),
    "a relevant book should stay public",
  );
  assert(
    !isHeldForRelevanceReview(unsummarized),
    "a book with no cached summary should stay public",
  );

  const publicAfterFlag = readDiscoverCache();
  assert(
    !publicAfterFlag.some((entry) => entry.name === irrelevant.name),
    "irrelevant books should leave the public catalogue",
  );
  assert(
    !publicAfterFlag.some((entry) => entry.name === uncertain.name),
    "uncertain books should leave the public catalogue",
  );
  assert(
    publicAfterFlag.some((entry) => entry.name === relevant.name),
    "relevant books should remain in the public catalogue",
  );
  assert(
    publicAfterFlag.some((entry) => entry.name === unsummarized.name),
    "books without summaries should remain in the public catalogue",
  );
  assert(
    readDiscoverCacheUnfiltered().some((entry) => entry.name === irrelevant.name),
    "held books should remain in the unfiltered admin cache",
  );

  assert(
    findCachedBook(irrelevant.slug, irrelevant.name) === undefined,
    "public slug lookup should miss an irrelevant book",
  );
  assert(
    findCachedBooksForQuery(irrelevant.name).length === 0,
    "public search should hide an irrelevant book",
  );
  assert(
    resolveBookDetailUncached(irrelevant.slug, irrelevant.name).status === "missing",
    "detail pages should 404 an irrelevant book until it is kept",
  );
  assert(
    resolveBookDetailUncached(uncertain.slug, uncertain.name).status === "missing",
    "detail pages should 404 an uncertain book until it is kept",
  );
  assert(
    resolveBookDetailUncached(relevant.slug, relevant.name).status === "ok",
    "detail pages should still resolve a relevant book",
  );

  const queue = readRelevanceReviewQueue();
  assert(
    queue.some((item) => item.name === irrelevant.name) &&
      queue.some((item) => item.name === uncertain.name),
    "held books should remain in the admin relevance review queue",
  );
  assert(
    queue.every((item) => item.name !== relevant.name),
    "relevant books should stay out of the review queue",
  );
  assert(
    queue.every((item) => Boolean(item.ebayHref)),
    "review queue items should include an eBay listing or search link",
  );

  assert(keepSummaryReview(irrelevant), "keep should mark the irrelevant book approved");
  assert(
    !isHeldForRelevanceReview(irrelevant),
    "a kept book should no longer be held",
  );
  assert(
    readDiscoverCache().some((entry) => entry.name === irrelevant.name),
    "a kept book should reappear in the public catalogue",
  );
  assert(
    findCachedBook(irrelevant.slug, irrelevant.name)?.name === irrelevant.name,
    "public slug lookup should find a kept book",
  );
  assert(
    findCachedBooksForQuery(irrelevant.name).some(
      (entry) => entry.slug === irrelevant.slug,
    ),
    "public search should find a kept book",
  );
  const keptDetail = resolveBookDetailUncached(irrelevant.slug, irrelevant.name);
  assert(
    keptDetail.status === "ok" && keptDetail.book.name === irrelevant.name,
    "detail pages should resolve a kept book immediately",
  );
  assert(
    resolveBookDetailUncached(uncertain.slug, uncertain.name).status === "missing",
    "keeping one book should not publish a different held book",
  );
} finally {
  fs.writeFileSync(SUMMARIES_PATH, originalSummaries);
}

console.log(
  `ok: resolved ${entries.length} public cache entries, hid held books until kept, query fallback, hrefs, and slug decoding`,
);
