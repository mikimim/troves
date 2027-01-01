import fs from "node:fs";
import path from "node:path";
import { blockedListingFromBook, isBlockedBook } from "../lib/blocked";
import {
  readAllSummaryRecords,
  summaryKey,
} from "../lib/book-summary";
import {
  readBlocklist,
  readDiscoverCacheUnfiltered,
} from "../lib/discover";
import { readRelevanceReviewQueue } from "../lib/relevance-review";
import { blockReviewItems, keepReviewItems } from "../lib/review-actions";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const CACHE_PATH = path.join(process.cwd(), "data", "discover-cache.json");
const SUMMARIES_PATH = path.join(process.cwd(), "data", "book-summaries.json");

function readFileOrEmpty(filePath: string, fallback: string): string {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : fallback;
}

const originalCache = readFileOrEmpty(
  CACHE_PATH,
  JSON.stringify(
    {
      entries: [],
      noResults: [],
      blocklist: [],
      updatedAt: null,
      volume: 1,
      publishedAt: null,
    },
    null,
    2,
  ),
);
const originalSummaries = readFileOrEmpty(
  SUMMARIES_PATH,
  JSON.stringify({ updatedAt: null, summaries: {} }, null, 2),
);

function restoreDataFiles() {
  fs.writeFileSync(CACHE_PATH, originalCache);
  fs.writeFileSync(SUMMARIES_PATH, originalSummaries);
}

