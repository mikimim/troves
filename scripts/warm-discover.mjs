import { searchArchitectureBooks, fetchItemDetails } from "../lib/ebay.ts";
import { ARCHITECT_ENTRIES } from "../lib/architects.ts";
import {
  NO_RESULT_TTL_MS,
  readBlocklist,
  readDiscoverCache,
  readNoResults,
  readPublication,
  writeDiscoverCache,
} from "../lib/discover.ts";
import { normalizeTitle, slugify } from "../lib/group.ts";
import { listingMatchesPublication } from "../lib/publication.ts";

// Pre-filter check using only data available from the search result
// (itemId + title). ISBN is checked separately after fetchItemDetails,
// since eBay's search payload doesn't include it.
function isBlocked(listing, blockedItemIds, blockedTitleKeys) {
  if (listing.itemId && blockedItemIds.has(listing.itemId)) return true;
  const key = normalizeTitle(listing.title);
  if (key && blockedTitleKeys.has(key)) return true;
  return false;
}

const CONCURRENCY = 10;
const SKIP_EXISTING = process.argv.includes("--skip-existing") || !process.argv.includes("--refresh");

// Returns one of:
//   { status: "ok", snap }       — write to cache
//   { status: "empty" }          — search ran, nothing usable → mark no-result
//   { status: "error" }          — fetch threw (likely 429) → leave untouched
async function fetchSnapshot(
  entry,
  blockedItemIds,
  blockedIsbns,
  blockedTitleKeys,
) {
  const isPub = entry.category === "Publications";
  let listings;
  try {
    // For publications we fetch more and filter by publisher metadata, since
    // eBay's title search returns off-topic matches (e.g. "Pie Books" returning
    // pie cookbooks).
    listings = await searchArchitectureBooks(entry.name, isPub ? 30 : 4);
  } catch {
    return { status: "error" };
  }
  if (listings.length === 0) return { status: "empty" };

  // Drop candidates blocked by itemId or search-result titleKey. ISBN is
  // checked later, once per-listing details are available.
  const eligible = listings.filter(
    (l) => !isBlocked(l, blockedItemIds, blockedTitleKeys),
  );
  if (eligible.length === 0) return { status: "empty" };

  let pick = null;
  let pickDetails = null;

  try {
    if (isPub) {
      const details = await fetchItemDetails(eligible.map((l) => l.itemId));
      const matching = eligible.filter((l) => {
        const d = details.get(l.itemId);
        if (d?.isbn && blockedIsbns.has(d.isbn)) return false;
        // Also re-check titleKey against the details title: the pre-filter
        // only saw the (noisier) search-result title, but the cache stores
        // the (shorter) details title. Match either.
        const detailKey = normalizeTitle(d?.title ?? l.title);
        if (detailKey && blockedTitleKeys.has(detailKey)) return false;
        return listingMatchesPublication(entry.name, d?.publisher, d?.title ?? l.title);
      });
      pick = matching.find((l) => l.image) ?? matching[0];
      pickDetails = pick ? details.get(pick.itemId) ?? null : null;
    } else {
      // Walk candidates in image-preferred order, fetching details one-by-one.
      // Skip any whose ISBN or details-title matches the blocklist. Stops at
      // the first pick that passes, so extra Item API calls are paid only
      // when a block hits.
      const ordered = [
        ...eligible.filter((l) => l.image),
        ...eligible.filter((l) => !l.image),
      ];
      for (const candidate of ordered) {
        const details = await fetchItemDetails([candidate.itemId]);
        const d = details.get(candidate.itemId) ?? null;
        if (d?.isbn && blockedIsbns.has(d.isbn)) continue;
        const detailKey = normalizeTitle(d?.title ?? candidate.title);
        if (detailKey && blockedTitleKeys.has(detailKey)) continue;
        pick = candidate;
        pickDetails = d;
        break;
      }
    }
  } catch {
    return { status: "error" };
  }

  if (!pick) return { status: "empty" };

  const title = pickDetails?.title ?? pick.title;
  return {
    status: "ok",
    snap: {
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
      itemId: pick.itemId,
      url: pick.url,
    },
  };
}

