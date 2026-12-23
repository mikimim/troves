import { filterBlockedBooks } from "../lib/blocked.ts";
import {
  pruneBlockedFromDiscoverCache,
  readBlocklist,
  readDiscoverCacheUnfiltered,
} from "../lib/discover.ts";
import {
  cachedSummaryHasRelevance,
  ensureBookSummary,
  pruneBlockedSummaries,
  readCachedSummary,
  readSummaryCacheStats,
  summaryKey,
} from "../lib/book-summary.ts";
import { readRelevanceReviewQueue } from "../lib/relevance-review.ts";

const CONCURRENCY = 4;
const REFRESH = process.argv.includes("--refresh");
const limitFlag = process.argv.find((arg) => arg.startsWith("--limit="));
const LIMIT = limitFlag ? Number.parseInt(limitFlag.slice("--limit=".length), 10) : null;

async function main() {
  if (!process.env.XAI_API_KEY) {
    console.error(
      "XAI_API_KEY is missing. Summaries cannot be generated until the key is set.",
    );
    process.exit(1);
  }

  const pruned = pruneBlockedFromDiscoverCache();
  const blocklist = readBlocklist();
  // Keep held-for-review books in the warmup set so their summaries stay
  // current, while still skipping anything on the blocklist.
  const entries = filterBlockedBooks(readDiscoverCacheUnfiltered(), blocklist);
  pruneBlockedSummaries(entries.map((entry) => summaryKey(entry)));
  if (pruned.removed.length > 0) {
    console.log(
      `Pruned ${pruned.removed.length} blocked book(s) before warming summaries.`,
    );
  }
  const todo = [];
  let skipped = 0;

  for (const entry of entries) {
    if (
      !REFRESH &&
      readCachedSummary(entry) &&
      cachedSummaryHasRelevance(entry)
    ) {
      skipped++;
      continue;
    }
    todo.push(entry);
    if (LIMIT && todo.length >= LIMIT) break;
  }

  const before = readSummaryCacheStats();
  console.log(
    `Summaries cache: ${before.count} stored. ${skipped} already current. Generating ${todo.length}${REFRESH ? " (refresh)" : ""}.`,
  );

  let done = 0;
  let added = 0;
  let failed = 0;

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      batch.map(async (entry) => {
        const text = await ensureBookSummary(entry, { requireRelevance: true });
        return { entry, text };
      }),
    );
    for (const outcome of outcomes) {
      done++;
      if (outcome.text) added++;
      else failed++;
    }
    process.stdout.write(
      `  ${done}/${todo.length} processed · ${added} written · ${failed} failed\n`,
    );
  }

  const after = readSummaryCacheStats();
  const flagged = readRelevanceReviewQueue();
  console.log(
    `\nDone. Cache holds ${after.count} summaries. ${added} generated this run, ${failed} failed, ${skipped} reused.`,
  );
  console.log(
    `Review queue: ${flagged.length} irrelevant or uncertain book${flagged.length === 1 ? "" : "s"}. Run npm run review:irrelevant to inspect them.`,
  );
  if (failed > 0) {
    console.log("Failed titles will be retried on the next run.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