function parseJson(filePath: string, label: string) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${String(error)}`);
  }
}

function queueKeys(): Set<string> {
  return new Set(readRelevanceReviewQueue().map((item) => item.key));
}

async function main() {
  const liveQueue = readRelevanceReviewQueue();
  assert(liveQueue.length >= 4, "need at least four review items to test bulk actions");
  const liveBlocklist = readBlocklist();
  for (const item of liveQueue) {
    assert(
      !isBlockedBook(item, liveBlocklist),
      `blocked book appeared in the review queue: ${item.name} / ${item.title}`,
    );
  }

  const leftover = liveQueue[0];
  const leftoverEntry = readDiscoverCacheUnfiltered().find(
    (entry) => summaryKey(entry) === leftover.key,
  );
  assert(leftoverEntry, "queue item should still be in the unfiltered cache");

  // Simulate a leftover cache row: the book is on the blocklist, but the
  // discover entry was not pruned. Public matching is ISBN or title.
  const cacheFile = parseJson(CACHE_PATH, "discover cache") as {
    entries: unknown[];
    blocklist: unknown[];
  };
  cacheFile.blocklist = [
    ...cacheFile.blocklist,
    blockedListingFromBook({
      itemId: leftoverEntry.itemId ?? null,
      isbn: leftoverEntry.isbn ?? null,
      title: leftoverEntry.title,
      slug: leftoverEntry.slug,
      name: leftoverEntry.name,
      url: leftoverEntry.url ?? null,
    }),
  ];
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cacheFile, null, 2));
  assert(
    readDiscoverCacheUnfiltered().some((entry) => summaryKey(entry) === leftover.key),
    "the leftover blocked book should still be stored in the unfiltered cache",
  );
  assert(
    !queueKeys().has(leftover.key),
    "a blocked book must never appear in the review queue",
  );
  restoreDataFiles();

  const queue = readRelevanceReviewQueue();
  const keepA = queue[0];
  const keepB = queue[1];
  const keepC = queue[2];
  const keepD = queue[3];
  const blockA = queue[4] ?? queue[0];
  const blockB = queue[5] ?? queue[1];
  assert(keepA && keepB && keepC && keepD, "queue items disappeared after restore");

  const keepPartial = keepReviewItems([
    keepA.key,
    keepB.key,
    "missing-review-key::missing-slug",
  ]);
  assert(
    keepPartial.succeeded.length === 2,
    "bulk Keep should record every selected book that is still reviewable",
  );
  assert(
    keepPartial.failed.some((item) => item.key === "missing-review-key::missing-slug"),
    "bulk Keep should report a missing key without dropping the successful Keeps",
  );
  const afterKeep = readAllSummaryRecords();
  assert(
    afterKeep[keepA.key]?.reviewDecision === "kept" &&
      afterKeep[keepB.key]?.reviewDecision === "kept",
    "bulk Keep should write the same kept decision as a single Keep",
  );
  assert(
    !queueKeys().has(keepA.key) && !queueKeys().has(keepB.key),
    "kept books should leave the review queue",
  );
  parseJson(SUMMARIES_PATH, "summary cache after partial Keep");

  const [firstKeep, secondKeep] = await Promise.all([
    Promise.resolve().then(() => keepReviewItems([keepC.key])),
    Promise.resolve().then(() => keepReviewItems([keepD.key])),
  ]);
  assert(firstKeep.succeeded.length === 1, "first concurrent Keep should succeed");
  assert(secondKeep.succeeded.length === 1, "second concurrent Keep should succeed");
  const afterConcurrentKeep = readAllSummaryRecords();
  assert(
    afterConcurrentKeep[keepA.key]?.reviewDecision === "kept" &&
      afterConcurrentKeep[keepB.key]?.reviewDecision === "kept" &&
      afterConcurrentKeep[keepC.key]?.reviewDecision === "kept" &&
      afterConcurrentKeep[keepD.key]?.reviewDecision === "kept",
    "overlapping Keep writes must not drop an earlier Keep",
  );
  parseJson(SUMMARIES_PATH, "summary cache after concurrent Keep");

  restoreDataFiles();
  const blockQueue = readRelevanceReviewQueue();
  const firstBlock = blockQueue.find((item) => item.key === blockA.key) ?? blockQueue[0];
  const secondBlock =
    blockQueue.find((item) => item.key === blockB.key && item.key !== firstBlock.key) ??
    blockQueue[1];
  assert(firstBlock && secondBlock, "need two queue items to test bulk Block");

  const blockPartial = blockReviewItems([
    firstBlock.key,
    secondBlock.key,
    "missing-review-key::missing-slug",
  ]);
  assert(
    blockPartial.succeeded.length === 2,
    "bulk Block should record every selected book that is still reviewable",
  );
  assert(
    blockPartial.failed.some((item) => item.key === "missing-review-key::missing-slug"),
    "bulk Block should report a missing key without dropping the successful Blocks",
  );
  const blocklist = readBlocklist();
  assert(
    isBlockedBook(firstBlock, blocklist) && isBlockedBook(secondBlock, blocklist),
    "bulk Block should record ISBN or title blocks the same way as a single Block",
  );
  assert(
    !queueKeys().has(firstBlock.key) && !queueKeys().has(secondBlock.key),
    "a blocked book must drop out of the review queue immediately",
  );
  parseJson(CACHE_PATH, "discover cache after partial Block");

  restoreDataFiles();
  const concurrentQueue = readRelevanceReviewQueue();
  const concurrentA = concurrentQueue[0];
  const concurrentB = concurrentQueue[1];
  assert(concurrentA && concurrentB, "need two queue items to test concurrent Block");
  const [firstBlockWrite, secondBlockWrite] = await Promise.all([
    Promise.resolve().then(() => blockReviewItems([concurrentA.key])),
    Promise.resolve().then(() => blockReviewItems([concurrentB.key])),
  ]);
  assert(firstBlockWrite.succeeded.length === 1, "first concurrent Block should succeed");
  assert(secondBlockWrite.succeeded.length === 1, "second concurrent Block should succeed");
  const afterConcurrentBlock = readBlocklist();
  assert(
    isBlockedBook(concurrentA, afterConcurrentBlock) &&
      isBlockedBook(concurrentB, afterConcurrentBlock),
    "overlapping Block writes must not drop an earlier blocklist entry",
  );
  assert(
    !queueKeys().has(concurrentA.key) && !queueKeys().has(concurrentB.key),
    "concurrent Blocks should both leave the review queue",
  );
  parseJson(CACHE_PATH, "discover cache after concurrent Block");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    restoreDataFiles();
    if (process.exitCode) return;
    console.log(
      "ok: bulk Keep and Block, partial failure, overlapping writes, and blocked books stay out of review",
    );
  });
