import { listingMatchesPublication } from "../lib/publication";
import {
  listingLooksLikeSameBook,
  listingMatchesBook,
} from "../lib/listing-match";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(
  !listingMatchesPublication("Detail", null, "Minor Detail"),
  "publication Detail must not accept Adania Shibli's novel Minor Detail",
);
assert(
  !listingMatchesPublication("Detail", null, "Final Detail : a Myron Bolitar Novel"),
  "publication Detail must not accept another book whose title merely contains Detail",
);
assert(
  listingMatchesPublication("Detail", null, "Detail Magazine 2023/06"),
  "a Detail magazine issue should still match the publication",
);
assert(
  listingMatchesPublication("Detail", null, "DETAIL 2019 Heft 4"),
  "a Detail Heft issue should still match the publication",
);
assert(
  listingMatchesPublication("Domus", null, "Domus 1960-1969"),
  "Domus issue years should still match the publication",
);
assert(
  listingMatchesPublication("Rassegna", null, "28 Rassegna"),
  "an issue number before the magazine name should still match",
);
assert(
  !listingMatchesPublication("Space", null, "Space Shuttle : the First 20 Years"),
  "publication Space must not accept a Space Shuttle book",
);
assert(
  !listingMatchesPublication("Baumeister", null, "Willi Baumeister 1889-1955"),
  "publication Baumeister must not accept a monograph about the painter",
);
assert(
  listingMatchesPublication(
    "Architecture in Detail",
    null,
    "Architecture in Detail 4 Book Set",
  ),
  "multi-word publication names can still match a title phrase",
);
assert(
  listingMatchesPublication(
    "Ashgate",
    null,
    "Ashgate Research Companion to Women and Gender in Early Modern Europe",
  ),
  "distinctive publisher names can still match a title phrase",
);
assert(
  listingMatchesPublication("Daidalos", null, "Daidalos - Berlin Architectural Journal. Nr. 20"),
  "distinctive magazine names can still match a title phrase",
);
assert(
  listingMatchesPublication("Detail", "Edition Detail", "Atlas Moderner Stahlbau"),
  "publisher metadata naming the publication should still match",
);

assert(
  !listingLooksLikeSameBook(
    { title: "Their Eyes Were Watching God, Zora Neale Hurston", image: null },
    { title: "Minor Detail", image: null },
  ),
  "Their Eyes Were Watching God is not a copy of Minor Detail",
);
assert(
  !listingLooksLikeSameBook(
    { title: "Stellaluna", image: null },
    { title: "Minor Detail", image: null },
  ),
  "Stellaluna is not a copy of Minor Detail",
);
assert(
  listingLooksLikeSameBook(
    { title: "Minor Detail paperback", image: null },
    { title: "Minor Detail", image: null },
  ),
  "same-book copies with format noise should still match",
);
assert(
  listingMatchesBook(
    {
      itemId: "v1|264617423466|0",
      title: "Their Eyes Were Watching God, Zora Neale Hurston",
      image: null,
    },
    {
      itemId: "v1|264617423466|0",
      title: "Minor Detail",
      image: null,
    },
  ),
  "itemId equality still identifies the same listing object",
);
assert(
  !listingLooksLikeSameBook(
    { title: "Their Eyes Were Watching God, Zora Neale Hurston", image: null },
    { title: "Minor Detail", image: null },
  ),
  "copy search must ignore a corrupted shared itemId and compare the books",
);

console.log(
  "ok: publication Detail rejects Minor Detail, and ISBN copy search keeps only the same book",
);
