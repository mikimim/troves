import { searchArchitectureBooks, fetchItemDetails } from "../lib/ebay.ts";
import { isbn10FromCore, isbn13FromCore } from "../lib/amazon.ts";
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
import {
  listingMatchesBook,
  sortListingsByPrice,
} from "../lib/listing-match.ts";
import {
  entryHasCompleteListings,
  listingItemHref,
} from "../lib/ebay-url.ts";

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
const REFRESH = process.argv.includes("--refresh");
const BACKFILL_LISTINGS_ONLY = process.argv.includes("--backfill-listings");
const SKIP_EXISTING =
  process.argv.includes("--skip-existing") || (!REFRESH && !BACKFILL_LISTINGS_ONLY);

function toCachedListing(listing) {
  const url = listingItemHref(listing);
  if (!listing.itemId || !url) return null;
  return {
    itemId: listing.itemId,
    title: listing.title,
    price: listing.price,
    currency: listing.currency,
    image: listing.image ?? null,
    url,
    condition: listing.condition ?? null,
    seller: listing.seller ?? null,
  };
}

function uniqueListings(listings) {
  const byId = new Map();
  for (const listing of listings) {
    const cached = toCachedListing(listing);
    if (!cached) continue;
    if (!byId.has(cached.itemId)) byId.set(cached.itemId, cached);
  }
  return sortListingsByPrice([...byId.values()]);
}

async function searchCopiesForBook(book) {
  const trusted = [];
  const keyword = [];
  const isbn10 = isbn10FromCore(book.isbn);
  const isbn13 = isbn13FromCore(book.isbn);

  if (isbn10) {
    try {
      trusted.push(...(await searchArchitectureBooks(book.title, 50, isbn10)));
    } catch {
      // Fall through to ISBN-13 / keyword search.
    }
  }
  if (trusted.length === 0 && isbn13) {
    try {
      trusted.push(...(await searchArchitectureBooks(book.title, 50, isbn13)));
    } catch {
      // Fall through to keyword search.
    }
  }

  const query = [book.title, book.author].filter(Boolean).join(" ").trim();
  if (query) {
    try {
      keyword.push(...(await searchArchitectureBooks(query, 50)));
    } catch (err) {
      if (trusted.length === 0) throw err;
    }
  }

  return [
    ...trusted,
    ...keyword.filter((listing) => listingMatchesBook(listing, book)),
  ];
}

async function collectListingsForBook(
  book,
  seedListings,
  blockedItemIds,
  blockedTitleKeys,
) {
  const seeded = (seedListings ?? []).filter(
    (listing) => !isBlocked(listing, blockedItemIds, blockedTitleKeys),
  );
  let copies = [];
  try {
    copies = await searchCopiesForBook(book);
  } catch {
    copies = [];
  }
  const eligible = copies.filter(
    (listing) => !isBlocked(listing, blockedItemIds, blockedTitleKeys),
  );
  return uniqueListings([...seeded, ...eligible]);
}

function seedListingsForPick(pick, eligible) {
  return eligible.filter(
    (listing) =>
      listing.itemId === pick.itemId || listingMatchesBook(listing, pick),
  );
}

