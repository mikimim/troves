import {
  blockedListingFromBook,
  blockedTitleKey,
  filterBlockedBooks,
  isBlockedBook,
  normalizeIsbn,
} from "../lib/blocked";
import type { BlockedListing } from "../lib/discover-types";
import { readBlocklist, readDiscoverCache, readDiscoverCacheUnfiltered } from "../lib/discover";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function block(partial: Partial<BlockedListing> & Pick<BlockedListing, "title" | "name">): BlockedListing {
  return blockedListingFromBook({
    itemId: partial.itemId ?? null,
    isbn: partial.isbn ?? null,
    title: partial.title,
    slug: partial.slug,
    name: partial.name,
    url: partial.url ?? null,
    blockedAt: partial.blockedAt ?? "2026-12-16T00:00:00.000Z",
  });
}

// ISBN-10, ISBN-13, hyphenated, and the stored 9-digit core all collapse
// to the same identifier.
assert(normalizeIsbn("0-300-04373-3") === "030004373", "hyphenated ISBN-10");
assert(normalizeIsbn("0300043733") === "030004373", "plain ISBN-10");
assert(normalizeIsbn("9780300043733") === "030004373", "ISBN-13");
assert(normalizeIsbn("978-0-300-04373-3") === "030004373", "hyphenated ISBN-13");
assert(normalizeIsbn("030004373") === "030004373", "stored 9-digit core");
assert(normalizeIsbn("0-8047-1234-X") === "080471234", "ISBN-10 with X check digit");
assert(normalizeIsbn("9791234567896") === "123456789", "979 ISBN-13");
assert(normalizeIsbn("not-an-isbn") === null, "junk ISBN is ignored");

const blockedHollowLand = block({
  name: "Eyal Weizman",
  title: "Hollow Land : Israel's Architecture of Occupation",
  isbn: "184467125",
  itemId: "v1|147355021320|0",
});

assert(
  isBlockedBook(
    {
      name: "Eyal Weizman",
      title: "Hollow Land: Israel's Architecture of Occupation",
      isbn: "9781844671250",
      itemId: "v1|287424193723|0",
    },
    [blockedHollowLand],
  ),
  "ISBN-13 listing of a blocked ISBN-10 book must match",
);

assert(
  isBlockedBook(
    {
      name: "Eyal Weizman",
      title: "HOLLOW LAND — Israel's Architecture of Occupation (paperback)",
      itemId: "v1|999999999999|0",
    },
    [blockedHollowLand],
  ),
  "same blocked title with a new eBay item ID must match",
);

const blockedPolitics = block({
  name: "Carlos Mijares",
  title: "Política Con Manzanas",
  isbn: "150654885",
});
assert(
  isBlockedBook(
    { name: "Carlos Mijares", title: "Politica con Manzanas" },
    [blockedPolitics],
  ),
  "diacritics and casing must not hide a blocked title",
);
assert(
  blockedTitleKey("Política Con Manzanas") === "politica con manzanas",
  "blocked title keys fold diacritics",
);

const blockedCookbook = block({
  name: "Eric Parry",
  title: "Vegetable Simple: A Cookbook",
  isbn: "052561079",
  itemId: "v1|111111111111|0",
});
assert(
  isBlockedBook(
    {
      name: "Eric Parry",
      title: "Vegetable Simple: a Cookbook [Hardcover] 2019",
      isbn: "059313248",
      itemId: "v1|298654747725|0",
    },
    [blockedCookbook],
  ),
  "normalized title must catch a blocked book even when the ISBN and item ID changed",
);

assert(
  isBlockedBook(
    {
      title: "ISBN 978-0-300-04373-3 German Expressionism",
      isbn: null,
    },
    [
      block({
        name: "Expressionism",
        title: "German Expressionism",
        isbn: "030004373",
      }),
    ],
  ),
  "ISBN embedded in a listing title must match a blocked ISBN",
);

const unrelated = [
  {
    name: "Greg Lynn",
    title: "Animate Form",
    isbn: "156898083",
    itemId: "v1|820276988842|0",
    slug: "animate-form",
  },
  {
    name: "Historic England",
    title: "Historic England: Manchester : Unique Images from the Archives of Historic England",
    isbn: "144567536",
    slug: "historic-england-manchester-unique-images-from-the-archives-of-historic-england",
  },
  {
    name: "Phyllis Lambert",
    title: "Lot",
    isbn: null,
    slug: "lot",
  },
  {
    name: "Ant Farm",
    title: "Ant Farm : and Other Desperate Situations",
    isbn: "140006588",
    slug: "ant-farm-and-other-desperate-situations",
  },
];

const blockedSet = [
  blockedHollowLand,
  blockedCookbook,
  block({ name: "W. W. Norton", title: "Lot" }),
  block({
    name: "Ant Farm",
    title: "Ant Farm",
    isbn: "153295689",
  }),
  block({
    name: "Historic England",
    title: "Historic England: Bath : Unique Images from the Archives of Historic England",
    isbn: "144567606",
  }),
];

for (const book of unrelated) {
  assert(
    !isBlockedBook(book, blockedSet),
    `unrelated book was falsely blocked: ${book.name} / ${book.title}`,
  );
}

assert(
  filterBlockedBooks(unrelated, blockedSet).length === unrelated.length,
  "filterBlockedBooks must keep non-blocked books",
);

assert(
  isBlockedBook(
    { name: "W. W. Norton", title: "Lot", slug: "lot" },
    [block({ name: "W. W. Norton", title: "Lot" })],
  ),
  "generic titles still match the same catalogue name",
);
assert(
  !isBlockedBook(
    { name: "Phyllis Lambert", title: "Lot", slug: "lot" },
    [block({ name: "W. W. Norton", title: "Lot" })],
  ),
  "generic titles must not block a different catalogue name",
);

const liveBlocklist = readBlocklist();
const visible = readDiscoverCache();
const unfiltered = readDiscoverCacheUnfiltered();
for (const entry of visible) {
  assert(
    !isBlockedBook(entry, liveBlocklist),
    `readDiscoverCache returned a blocked book: ${entry.name} / ${entry.title}`,
  );
}
for (const entry of unfiltered) {
  assert(
    !isBlockedBook(entry, liveBlocklist),
    `discover cache still stores a blocked book: ${entry.name} / ${entry.title}`,
  );
}

console.log(
  `ok: ISBN-10/13 matching, normalized titles, new item IDs, false-positive guards, and ${visible.length} live cache entries`,
);
