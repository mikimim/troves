import { fetchBibliographicFacts } from "../lib/book-sources";
import {
  summaryFingerprint,
  summaryKey,
  SUMMARY_CACHE_VERSION,
} from "../lib/book-summary";
import {
  bibliographicMatchAgrees,
  chooseCatalogueTitle,
  cleanSearchTitle,
  isGenericOneWordTitle,
  isMessyAuthor,
  repairDiscoverEntryTitle,
  searchTitleQueries,
  titlesDescribeSameBook,
} from "../lib/listing-title";
import { hasEnoughBibliographicFacts } from "../lib/book-sources";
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
assert(
  titlesDescribeSameBook("Gunter Behnisch", "Günter Behnisch"),
  "accented and unaccented author-titles should match",
);
assert(
  titlesDescribeSameBook("Ma(r)king Ground : Three Projects", "Making Ground"),
  "optional parenthetical letters should fold into the same title",
);
assert(
  bibliographicMatchAgrees(
    {
      title:
        "Tall Building Artistically Reconsidered : the Search for a Skyscraper Style",
    },
    "The tall building artistically reconsidered",
    "the search for a skyscraper style",
  ),
  "ISBN matches should keep a separately stored subtitle",
);
assert(
  bibliographicMatchAgrees({ title: "I. M. Pei" }, "I.M. Pei"),
  "short distinctive titles such as I. M. Pei should still match",
);
assert(
  !titlesDescribeSameBook(
    "Leadership: Essential Writings by Our Greatest Thinkers",
    "Leadership",
  ),
  "a longer distinctive listing must not match a different one-word Leadership work",
);
assert(
  !titlesDescribeSameBook("Die Lebenskunst", "Nietzsche und Die Lebenskunst"),
  "a short listing title must not match a longer unrelated work that contains it",
);
assert(
  !titlesDescribeSameBook("Die Lebenskunst", "Die kleine LebensKunst"),
  "an extra content word such as kleine must keep Die Lebenskunst from matching a different book",
);
assert(
  titlesDescribeSameBook("Paolo Portoghesi Architetto", "Portoghesi Paolo"),
  "reordered architect-name titles should still match",
);
assert(
  !bibliographicMatchAgrees(
    {
      title: "Nigel Coates Body Buildings and City Scapes",
      author: "Nigel Coates",
    },
    "Nigel Coates",
    null,
    ["Jonathan Glancey"],
  ),
  "a weak architect-name title match must still agree with the listing author",
);
assert(
  cleanSearchTitle("Ma(r)king Ground : Three Projects")
    .toLowerCase()
    .includes("making ground"),
  "search titles should inline optional parenthetical letters",
);
assert(
  searchTitleQueries("Stronghold A History Of Military Architecture")[0] ===
    "Stronghold A History Of Military Architecture",
  "cleaned Stronghold headlines should stay searchable",
);
assert(
  isMessyAuthor("Hans Werner Holzwarth, Ai Weiwei") &&
    isMessyAuthor("Unknown") &&
    isMessyAuthor("Various Authors"),
  "multi-author and placeholder seller authors should be treated as messy",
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
  assert(headlineFacts?.title, "Stronghold headline lookup should find a bibliographic record");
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
  assert(
    /stronghold/i.test(headlineFacts.title),
    `Stronghold lookup should recover the Stronghold work, got ${headlineFacts.title}`,
  );
  assert(
    hasEnoughBibliographicFacts(headlineFacts),
    "Stronghold lookup should retrieve enough subjects or description to ground a summary",
  );

  const messyAuthorFacts = await fetchBibliographicFacts({
    name: "Ai Weiwei",
    title: "Ai Weiwei",
    author: "Hans Werner Holzwarth, Ai Weiwei",
    publisher: null,
    year: null,
    isbn: null,
  });
  if (messyAuthorFacts?.title) {
    assert(
      bibliographicMatchAgrees(
        { title: "Ai Weiwei" },
        messyAuthorFacts.title,
      ),
      `messy-author retry returned a different book: ${messyAuthorFacts.title}`,
    );
  }

  const markingFacts = await fetchBibliographicFacts({
    name: "Ada Karmi-Melamede",
    title: "Ma(r)king Ground : Three Projects",
    author: "Ada Karmi-Melamede",
    publisher: "Quarto Publishing Group UK",
    year: "2013",
    isbn: "071123463",
  });
  assert(markingFacts?.title, "Ma(r)king Ground lookup should find a bibliographic record");
  assert(
    /making ground/i.test(markingFacts.title),
    `Ma(r)king Ground lookup returned ${markingFacts.title}`,
  );
  assert(
    hasEnoughBibliographicFacts(markingFacts),
    "Ma(r)king Ground lookup should retrieve enough facts to ground a summary",
  );

  const huxtableFacts = await fetchBibliographicFacts({
    name: "Ada Louise Huxtable",
    title:
      "Tall Building Artistically Reconsidered : the Search for a Skyscraper Style",
    author: "Ada Louise Huxtable",
    publisher: null,
    year: null,
    isbn: "039453773",
  });
  assert(
    huxtableFacts?.title,
    "Huxtable ISBN lookup should keep the separately stored subtitle",
  );
  assert(
    /tall building artistically reconsidered/i.test(huxtableFacts.title),
    `Huxtable lookup returned ${huxtableFacts.title}`,
  );
  assert(
    hasEnoughBibliographicFacts(huxtableFacts),
    "Huxtable lookup should retrieve enough facts to ground a summary",
  );

  const behnischFacts = await fetchBibliographicFacts({
    name: "Gunter Behnisch",
    title: "Gunter Behnisch",
    author: "Peter Blundell-Jones",
    publisher: null,
    year: null,
    isbn: "376436046",
  });
  assert(behnischFacts?.title, "Gunter Behnisch lookup should match Günter Behnisch");
  assert(
    /behnisch/i.test(behnischFacts.title),
    `Behnisch lookup returned ${behnischFacts.title}`,
  );
  assert(
    hasEnoughBibliographicFacts(behnischFacts),
    "Behnisch lookup should retrieve enough facts to ground a summary",
  );

  console.log(
    "ok: ARM Architecture / Stronghold title repair, generic-fragment rejection, lookup recovery, and summary invalidation",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
