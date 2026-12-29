import { readDiscoverCacheUnfiltered } from "../lib/discover";
import {
  ebayItemUrl,
  ebayLinkForEntry,
  isEbayItemUrl,
  listingItemHref,
  listingsForEntry,
} from "../lib/ebay-url";
import { listingMatchesBook } from "../lib/listing-match";
import { resolveBookDetail } from "../lib/book-resolve";
import { isHeldForRelevanceReview } from "../lib/public-visibility";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(
  ebayItemUrl("v1|123456789012|0") === "https://www.ebay.com/itm/123456789012",
  "composite itemId should rebuild an /itm/ URL",
);
assert(
  listingItemHref({
    itemId: "v1|123456789012|0",
    url: "https://www.ebay.com/sch/i.html?_nkw=architecture",
  }) === "https://www.ebay.com/itm/123456789012",
  "search URLs must not be used when an itemId is available",
);
assert(
  listingItemHref({
    url: "https://www.ebay.com/itm/123456789012?mkcid=1&mkrid=711-53200-19255-0",
  }) === "https://www.ebay.com/itm/123456789012?mkcid=1&mkrid=711-53200-19255-0",
  "item URLs should keep affiliate/tracking query params",
);
assert(
  !isEbayItemUrl("https://www.ebay.com/sch/i.html?_nkw=lehni"),
  "search pages are not item URLs",
);

const synthesized = listingsForEntry({
  title: "Example Book",
  price: "12.00",
  currency: "USD",
  image: null,
  itemId: "v1|275125028882|0",
  url: "https://www.ebay.com/itm/275125028882?_skw=Absalon",
});
assert(synthesized.length === 1, "legacy cache rows should synthesize one listing");
assert(
  synthesized[0]?.url.includes("/itm/275125028882"),
  "synthesized listing should deep-link to the item page",
);

const multi = listingsForEntry({
  title: "Example Book",
  listings: [
    {
      itemId: "v1|111111111111|0",
      title: "Example Book",
      price: "20.00",
      currency: "USD",
      image: null,
      url: "https://www.ebay.com/itm/111111111111",
      condition: "Good",
      seller: "seller-a",
    },
    {
      itemId: "v1|222222222222|0",
      title: "Example Book used",
      price: "15.00",
      currency: "USD",
      image: null,
      url: "https://www.ebay.com/sch/i.html?_nkw=Example+Book",
      condition: "Very Good",
      seller: "seller-b",
    },
  ],
});
assert(multi.length === 2, "all stored listings should be kept");
assert(
  multi.every((listing) => listing.url.includes("/itm/")),
  "every stored listing should resolve to an item page",
);

const searchFallback = ebayLinkForEntry({
  title: "Example Book",
  author: "Author",
});
assert(
  searchFallback?.exact === false,
  "entries with no item identity still fall back to search for admin use",
);

assert(
  listingMatchesBook(
    { itemId: "v1|1|0", title: "Architecture Matters paperback", image: null },
    { itemId: "v1|2|0", title: "Architecture Matters", image: null },
  ),
  "similar titles should match the same book",
);

const entries = readDiscoverCacheUnfiltered();
assert(entries.length > 0, "discover cache should not be empty");

let withItemLinks = 0;
let withStoredListings = 0;
let missingItemLinks = 0;

for (const entry of entries) {
  const listings = listingsForEntry(entry);
  if ((entry.listings ?? []).length > 0) withStoredListings++;
  if (listings.length > 0) {
    withItemLinks++;
    for (const listing of listings) {
      assert(
        listing.url.includes("/itm/"),
        `${entry.name} listing ${listing.itemId} should link to /itm/`,
      );
      assert(
        !listing.url.includes("/sch/"),
        `${entry.name} listing should not link to search results`,
      );
    }
    if (isHeldForRelevanceReview(entry)) {
      const resolvedHeld = resolveBookDetail(entry.slug, entry.name);
      assert(
        resolvedHeld.status === "missing",
        `held book ${entry.slug} should stay off public detail pages`,
      );
      continue;
    }
    const resolved = resolveBookDetail(entry.slug, entry.name);
    assert(resolved.status === "ok", `detail resolve failed for ${entry.slug}`);
    assert(
      resolved.book.listings.length === listings.length,
      `${entry.name} detail page should expose every cached listing`,
    );
    assert(
      resolved.book.listings.every((listing) => listing.url.includes("/itm/")),
      `${entry.name} detail listings should deep-link to eBay items`,
    );
  } else {
    missingItemLinks++;
    const link = ebayLinkForEntry(entry);
    assert(
      link?.exact === false,
      `${entry.name} without item IDs currently has only a search fallback`,
    );
  }
}

console.log(
  `ok: listing URL helpers; ${withItemLinks} cache entries already deep-link, ${withStoredListings} have stored listing arrays, ${missingItemLinks} still need a listings backfill`,
);
