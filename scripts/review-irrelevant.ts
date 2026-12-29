import {
  addToBlocklist,
  deleteCacheEntry,
  titleKeyFor,
} from "../lib/discover";
import { keepSummaryReview } from "../lib/book-summary";
import {
  findReviewableEntry,
  readRelevanceReviewQueue,
} from "../lib/relevance-review";
import { ebayItemUrl } from "../lib/ebay-url";

function argValue(flag: string): string | null {
  const prefix = `${flag}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : null;
}

function printQueue() {
  const queue = readRelevanceReviewQueue();
  if (queue.length === 0) {
    console.log(
      "Review queue is empty. Generate summaries with npm run warm:summaries, then re-run this command.",
    );
    return queue;
  }

  console.log(
    `${queue.length} book${queue.length === 1 ? "" : "s"} flagged for review. Nothing is blocked until you choose Block.\n`,
  );
  for (const item of queue) {
    console.log(`[${item.relevance}] ${item.name}`);
    console.log(`  Title: ${item.title}`);
    if (item.isbn) console.log(`  ISBN: ${item.isbn}`);
    if (item.ebayHref) {
      console.log(
        `  View on eBay: ${item.ebayHref}${item.ebayExact ? "" : " (search fallback)"}`,
      );
    }
    if (item.summary) console.log(`  Summary: ${item.summary}`);
    console.log(`  Reason: ${item.relevanceReason}`);
    console.log(
      `  Keep:  npm run review:irrelevant -- --keep=${JSON.stringify(item.name)}`,
    );
    console.log(
      `  Block: npm run review:irrelevant -- --block=${JSON.stringify(item.name)}`,
    );
    console.log("");
  }
  return queue;
}

function keepNamed(name: string) {
  const entry = findReviewableEntry(name);
  if (!entry) {
    console.error(`No discover-cache entry named "${name}".`);
    process.exit(1);
  }
  const ok = keepSummaryReview(entry);
  if (!ok) {
    console.error(
      `No current relevance verdict for "${entry.name}". Run npm run warm:summaries before reviewing.`,
    );
    process.exit(1);
  }
  console.log(
    `Kept "${entry.title}" for ${entry.name}. It will leave the review queue and appear on the public site.`,
  );
}

function blockNamed(name: string) {
  const entry = findReviewableEntry(name);
  if (!entry) {
    console.error(`No discover-cache entry named "${name}".`);
    process.exit(1);
  }
  addToBlocklist({
    itemId: entry.itemId ?? null,
    isbn: entry.isbn ?? null,
    titleKey: titleKeyFor(entry.title),
    name: entry.name,
    title: entry.title,
    url: entry.url ?? ebayItemUrl(entry.itemId),
    blockedAt: new Date().toISOString(),
  });
  const removed = deleteCacheEntry(entry.name);
  console.log(
    `${removed ? "Blocked" : "Block-only"} "${entry.title}" for ${entry.name}.`,
  );
}

const keep = argValue("--keep");
const block = argValue("--block");

if (keep && block) {
  console.error("Pass either --keep or --block, not both.");
  process.exit(1);
}

if (keep) {
  keepNamed(keep);
} else if (block) {
  blockNamed(block);
} else {
  printQueue();
}
