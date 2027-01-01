import { filterBlockedBooks } from "../lib/blocked.ts";
import {
  pruneBlockedFromDiscoverCache,
  readBlocklist,
  readDiscoverCacheUnfiltered,
} from "../lib/discover.ts";
import {
  cachedRelevanceIsCurrent,
  cachedSummaryHasRelevance,
  ensureBookRelevance,
  ensureBookSummary,
  pruneBlockedSummaries,
  readCachedRelevance,
  readCachedSummary,
  readCachedSummaryRecord,
  readSummaryCacheStats,
  relevanceNeedsRedo,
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
  let redo = 0;

  for (const entry of entries) {
    const hasSummary = Boolean(readCachedSummary(entry));
    const hasCurrentRelevance = cachedRelevanceIsCurrent(entry);
    const needsRedo = relevanceNeedsRedo(readCachedSummaryRecord(entry));
    // Reuse current summaries. Redo first-branch title/listing verdicts once.
    // Still retry books that have a verdict but no grounded note.
    if (!REFRESH && hasSummary && hasCurrentRelevance) {
      skipped++;
      continue;
    }
    if (needsRedo) redo++;
    todo.push(entry);
    if (LIMIT && todo.length >= LIMIT) break;
  }

  const before = readSummaryCacheStats();
  console.log(
    `Summaries cache: ${before.count} stored. ${skipped} already current. Processing ${todo.length}${REFRESH ? " (refresh)" : ""}${redo ? `, including ${redo} title/listing verdict redo${redo === 1 ? "" : "s"}` : ""}.`,
  );

  let done = 0;
  let summariesWritten = 0;
  let relevanceWritten = 0;
  let failed = 0;

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      batch.map(async (entry) => {
        const hadSummary = Boolean(readCachedSummary(entry));
        const hadCurrentRelevance = cachedRelevanceIsCurrent(entry);
        if (REFRESH || !hadSummary) {
          await ensureBookSummary(entry, { requireRelevance: true });
        } else if (!hadCurrentRelevance) {
          await ensureBookRelevance(entry);
        }
        return {
          entry,
          hadSummary,
          hadCurrentRelevance,
          summary: readCachedSummary(entry),
          relevance: readCachedRelevance(entry),
          current: cachedRelevanceIsCurrent(entry),
        };
      }),
    );
    for (const outcome of outcomes) {
      done++;
      if (outcome.summary && !outcome.hadSummary) summariesWritten++;
      if (outcome.current && !outcome.hadCurrentRelevance) relevanceWritten++;
      if (!outcome.current) failed++;
    }
    process.stdout.write(
      `  ${done}/${todo.length} processed · ${summariesWritten} summaries · ${relevanceWritten} verdicts · ${failed} pending\n`,
    );
  }

  const after = readSummaryCacheStats();
  const flagged = readRelevanceReviewQueue();
  const stillUnclassified = entries.filter(
    (entry) => !cachedSummaryHasRelevance(entry),
  );
  const stillPendingRedo = entries.filter((entry) =>
    relevanceNeedsRedo(readCachedSummaryRecord(entry)),
  );
  console.log(
    `\nDone. Cache holds ${after.count} records. ${summariesWritten} summaries generated this run, ${relevanceWritten} relevance verdicts written, ${failed} pending this run, ${skipped} reused.`,
  );
  console.log(
    `Review queue: ${flagged.length} irrelevant or uncertain book${flagged.length === 1 ? "" : "s"}. Run npm run review:irrelevant to inspect them.`,
  );
  if (stillUnclassified.length > 0) {
    console.log(
      `${stillUnclassified.length} book${stillUnclassified.length === 1 ? "" : "s"} still have no current relevance verdict. They stay public until a later run classifies them, then retry automatically.`,
    );
    for (const entry of stillUnclassified) {
      console.log(`  unclassified: ${entry.name} — ${entry.title}`);
    }
  }
  if (stillPendingRedo.length > 0) {
    console.log(
      `${stillPendingRedo.length} book${stillPendingRedo.length === 1 ? "" : "s"} still need the one-time title/listing verdict redo. Held books stay hidden until that redo succeeds.`,
    );
    for (const entry of stillPendingRedo) {
      console.log(`  pending redo: ${entry.name} — ${entry.title}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
