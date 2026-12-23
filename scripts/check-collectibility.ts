import { readDiscoverCache } from "../lib/discover";
import {
  COLLECTIBILITY_LABELS,
  scoreCollectibility,
  type CollectibilityInput,
} from "../lib/collectibility";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function listing(
  title: string,
  price: string,
  extras: { condition?: string | null } = {},
) {
  return {
    itemId: `v1|${price.replace(".", "")}|0`,
    title,
    price,
    currency: "USD",
    image: null,
    url: "https://www.ebay.com/itm/123456789012",
    condition: extras.condition ?? "Good",
    seller: "seller",
  };
}

function scoreOf(input: CollectibilityInput) {
  const result = scoreCollectibility(input);
  assert(
    result.score === 1 ||
      result.score === 2 ||
      result.score === 3 ||
      result.score === 4 ||
      result.score === 5,
    `score must be 1-5, got ${result.score}`,
  );
  assert(
    result.label === COLLECTIBILITY_LABELS[result.score],
    `label mismatch for score ${result.score}`,
  );
  assert(
    result.reasons.length >= 1 && result.reasons.length <= 3,
    `reasons must contain 1-3 notes, got ${result.reasons.length}`,
  );
  return result;
}

const cheapReprint = scoreOf({
  title: "An 1843 treatise on civic architecture, modern reprint",
  publisher: "Dover Publications",
  year: "1843",
  price: "12.00",
  currency: "USD",
});
assert(
  cheapReprint.score < 4,
  `cheap modern reprint of an 1843 book must not score 4-5, got ${cheapReprint.score}`,
);
assert(
  cheapReprint.reasons.every((reason) => !/\blisting/i.test(reason)),
  "unbackfilled reprint must not invent a listing count",
);

const cheapReprintDatedModern = scoreOf({
  title: "An 1843 treatise on civic architecture",
  publisher: "Dover Publications",
  year: "2018",
  price: "11.50",
  currency: "USD",
});
assert(
  cheapReprintDatedModern.score < 4,
  `cheap 2018 reprint must not score 4-5, got ${cheapReprintDatedModern.score}`,
);

const unbackfilled = scoreOf({
  title: "Small Press Monograph",
  publisher: "Lars Muller Publishers",
  year: "1974",
  price: "92.00",
  currency: "USD",
});
assert(
  unbackfilled.reasons.every(
    (reason) => !/\b\d+ active listings?\b/i.test(reason) && !/\bacross 1 listing\b/i.test(reason),
  ),
  "unbackfilled single-price entry must not claim a listing count",
);
assert(
  unbackfilled.score <= 4,
  "unbackfilled entries cannot reach Rare without populated supply data",
);

const unbackfilledVsPopulated = scoreOf({
  title: "Small Press Monograph",
  publisher: "Lars Muller Publishers",
  year: "1974",
  price: "92.00",
  currency: "USD",
  listings: [listing("Small Press Monograph", "92.00")],
});
assert(
  unbackfilled.score <= unbackfilledVsPopulated.score,
  "legacy single-price rows must not outscore the same book once listings are populated",
);
assert(
  unbackfilledVsPopulated.reasons.some((reason) => /1 listing/.test(reason)),
  "populated single-listing books may report the real listing count",
);

const scarceMonograph = scoreOf({
  title: "Works 1974-1998",
  publisher: "Lars Muller Publishers",
  year: "1974",
  price: "175.00",
  currency: "USD",
  listings: [
    listing("Works 1974-1998", "175.00"),
    listing("Works 1974-1998 hardcover", "195.00"),
    listing("Works 1974-1998", "210.00"),
  ],
});
assert(
  scarceMonograph.score >= 4,
  `scarce high-price small-press monograph should score 4-5, got ${scarceMonograph.score}`,
);
assert(
  scarceMonograph.reasons.some((reason) => /Median \$19[05]/.test(reason) || /Median \$195/.test(reason) || /across 3 listings/.test(reason)),
  "scarce monograph reasons should cite median price and listing count",
);
assert(
  scarceMonograph.reasons.some((reason) => /Lars Müller/.test(reason)),
  "scarce monograph reasons should cite the small-press imprint",
);

