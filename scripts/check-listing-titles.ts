import { fetchBibliographicFacts } from "../lib/book-sources";
import {
  summaryFingerprint,
  summaryKey,
  SUMMARY_CACHE_VERSION,
} from "../lib/book-summary";
import {
  bibliographicMatchAgrees,
  chooseCatalogueTitle,
  isGenericOneWordTitle,
  repairDiscoverEntryTitle,
  titlesDescribeSameBook,
} from "../lib/listing-title";
import type { DiscoverEntry } from "../lib/discover-types";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const LISTING_HEADLINE = "Stronghold A History Of Military Architecture";
const FRAGMENT_TITLE = "Military";
const WRONG_WORK = "Military advisors in Korea";
const REAL_WORK = "Stronghold";

assert(
  chooseCatalogueTitle(LISTING_HEADLINE, FRAGMENT_TITLE) === LISTING_HEADLINE,
  "ARM Architecture / Stronghold: a one-word Book Title fragment must not replace the listing headline",
);
assert(
  chooseCatalogueTitle(
    "Graphic Design Manual: Principles and Practice",
    "Graphic Design Manual: Principles and Practice",
  ) === "Graphic Design Manual: Principles and Practice",
  "an agreeing Book Title should still be kept",
);
assert(
  chooseCatalogueTitle(
    "Architecture Matters Aaron Betsky paperback",
    "Architecture Matters",
  ) === "Architecture Matters",
  "a multi-word Book Title that agrees with the listing should stay canonical",
);
assert(
  chooseCatalogueTitle("Bauhaus", "Bauhaus") === "Bauhaus",
  "a genuine one-word title that matches the listing should be kept",
);

assert(isGenericOneWordTitle(FRAGMENT_TITLE), "Military is a generic one-word title");
assert(!isGenericOneWordTitle("Bauhaus"), "Bauhaus is a distinctive one-word title");
assert(
  !titlesDescribeSameBook(FRAGMENT_TITLE, WRONG_WORK),
  "Military must not loosely match Military advisors in Korea",
);
assert(
  titlesDescribeSameBook(LISTING_HEADLINE, REAL_WORK),
  "the Stronghold listing headline should match the Stronghold work title",
);
assert(
  !bibliographicMatchAgrees(
    { title: FRAGMENT_TITLE },
    WRONG_WORK,
  ),
  "bibliographic lookup must reject a generic one-word stored title",
);
assert(
  !bibliographicMatchAgrees(
    { title: FRAGMENT_TITLE, listingTitle: LISTING_HEADLINE },
    WRONG_WORK,
  ),
  "a recovered Stronghold headline must reject the Korea military advisors work",
);
assert(
  bibliographicMatchAgrees(
    { title: LISTING_HEADLINE, listingTitle: LISTING_HEADLINE },
    REAL_WORK,
  ),
  "the Stronghold listing headline should accept the Stronghold work",
);
assert(
  bibliographicMatchAgrees(
    { title: "Architecture Matters" },
    "Architecture Matters",
  ),
  "ordinary matching titles should still be accepted",
);

const cachedArm: DiscoverEntry = {
  name: "ARM Architecture",
  category: "Architects",
  title: FRAGMENT_TITLE,
  author: "History",
  publisher: null,
  year: null,
  image: "https://i.ebayimg.com/images/g/pBoAAeSwOIJqKdn~/s-l225.jpg",
  isbn: null,
  slug: "military",
  price: "13.99",
  currency: "USD",
  itemId: "v1|237234311638|0",
  url: "https://www.ebay.com/itm/237234311638",
  listings: [
    {
      itemId: "v1|237234311638|0",
      title: LISTING_HEADLINE,
      price: "13.99",
      currency: "USD",
      image: "https://i.ebayimg.com/images/g/pBoAAeSwOIJqKdn~/s-l225.jpg",
      url: "https://www.ebay.com/itm/237234311638",
      condition: "Good",
      seller: "seller",
    },
  ],
};

const repaired = repairDiscoverEntryTitle(cachedArm);
assert(repaired.repaired, "cached ARM Architecture entry should be repaired");
assert(
  repaired.entry.title === LISTING_HEADLINE,
  `repaired title should be the listing headline, got ${repaired.entry.title}`,
);
assert(
  repaired.entry.slug !== "military",
  "repaired slug should no longer be the overwritten fragment",
);
assert(
  repaired.entry.author === null,
  "generic seller author History should be cleared during repair",
);
assert(
  repaired.previousSlug === "military",
  "repair should report the previous slug so stale summaries can be dropped",
);

const beforeKey = summaryKey({ name: cachedArm.name, slug: cachedArm.slug });
const afterKey = summaryKey({
  name: repaired.entry.name,
  slug: repaired.entry.slug,
});
assert(beforeKey !== afterKey, "repaired books should get a new summary key");
assert(
  summaryFingerprint(cachedArm) !== summaryFingerprint(repaired.entry),
  "repaired titles should invalidate the previous summary fingerprint",
);
assert(
  SUMMARY_CACHE_VERSION === "4",
  "summary cache version should bump after bibliographic matching rules change",
);

async function main() {
  const wrongFacts = await fetchBibliographicFacts({
    name: "ARM Architecture",
    title: FRAGMENT_TITLE,
    author: "History",
    publisher: null,
    year: null,
    isbn: null,
  });
  assert(
    wrongFacts === null ||
      !/military advisors in korea/i.test(wrongFacts.title ?? ""),
    "Open Library must not ground a Military fragment in Military advisors in Korea",
  );

  const headlineFacts = await fetchBibliographicFacts({
    name: "ARM Architecture",
    title: LISTING_HEADLINE,
    listingTitle: LISTING_HEADLINE,
    author: null,
    publisher: null,
    year: null,
    isbn: null,
  });
  if (headlineFacts?.title) {
    assert(
      !/military advisors in korea/i.test(headlineFacts.title),
      "Stronghold headline lookup must not accept Military advisors in Korea",
    );
    assert(
      bibliographicMatchAgrees(
        { title: LISTING_HEADLINE, listingTitle: LISTING_HEADLINE },
        headlineFacts.title,
      ),
      `Stronghold lookup returned a different book: ${headlineFacts.title}`,
    );
  }

  console.log(
    "ok: ARM Architecture / Stronghold title repair, generic-fragment rejection, and summary invalidation",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
