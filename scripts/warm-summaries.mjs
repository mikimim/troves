import { readDiscoverCache } from "../lib/discover.ts";
import {
  ensureBookSummary,
  readCachedSummary,
  readSummaryCacheStats,
} from "../lib/book-summary.ts";

const CONCURRENCY = 4;
const REFRESH = process.argv.includes("--refresh");
const limitFlag = process.argv.find((arg) => arg.startsWith("--limit="));
const LIMIT = limitFlag ? Number.parseInt(limitFlag.slice("--limit=".length), 10) : null;

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      "ANTHROPIC_API_KEY is missing. Summaries cannot be generated until the key is set.",
    );
    process.exit(1);
  }

  const entries = readDiscoverCache();
  const todo = [];
  let skipped = 0;

  for (const entry of entries) {
    if (!REFRESH && readCachedSummary(entry)) {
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
        const text = await ensureBookSummary(entry);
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
  console.log(
    `\nDone. Cache holds ${after.count} summaries. ${added} generated this run, ${failed} failed, ${skipped} reused.`,
  );
  if (failed > 0) {
    console.log("Failed titles will be retried on the next run.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