function withListings(snap, listings) {
  const cheapest = listings[0] ?? null;
  const representative =
    listings.find((listing) => listing.itemId === snap.itemId) ?? cheapest;
  return {
    ...snap,
    price: cheapest?.price ?? snap.price,
    currency: cheapest?.currency ?? snap.currency,
    itemId: representative?.itemId ?? snap.itemId ?? null,
    url: representative?.url ?? snap.url ?? null,
    listings,
  };
}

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
    // pie cookbooks). Fetch a wide page so copies of the chosen book can be
    // kept instead of collapsing to a single representative listing.
    listings = await searchArchitectureBooks(entry.name, isPub ? 100 : 50);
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
        return listingMatchesPublication(entry.name, d?.publisher, d?.title ?? l.title);
      });
      pick = matching.find((l) => l.image) ?? matching[0];
      pickDetails = pick ? details.get(pick.itemId) ?? null : null;
    } else {
      // Walk candidates in image-preferred order, fetching details one-by-one.
      // Skip any whose ISBN matches a blocked entry. Stops at the first pick
      // that passes, so extra Item API calls are paid only when a block hits.
      const ordered = [
        ...eligible.filter((l) => l.image),
        ...eligible.filter((l) => !l.image),
      ];
      for (const candidate of ordered) {
        const details = await fetchItemDetails([candidate.itemId]);
        const d = details.get(candidate.itemId) ?? null;
        if (d?.isbn && blockedIsbns.has(d.isbn)) continue;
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
  const snap = {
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
    url: listingItemHref(pick) ?? pick.url,
  };

  const bookListings = await collectListingsForBook(
    {
      itemId: pick.itemId,
      title: snap.title,
      author: snap.author,
      image: snap.image,
      isbn: snap.isbn,
    },
    seedListingsForPick(pick, eligible),
    blockedItemIds,
    blockedTitleKeys,
  );

  return {
    status: "ok",
    snap: withListings(snap, bookListings.length > 0 ? bookListings : uniqueListings([pick])),
  };
}

async function backfillEntryListings(
  entry,
  blockedItemIds,
  blockedTitleKeys,
) {
  if (entryHasCompleteListings(entry) && entry.itemId && listingItemHref(entry)) {
    return { status: "skip", entry };
  }

  try {
    const listings = await collectListingsForBook(
      {
        itemId: entry.itemId ?? null,
        title: entry.title,
        author: entry.author,
        image: entry.image,
        isbn: entry.isbn,
      },
      entry.listings ?? [],
      blockedItemIds,
      blockedTitleKeys,
    );
    if (listings.length === 0) {
      const synthesized = uniqueListings([
        {
          itemId: entry.itemId,
          title: entry.title,
          price: entry.price,
          currency: entry.currency,
          image: entry.image,
          url: entry.url,
          condition: null,
          seller: null,
        },
      ]);
      if (synthesized.length === 0) return { status: "empty", entry };
      return { status: "ok", entry: withListings(entry, synthesized) };
    }
    return { status: "ok", entry: withListings(entry, listings) };
  } catch {
    return { status: "error", entry };
  }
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

  const todo = BACKFILL_LISTINGS_ONLY
    ? []
    : SKIP_EXISTING
      ? ARCHITECT_ENTRIES.filter(
          (e) =>
            !haveNames.has(e.name.toLowerCase()) &&
            !freshNoResultNames.has(e.name.toLowerCase()),
        )
      : [...ARCHITECT_ENTRIES];

  const backfillTodo =
    REFRESH
      ? []
      : existing.filter((entry) => !entryHasCompleteListings(entry));

  console.log(
    `Cache: ${existing.length} entries, ${existingNoResults.length} no-result markers (${freshNoResultNames.size} fresh), ${blocklist.length} blocked listings.`,
  );
  console.log(
    `Fetching ${todo.length} ${SKIP_EXISTING ? "new" : "total"} names (concurrency=${CONCURRENCY}).`,
  );
  if (backfillTodo.length > 0) {
    console.log(
      `Backfilling seller listings for ${backfillTodo.length} existing cache entries.`,
    );
  }
  if (REFRESH) console.log("Mode: --refresh (will overwrite existing entries)");
  if (BACKFILL_LISTINGS_ONLY) {
    console.log("Mode: --backfill-listings (existing books only, no new issue)");
  }

  const resultsByName = new Map(
    (REFRESH ? [] : existing).map((entry) => [entry.name.toLowerCase(), entry]),
  );
  // On --refresh we start noResults fresh; on skip-existing we keep the stale
  // ones (they become eligible again after TTL elapses) and layer new markers
  // from this run on top.
  const nowIso = new Date().toISOString();
  const noResultsByName = new Map(
    (REFRESH ? [] : existingNoResults).map((m) => [m.name.toLowerCase(), m]),
  );
  let done = 0;
  let added = 0;
  let empty = 0;
  let errored = 0;
  let backfilled = 0;

  const persist = () => {
    writeDiscoverCache([...resultsByName.values()], [...noResultsByName.values()]);
  };

  for (let i = 0; i < backfillTodo.length; i += CONCURRENCY) {
    const batch = backfillTodo.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      batch.map((entry) =>
        backfillEntryListings(entry, blockedItemIds, blockedTitleKeys),
      ),
    );
    for (const outcome of outcomes) {
      done++;
      if (outcome.status === "ok") {
        resultsByName.set(outcome.entry.name.toLowerCase(), outcome.entry);
        backfilled++;
      } else if (outcome.status === "error") {
        errored++;
      }
    }
    if (done % 50 === 0 || done === backfillTodo.length) {
      persist();
      process.stdout.write(
        `  backfill ${Math.min(done, backfillTodo.length)}/${backfillTodo.length} · ${backfilled} updated · ${errored} error\n`,
      );
    }
  }

  done = 0;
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
        resultsByName.set(outcome.snap.name.toLowerCase(), outcome.snap);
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
      persist();
      process.stdout.write(
        `  ${done}/${todo.length} processed · ${added} added · ${empty} empty · ${errored} error · cache=${resultsByName.size}\n`,
      );
    }
  }

  const results = [...resultsByName.values()];

  if (BACKFILL_LISTINGS_ONLY) {
    persist();
    console.log(
      `\nDone. Backfilled listings on ${backfilled} entries. Cache holds ${results.length} entries.`,
    );
    if (errored > 0) {
      console.log(
        `Note: ${errored} names errored (likely rate-limited) — they will be retried on the next run.`,
      );
    }
    return;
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
    `\nDone. Cache holds ${results.length} entries and ${noResultsByName.size} no-result markers. Published as Vol. ${nextPublication.volume}. Backfilled listings on ${backfilled} existing entries.`,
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
