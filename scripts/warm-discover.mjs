import fs from "node:fs";
import path from "node:path";
import { searchArchitectureBooks, fetchItemDetails } from "../lib/ebay.ts";
import { ARCHITECT_ENTRIES } from "../lib/architects.ts";
import {
  readDiscoverCache,
  writeDiscoverCache,
} from "../lib/discover.ts";
import { normalizeTitle, slugify } from "../lib/group.ts";
import { listingMatchesPublication } from "../lib/publication.ts";

const CONCURRENCY = 10;
const SKIP_EXISTING = process.argv.includes("--skip-existing") || !process.argv.includes("--refresh");

async function fetchSnapshot(entry) {
  try {
    const isPub = entry.category === "Publications";
    // For publications we fetch more and filter by publisher metadata, since
    // eBay's title search returns off-topic matches (e.g. "Pie Books" returning
    // pie cookbooks).
    const listings = await searchArchitectureBooks(entry.name, isPub ? 30 : 4);
    if (listings.length === 0) return null;

    let pick = null;
    let pickDetails = null;

    if (isPub) {
      // Fetch details for all candidates so we can filter by publisher.
      const details = await fetchItemDetails(listings.map((l) => l.itemId));
      const matching = listings.filter((l) => {
        const d = details.get(l.itemId);
        return listingMatchesPublication(entry.name, d?.publisher, d?.title ?? l.title);
      });
      pick = matching.find((l) => l.image) ?? matching[0];
      pickDetails = pick ? details.get(pick.itemId) ?? null : null;
    } else {
      pick = listings.find((l) => l.image) ?? listings[0];
      if (pick) {
        const details = await fetchItemDetails([pick.itemId]);
        pickDetails = details.get(pick.itemId) ?? null;
      }
    }

    if (!pick) return null;

    const title = pickDetails?.title ?? pick.title;
    return {
      name: entry.name,
      category: entry.category,
      title,
      author: pickDetails?.author ?? null,
      publisher: pickDetails?.publisher ?? null,
      year: pickDetails?.year ?? null,
      image: pick.image,
      isbn: pickDetails?.isbn ?? null,
      slug: slugify(normalizeTitle(title)),
      price: pick.price,
      currency: pick.currency,
    };
  } catch {
    return null;
  }
}

async function main() {
  const existing = readDiscoverCache();
  const haveNames = new Set(existing.map((e) => e.name.toLowerCase()));

  const todo = SKIP_EXISTING
    ? ARCHITECT_ENTRIES.filter((e) => !haveNames.has(e.name.toLowerCase()))
    : [...ARCHITECT_ENTRIES];

  console.log(
    `Cache size: ${existing.length} entries. Fetching ${todo.length} ${SKIP_EXISTING ? "new" : "total"} names (concurrency=${CONCURRENCY}).`,
  );
  if (!SKIP_EXISTING) console.log("Mode: --refresh (will overwrite existing entries)");

  const results = SKIP_EXISTING ? [...existing] : [];
  let done = 0;
  let added = 0;
  let missed = 0;

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const snapshots = await Promise.all(batch.map(fetchSnapshot));
    for (let j = 0; j < snapshots.length; j++) {
      const snap = snapshots[j];
      done++;
      if (snap) {
        results.push(snap);
        added++;
      } else {
        missed++;
      }
    }
    // Checkpoint every 50 to avoid losing progress on crash
    if (done % 50 === 0 || done === todo.length) {
      writeDiscoverCache(results);
      process.stdout.write(
        `  ${done}/${todo.length} processed · ${added} added · ${missed} missed · cache=${results.length}\n`,
      );
    }
  }

  writeDiscoverCache(results);
  console.log(`\nDone. Cache now holds ${results.length} entries.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
