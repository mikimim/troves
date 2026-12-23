import {
  searchArchitectureBooks,
  fetchItemDetails,
  getEbayBrowseCallCount,
} from "../lib/ebay.ts";
import { isbn10FromCore, isbn13FromCore } from "../lib/amazon.ts";
import { ARCHITECT_ENTRIES } from "../lib/architects.ts";
import { filterBlockedBooks, isBlockedBook } from "../lib/blocked.ts";
import {
  NO_RESULT_TTL_MS,
  pruneBlockedFromDiscoverCache,
  readBlocklist,
  readDiscoverCacheUnfiltered,
  readNoResults,
  readPublication,
  writeDiscoverCache,
} from "../lib/discover.ts";
import { pruneBlockedSummaries, summaryKey } from "../lib/book-summary.ts";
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

function listingCandidate(listing, details, name) {
  return {
    itemId: listing.itemId ?? details?.itemId ?? null,
    isbn: details?.isbn ?? listing.isbn ?? null,
    title: details?.title ?? listing.title,
    titles: [listing.title, details?.title],
    name,
  };
}

function listingIsBlocked(listing, details, name, blocklist) {
  return isBlockedBook(listingCandidate(listing, details, name), blocklist);
}

function readFlagValue(name) {
  const prefixed = process.argv.find((arg) => arg.startsWith(`${name}=`));
  if (prefixed) return prefixed.slice(name.length + 1);
  const idx = process.argv.indexOf(name);
  if (idx >= 0) return process.argv[idx + 1] ?? null;
  return null;
}

const CONCURRENCY = 10;
const REFRESH = process.argv.includes("--refresh");
const BACKFILL_LISTINGS_ONLY = process.argv.includes("--backfill-listings");
const SKIP_EXISTING =
  process.argv.includes("--skip-existing") || (!REFRESH && !BACKFILL_LISTINGS_ONLY);
const LIMIT_RAW = readFlagValue("--limit");
const LIMIT = LIMIT_RAW == null ? null : Number.parseInt(LIMIT_RAW, 10);
if (LIMIT_RAW != null && (!Number.isFinite(LIMIT) || LIMIT <= 0)) {
  console.error(`Invalid --limit value: ${LIMIT_RAW}`);
  process.exit(1);
}

// One Browse search can return up to 200 summaries. A wider page lets a
// full refresh keep sibling copies of the chosen book without a second
// search per title.
const SEARCH_LIMIT = 200;
const MAX_DETAIL_LOOKUPS = 8;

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

function takeLimit(items) {
  return LIMIT == null ? items : items.slice(0, LIMIT);
}

// Find more seller copies of one book with as few Browse searches as
// possible: ISBN-10, then ISBN-13 only if ISBN-10 found nothing, then a
// title keyword search only when no ISBN copies were found.
async function searchCopiesForBook(book) {
  const isbn10 = isbn10FromCore(book.isbn);
  const isbn13 = isbn13FromCore(book.isbn);

  if (isbn10) {
    try {
      const found = await searchArchitectureBooks("", SEARCH_LIMIT, isbn10);
      if (found.length > 0) return found;
    } catch {
      // Fall through to ISBN-13 / keyword search.
    }
  }
  if (isbn13) {
    try {
      const found = await searchArchitectureBooks("", SEARCH_LIMIT, isbn13);
      if (found.length > 0) return found;
    } catch {
      // Fall through to keyword search.
    }
  }

  const query = [book.title, book.author].filter(Boolean).join(" ").trim();
  if (!query) return [];
  const keyword = await searchArchitectureBooks(query, SEARCH_LIMIT);
  return keyword.filter((listing) => listingMatchesBook(listing, book));
}