async function main() {
  const existing = readDiscoverCache();
  const existingNoResults = readNoResults();
  const blocklist = readBlocklist();
  const blockedItemIds = new Set(
    blocklist.map((b) => b.itemId).filter(Boolean),
  );
  const blockedIsbns = new Set(
    blocklist.map((b) => b.isbn).filter(Boolean),
  );
  const blockedTitleKeys = new Set(
    blocklist.map((b) => b.titleKey).filter(Boolean),
  );
  const haveNames = new Set(existing.map((e) => e.name.toLowerCase()));

  const now = Date.now();
  const freshNoResultNames = new Set(
    existingNoResults
      .filter((m) => {
        const age = now - Date.parse(m.lastTried);
        return Number.isFinite(age) && age < NO_RESULT_TTL_MS;
      })
      .map((m) => m.name.toLowerCase()),
  );

  const todo = SKIP_EXISTING
    ? ARCHITECT_ENTRIES.filter(
        (e) =>
          !haveNames.has(e.name.toLowerCase()) &&
          !freshNoResultNames.has(e.name.toLowerCase()),
      )
    : [...ARCHITECT_ENTRIES];

  console.log(
    `Cache: ${existing.length} entries, ${existingNoResults.length} no-result markers (${freshNoResultNames.size} fresh), ${blocklist.length} blocked listings.`,
  );
  console.log(
    `Fetching ${todo.length} ${SKIP_EXISTING ? "new" : "total"} names (concurrency=${CONCURRENCY}).`,
  );
  if (!SKIP_EXISTING) console.log("Mode: --refresh (will overwrite existing entries)");

  const results = SKIP_EXISTING ? [...existing] : [];
  // On --refresh we start noResults fresh; on skip-existing we keep the stale
  // ones (they become eligible again after TTL elapses) and layer new markers
  // from this run on top.
  const nowIso = new Date().toISOString();
  const noResultsByName = new Map(
    (SKIP_EXISTING ? existingNoResults : []).map((m) => [m.name.toLowerCase(), m]),
  );
  let done = 0;
  let added = 0;
  let empty = 0;
  let errored = 0;

  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      batch.map((e) =>
        fetchSnapshot(e, blockedItemIds, blockedIsbns, blockedTitleKeys),
      ),
    );
    for (let j = 0; j < outcomes.length; j++) {
      const outcome = outcomes[j];
      const entry = batch[j];
      done++;
      if (outcome.status === "ok") {
        results.push(outcome.snap);
        added++;
        // If this name was previously marked no-result, clear the marker now
        // that it's producing listings.
        noResultsByName.delete(entry.name.toLowerCase());
      } else if (outcome.status === "empty") {
        empty++;
        noResultsByName.set(entry.name.toLowerCase(), {
          name: entry.name,
          category: entry.category,
          noResult: true,
          lastTried: nowIso,
        });
      } else {
        // "error" — likely a 429 or transient network issue. Leave the name
        // alone so the next run retries it.
        errored++;
      }
    }
    // Checkpoint every 50 to avoid losing progress on crash
    if (done % 50 === 0 || done === todo.length) {
      writeDiscoverCache(results, [...noResultsByName.values()]);
      process.stdout.write(
        `  ${done}/${todo.length} processed · ${added} added · ${empty} empty · ${errored} error · cache=${results.length}\n`,
      );
    }
  }

  // Bump the publication: a warmup run = a new issue. Checkpoint writes
  // above left publication unchanged (no third arg); only this final write
  // advances the volume.
  const prev = readPublication();
  const nextPublication = {
    volume: prev.volume + 1,
    publishedAt: new Date().toISOString(),
  };
  writeDiscoverCache(results, [...noResultsByName.values()], nextPublication);
  console.log(
    `\nDone. Cache holds ${results.length} entries and ${noResultsByName.size} no-result markers. Published as Vol. ${nextPublication.volume}.`,
  );
  if (errored > 0) {
    console.log(
      `Note: ${errored} names errored (likely rate-limited) — they will be retried on the next run.`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