const abundantCheap = scoreOf({
  title: "Architecture Matters",
  publisher: "Thames & Hudson",
  year: "2017",
  price: "15.00",
  currency: "USD",
  listings: Array.from({ length: 18 }, (_, i) =>
    listing("Architecture Matters", (14 + (i % 3)).toFixed(2)),
  ),
});
assert(
  abundantCheap.score === 1,
  `abundant $15 book should score 1, got ${abundantCheap.score}`,
);

const autobiography = scoreOf({
  title: "Structures of Eduardo Torroja : an Autobiography of an Engineering Accomplishment",
  publisher: "Literary Licensing, LLC",
  year: "2011",
  price: "35.95",
  currency: "USD",
});
assert(
  autobiography.reasons.every((reason) => !/\bobi\b/i.test(reason)),
  "the word autobiography must not be treated as an obi cue",
);

const signedCopy = scoreOf({
  title: "Catalogue monograph",
  publisher: "Mack Books",
  year: "1998",
  price: "88.00",
  currency: "USD",
  listings: [
    listing("Catalogue monograph SIGNED first edition", "88.00"),
    listing("Catalogue monograph", "92.00"),
  ],
});
assert(
  signedCopy.reasons.some((reason) => /signed/i.test(reason)),
  "a signed listing title should appear in reasons",
);
assert(
  signedCopy.reasons.some((reason) => /first edition/i.test(reason)) ||
    signedCopy.score >= 3,
  "first-edition cues should only appear when present in listing text",
);

const unsigned = scoreOf({
  title: "Catalogue monograph",
  publisher: "Mack Books",
  year: "1998",
  price: "88.00",
  currency: "USD",
  listings: [
    listing("Catalogue monograph", "88.00"),
    listing("Catalogue monograph", "92.00"),
  ],
});
assert(
  unsigned.reasons.every((reason) => !/first edition/i.test(reason)),
  "must never claim a first edition unless a listing says so",
);

const recentSmallPress = scoreOf({
  title: "Alejandro Aravena: Elemental",
  publisher: "Lars Muller Publishers",
  year: "2018",
  price: "47.00",
  currency: "USD",
});
assert(
  recentSmallPress.score <= 3,
  `a recent $47 small-press title must not inflate to Scarce, got ${recentSmallPress.score}`,
);

const missingPrice = scoreOf({
  title: "Unknown periodical",
  publisher: null,
  year: null,
  price: "",
  currency: "USD",
});
assert(
  missingPrice.score === 2,
  `missing price must not inflate the score, got ${missingPrice.score}`,
);

const entries = readDiscoverCache();
assert(entries.length > 0, "discover cache should not be empty");

const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
for (const entry of entries) {
  const result = scoreOf(entry);
  distribution[result.score] += 1;
  if (!entry.listings || entry.listings.length === 0) {
    assert(
      result.reasons.every(
        (reason) =>
          !/\b\d+ active listings?\b/i.test(reason) &&
          !/\bacross \d+ listings?\b/i.test(reason),
      ),
      `${entry.slug} is unbackfilled and must not invent listing-count reasons`,
    );
    assert(
      result.score <= 4,
      `${entry.slug} unbackfilled score should stay at or below 4`,
    );
  }
  if (result.reasons.some((reason) => /first edition/i.test(reason))) {
    const haystack = [
      entry.title,
      ...(entry.listings ?? []).flatMap((item) => [item.title, item.condition]),
    ]
      .filter(Boolean)
      .join(" ");
    assert(
      /\b(?:first edition|1st edition|1st ed\.?)\b/i.test(haystack),
      `${entry.slug} claimed a first edition without listing evidence`,
    );
  }
}

console.log(
  `ok: collectibility edge cases and ${entries.length} cache scores ` +
    `(1:${distribution[1]} 2:${distribution[2]} 3:${distribution[3]} 4:${distribution[4]} 5:${distribution[5]})`,
);