async function collectListingsForBook(
  book,
  seedListings,
  blocklist,
  { followUp },
) {
  const seeded = (seedListings ?? []).filter(
    (listing) => !listingIsBlocked(listing, null, book.name, blocklist),
  );
  if (!followUp) return uniqueListings(seeded);

  let copies = [];
  try {
    copies = await searchCopiesForBook(book);
  } catch {
    copies = [];
  }
  const eligible = copies.filter(
    (listing) => !listingIsBlocked(listing, null, book.name, blocklist),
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

function detailsFromCache(existing, pick) {
  if (!existing) return null;
  if (existing.itemId && existing.itemId === pick.itemId) {
    return {
      isbn: existing.isbn ?? null,
      title: existing.title ?? null,
      author: existing.author ?? null,
      publisher: existing.publisher ?? null,
      year: existing.year ?? null,
      format: null,
    };
  }
  return null;
}

// Returns one of:
//   { status: "ok", snap }       — write to cache
//   { status: "empty" }          — search ran, nothing usable → mark no-result
//   { status: "error" }          — fetch threw (likely 429) → leave untouched
async function fetchSnapshot(entry, blocklist, existingEntry) {
  const isPub = entry.category === "Publications";
  let listings;
  try {
    // For publications we fetch more and filter by publisher metadata, since
    // eBay's title search returns off-topic matches (e.g. "Pie Books" returning
    // pie cookbooks). One wide page also captures sibling copies of the pick.
    listings = await searchArchitectureBooks(entry.name, SEARCH_LIMIT);
  } catch {
    return { status: "error" };
  }
  if (listings.length === 0) return { status: "empty" };

  // Drop candidates blocked by itemId, ISBN, or normalized title before
  // paying for item-detail lookups.
  const eligible = listings.filter(
    (listing) => !listingIsBlocked(listing, null, entry.name, blocklist),
  );
  if (eligible.length === 0) return { status: "empty" };

  let pick = null;
  let pickDetails = null;

  try {
    // Walk candidates in image-preferred order and fetch details only until
    // one usable pick is found. Publications used to fetch details for every
    // search hit, which blew the daily Browse quota on a full refresh.
    const ordered = [
      ...eligible.filter((l) => l.image),
      ...eligible.filter((l) => !l.image),
    ];
    let lookups = 0;
    for (const candidate of ordered) {
      const cachedDetails = detailsFromCache(existingEntry, candidate);
      let d = cachedDetails;
      if (!d) {
        if (lookups >= MAX_DETAIL_LOOKUPS) break;
        const details = await fetchItemDetails([candidate.itemId]);
        lookups++;
        d = details.get(candidate.itemId) ?? null;
      }
      if (listingIsBlocked(candidate, d, entry.name, blocklist)) continue;
      if (
        isPub &&
        !listingMatchesPublication(entry.name, d?.publisher, d?.title ?? candidate.title)
      ) {
        continue;
      }
      pick = candidate;
      pickDetails = d;
      break;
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
    author: pickDetails?.author ?? existingEntry?.author ?? null,
    publisher: pickDetails?.publisher ?? existingEntry?.publisher ?? null,
    year: pickDetails?.year ?? existingEntry?.year ?? null,
    image: pick.image,
    isbn: pickDetails?.isbn ?? existingEntry?.isbn ?? null,
    slug: slugify(normalizeTitle(title)),
    price: pick.price,
    currency: pick.currency,
    itemId: pick.itemId,
    url: listingItemHref(pick) ?? pick.url,
  };

  // Full refresh stays at ~1 search + 1 item-detail call per name by reusing
  // matching copies from the initial search page. Extra ISBN/title searches
  // are reserved for listings backfill, where there is no name-search page.
  const bookListings = await collectListingsForBook(
    {
      name: entry.name,
      itemId: pick.itemId,
      title: snap.title,
      author: snap.author,
      image: snap.image,
      isbn: snap.isbn,
    },
    seedListingsForPick(pick, eligible),
    blocklist,
    { followUp: false },
  );

  const withCopies = withListings(
    snap,
    bookListings.length > 0 ? bookListings : uniqueListings([pick]),
  );
  if (isBlockedBook(withCopies, blocklist)) return { status: "empty" };
  return { status: "ok", snap: withCopies };
}

async function backfillEntryListings(entry, blocklist) {
  if (isBlockedBook(entry, blocklist)) {
    return { status: "skip", entry };
  }
  if (entryHasCompleteListings(entry) && entry.itemId && listingItemHref(entry)) {
    return { status: "skip", entry };
  }

  try {
    const listings = await collectListingsForBook(
      {
        name: entry.name,
        itemId: entry.itemId ?? null,
        title: entry.title,
        author: entry.author,
        image: entry.image,
        isbn: entry.isbn,
      },
      entry.listings ?? [],
      blocklist,
      { followUp: true },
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
      ]).filter((listing) => !listingIsBlocked(listing, null, entry.name, blocklist));
      if (synthesized.length === 0) return { status: "empty", entry };
      return { status: "ok", entry: withListings(entry, synthesized) };
    }
    return { status: "ok", entry: withListings(entry, listings) };
  } catch {
    return { status: "error", entry };
  }
}

async function main() {
  const pruned = pruneBlockedFromDiscoverCache();
  if (pruned.removed.length > 0) {
    pruneBlockedSummaries(
      readDiscoverCacheUnfiltered().map((entry) => summaryKey(entry)),
    );
    console.log(
      `Pruned ${pruned.removed.length} blocked book(s) from the discover cache.`,
    );
  }

  const blocklist = readBlocklist();
  const existing = filterBlockedBooks(
    readDiscoverCacheUnfiltered(),
    blocklist,
  );
  const existingByName = new Map(
    existing.map((entry) => [entry.name.toLowerCase(), entry]),
  );
  const existingNoResults = readNoResults();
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

  const todoAll = BACKFILL_LISTINGS_ONLY
    ? []
    : SKIP_EXISTING
      ? ARCHITECT_ENTRIES.filter(
          (e) =>
            !haveNames.has(e.name.toLowerCase()) &&
            !freshNoResultNames.has(e.name.toLowerCase()),
        )
      : [...ARCHITECT_ENTRIES];
  const todo = takeLimit(todoAll);

  const backfillAll =
    REFRESH
      ? []
      : existing.filter((entry) => !entryHasCompleteListings(entry));
  const backfillTodo = takeLimit(backfillAll);
  const partialRun = LIMIT != null;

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
  if (partialRun) {
    console.log(`Mode: --limit=${LIMIT} (partial run, cache remainder kept, no new issue)`);
  }

  // Keep existing rows until each name is resolved so a 429 mid-refresh
  // does not wipe the catalogue. Successful picks overwrite; empty names
  // are removed only after a full refresh finishes.
  const resultsByName = new Map(
    existing.map((entry) => [entry.name.toLowerCase(), entry]),
  );

  // On a full --refresh we start noResults fresh; on skip-existing or a
  // limited run we keep the stale ones and layer new markers on top.
  const nowIso = new Date().toISOString();
  const noResultsByName = new Map(
    (REFRESH && !partialRun ? [] : existingNoResults).map((m) => [
      m.name.toLowerCase(),
      m,
    ]),
  );
  let done = 0;
  let added = 0;
  let empty = 0;
  let errored = 0;
  let backfilled = 0;

  const persist = () => {
    writeDiscoverCache(
      filterBlockedBooks([...resultsByName.values()], readBlocklist()),
      [...noResultsByName.values()],
    );
  };

  for (let i = 0; i < backfillTodo.length; i += CONCURRENCY) {
    const batch = backfillTodo.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      batch.map((entry) => backfillEntryListings(entry, blocklist)),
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
        `  backfill ${Math.min(done, backfillTodo.length)}/${backfillTodo.length} · ${backfilled} updated · ${errored} error · browseCalls=${getEbayBrowseCallCount()}\n`,
      );
    }
  }

  done = 0;
  for (let i = 0; i < todo.length; i += CONCURRENCY) {
    const batch = todo.slice(i, i + CONCURRENCY);
    const outcomes = await Promise.all(
      batch.map((e) =>
        fetchSnapshot(
          e,
          blocklist,
          existingByName.get(e.name.toLowerCase()) ?? null,
        ),
      ),
    );
    for (let j = 0; j < outcomes.length; j++) {
      const outcome = outcomes[j];
      const entry = batch[j];
      done++;
      if (outcome.status === "ok") {
        resultsByName.set(outcome.snap.name.toLowerCase(), outcome.snap);
        added++;
        noResultsByName.delete(entry.name.toLowerCase());
      } else if (outcome.status === "empty") {
        empty++;
        if (REFRESH && !partialRun) {
          resultsByName.delete(entry.name.toLowerCase());
        }
        noResultsByName.set(entry.name.toLowerCase(), {
          name: entry.name,
          category: entry.category,
          noResult: true,
          lastTried: nowIso,
        });
      } else {
        errored++;
      }
    }
    if (done % 50 === 0 || done === todo.length) {
      persist();
      process.stdout.write(
        `  ${done}/${todo.length} processed · ${added} added · ${empty} empty · ${errored} error · cache=${resultsByName.size} · browseCalls=${getEbayBrowseCallCount()}\n`,
      );
    }
  }

  if (REFRESH && !partialRun) {
    const allowed = new Set(
      ARCHITECT_ENTRIES.map((entry) => entry.name.toLowerCase()),
    );
    for (const key of [...resultsByName.keys()]) {
      if (!allowed.has(key)) resultsByName.delete(key);
    }
  }

  const results = filterBlockedBooks([...resultsByName.values()], readBlocklist());
  const browseCalls = getEbayBrowseCallCount();

  if (BACKFILL_LISTINGS_ONLY || partialRun) {
    persist();
    console.log(
      `\nDone. Backfilled listings on ${backfilled} entries. Cache holds ${results.length} entries. Browse API calls: ${browseCalls}.`,
    );
    if (errored > 0) {
      console.log(
        `Note: ${errored} names errored (likely rate-limited) — they will be retried on the next run.`,
      );
    }
    return;
  }

  const prev = readPublication();
  const nextPublication = {
    volume: prev.volume + 1,
    publishedAt: new Date().toISOString(),
  };
  writeDiscoverCache(results, [...noResultsByName.values()], nextPublication);
  pruneBlockedSummaries(results.map((entry) => summaryKey(entry)));
  console.log(
    `\nDone. Cache holds ${results.length} entries and ${noResultsByName.size} no-result markers. Published as Vol. ${nextPublication.volume}. Backfilled listings on ${backfilled} existing entries. Browse API calls: ${browseCalls}.`,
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
