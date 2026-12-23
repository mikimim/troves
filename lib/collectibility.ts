import type { CachedListing } from "./discover-types";

export type CollectibilityScore = 1 | 2 | 3 | 4 | 5;

export type CollectibilityResult = {
  score: CollectibilityScore;
  label: string;
  reasons: string[];
};

export type CollectibilityListing = {
  title?: string | null;
  price?: string | null;
  currency?: string | null;
  condition?: string | null;
};

export type CollectibilityInput = {
  title?: string | null;
  publisher?: string | null;
  year?: string | null;
  price?: string | null;
  currency?: string | null;
  listings?: readonly CollectibilityListing[] | readonly CachedListing[] | null;
};

export const COLLECTIBILITY_LABELS: Record<CollectibilityScore, string> = {
  1: "Widely Available",
  2: "Standard Backlist",
  3: "Sought After",
  4: "Scarce",
  5: "Rare",
};

export const COLLECTIBILITY_SCORES = [1, 2, 3, 4, 5] as const;

export const COLLECTIBILITY_GUIDE: readonly {
  score: CollectibilityScore;
  label: string;
  description: string;
}[] = [
  {
    score: 1,
    label: COLLECTIBILITY_LABELS[1],
    description:
      "In print or abundant on the secondary market at standard retail-level prices.",
  },
  {
    score: 2,
    label: COLLECTIBILITY_LABELS[2],
    description:
      "Older or out-of-print trade edition, still easy to source with multiple copies circulating.",
  },
  {
    score: 3,
    label: COLLECTIBILITY_LABELS[3],
    description:
      "Out of print with tighter supply or steady collector demand, trading above typical retail.",
  },
  {
    score: 4,
    label: COLLECTIBILITY_LABELS[4],
    description:
      "Hard-to-find monograph, exhibition catalogue, or specialty press edition with limited supply and elevated prices.",
  },
  {
    score: 5,
    label: COLLECTIBILITY_LABELS[5],
    description:
      "Landmark, limited, signed, or museum-grade edition that surfaces rarely and commands top collector prices.",
  },
];

export function collectibilityGuideResult(
  score: CollectibilityScore,
): CollectibilityResult {
  return {
    score,
    label: COLLECTIBILITY_LABELS[score],
    reasons: [],
  };
}

const CURRENT_YEAR = 2026;

type CueKind =
  | "signed"
  | "inscribed"
  | "numbered"
  | "limited edition"
  | "slipcase"
  | "obi"
  | "first edition";

const CUE_PATTERNS: { kind: CueKind; pattern: RegExp }[] = [
  { kind: "signed", pattern: /\bsigned\b/i },
  { kind: "inscribed", pattern: /\binscribed\b/i },
  { kind: "numbered", pattern: /\bnumbered\b/i },
  { kind: "limited edition", pattern: /\blimited[\s-]+edition\b/i },
  { kind: "slipcase", pattern: /\bslip[\s-]?case\b/i },
  { kind: "obi", pattern: /\bobi\b/i },
  {
    kind: "first edition",
    pattern: /\b(?:first edition|1st edition|1st ed\.?)\b/i,
  },
];

type ImprintMatch = { label: string };

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePrice(value: string | null | undefined): number | null {
  if (!value) return null;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseYear(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = value.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  if (year < 1500 || year > CURRENT_YEAR + 1) return null;
  return year;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left == null || right == null) return null;
  return (left + right) / 2;
}

function formatMoney(amount: number, currency: string | null | undefined): string {
  const code = (currency ?? "USD").toUpperCase();
  const rounded =
    Math.abs(amount - Math.round(amount)) < 0.005
      ? String(Math.round(amount))
      : amount.toFixed(2);
  if (code === "USD") return `$${rounded}`;
  return `${code} ${rounded}`;
}

function listingsArePopulated(
  listings: CollectibilityInput["listings"],
): listings is readonly CollectibilityListing[] {
  return Array.isArray(listings) && listings.length > 0;
}

function matchImprint(publisher: string | null | undefined): ImprintMatch | null {
  if (!publisher) return null;
  const n = normalizeText(publisher);
  if (!n) return null;

  if (/\bel croquis\b/.test(n)) return { label: "El Croquis" };
  if (
    /\ba d a edita\b/.test(n) ||
    /\byukio futagawa\b/.test(n) ||
    n === "ga" ||
    /\bga (architect|document|houses|global)\b/.test(n)
  ) {
    return { label: "GA" };
  }
  if (/\btoto\b/.test(n)) return { label: "TOTO" };
  if (/\blars muller\b/.test(n)) return { label: "Lars Müller" };
  if (/\bmack\b/.test(n)) return { label: "Mack" };
  if (/\bhatje cantz\b/.test(n) || /\bverlag gerd hatje\b/.test(n)) {
    return { label: "Hatje Cantz" };
  }
  if (/\bbirkhauser\b/.test(n)) return { label: "Birkhäuser" };
  if (
    /\bwalther konig\b/.test(n) ||
    /\bbuchhandlung walther\b/.test(n) ||
    /\bverlag der buchhandlung\b/.test(n)
  ) {
    return { label: "Verlag der Buchhandlung Walther König" };
  }
  if (
    /\baa publications\b/.test(n) ||
    n === "architectural association" ||
    /\barchitectural association publications\b/.test(n)
  ) {
    return { label: "AA Publications" };
  }
  if (/\bmit press\b/.test(n)) return { label: "MIT Press" };
  if (/\bprinceton architectural\b/.test(n)) {
    return { label: "Princeton Architectural Press" };
  }
  if (
    /\bmoma\b/.test(n) ||
    /\bmuseum of modern art\b/.test(n) ||
    /\bmuseum of modern\b/.test(n)
  ) {
    return { label: "MoMA" };
  }
  return null;
}

function listingCueTexts(input: CollectibilityInput): string[] {
  if (listingsArePopulated(input.listings)) {
    return input.listings.flatMap((listing) =>
      [listing.title, listing.condition].filter(
        (value): value is string => Boolean(value && value.trim()),
      ),
    );
  }
  return input.title?.trim() ? [input.title] : [];
}

function findListingCues(input: CollectibilityInput): CueKind[] {
  const found: CueKind[] = [];
  const texts = listingCueTexts(input);
  for (const { kind, pattern } of CUE_PATTERNS) {
    if (texts.some((text) => pattern.test(text))) found.push(kind);
  }
  return found;
}

function cueReason(kind: CueKind): string {
  switch (kind) {
    case "signed":
      return "Listing notes a signed copy";
    case "inscribed":
      return "Listing notes an inscribed copy";
    case "numbered":
      return "Listing notes a numbered copy";
    case "limited edition":
      return "Listing notes a limited edition";
    case "slipcase":
      return "Listing notes a slipcase";
    case "obi":
      return "Listing notes an obi";
    case "first edition":
      return "Listing title includes first edition";
  }
}

function clampScore(value: number): CollectibilityScore {
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as CollectibilityScore;
}

function uniqueReasons(reasons: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const reason of reasons) {
    const trimmed = reason.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length === 3) break;
  }
  return out;
}

export function collectibilityAriaLabel(result: CollectibilityResult): string {
  return `Collectibility: ${result.score} out of 5 — ${result.label}`;
}

export function scoreCollectibility(
  input: CollectibilityInput,
): CollectibilityResult {
  const storedListings = listingsArePopulated(input.listings)
    ? input.listings
    : null;
  const populated = storedListings != null;
  const listingCount = storedListings?.length ?? 0;
  const listingPrices = storedListings
    ? storedListings
        .map((listing) => parsePrice(listing.price))
        .filter((price): price is number => price != null)
    : [];
  const fallbackPrice = parsePrice(input.price);
  const prices =
    listingPrices.length > 0
      ? listingPrices
      : fallbackPrice != null
        ? [fallbackPrice]
        : [];

  const medianPrice = median(prices);
  const year = parseYear(input.year);
  const imprint = matchImprint(input.publisher);
  const cues = findListingCues(input);
  const currency =
    storedListings?.find((listing) => listing.price)?.currency ??
    input.currency ??
    "USD";

  let score = 2;
  if (medianPrice == null) {
    score = 2;
  } else if (medianPrice < 18) {
    score = 1;
  } else if (medianPrice < 36) {
    score = 2;
  } else if (medianPrice < 72) {
    score = 3;
  } else if (medianPrice < 145) {
    score = 4;
  } else {
    score = 5;
  }

  const contributed = {
    supply: false,
    age: false,
    imprint: false,
    cue: false,
  };

  if (populated && medianPrice != null) {
    if (listingCount <= 2 && medianPrice >= 55) {
      score += 1;
      contributed.supply = true;
    } else if (listingCount <= 4 && medianPrice >= 95) {
      score += 1;
      contributed.supply = true;
    }

    if (listingCount >= 10 && medianPrice < 50) {
      score -= 1;
      contributed.supply = true;
    }
  }

  if (year != null && medianPrice != null && medianPrice >= 55 && year <= 1990) {
    score += 1;
    contributed.age = true;
  }

  if (
    imprint &&
    medianPrice != null &&
    (medianPrice >= 70 || (medianPrice >= 45 && year != null && year <= 2000))
  ) {
    score += 1;
    contributed.imprint = true;
  }

  if (cues.length > 0 && medianPrice != null && medianPrice >= 35) {
    score += 1;
    contributed.cue = true;
  }

  if (medianPrice == null) {
    score = 2;
  } else {
    if (medianPrice < 18) score = Math.min(score, cues.length > 0 ? 2 : 1);
    else if (medianPrice < 25) score = Math.min(score, 2);
    else if (medianPrice < 36) score = Math.min(score, 3);

    if (!populated) score = Math.min(score, 4);

    if (populated && listingCount >= 12 && medianPrice < 40) {
      score = Math.min(score, 2);
    }
    if (populated && listingCount >= 8 && medianPrice < 22) {
      score = 1;
    }
    if (year != null && year >= 2012 && medianPrice < 30 && cues.length === 0) {
      score = Math.min(score, 2);
    }
  }

  const finalScore = clampScore(score);
  const reasons: string[] = [];

  if (medianPrice != null) {
    if (populated) {
      reasons.push(
        `Median ${formatMoney(medianPrice, currency)} across ${listingCount} ${
          listingCount === 1 ? "listing" : "listings"
        }`,
      );
    } else {
      reasons.push(`Listed at ${formatMoney(medianPrice, currency)}`);
    }
  } else {
    reasons.push("Catalogue price unavailable");
  }

  if (populated) {
    reasons.push(
      `${listingCount} active ${listingCount === 1 ? "listing" : "listings"}`,
    );
  }

  if (contributed.cue && cues[0]) {
    reasons.push(cueReason(cues[0]));
  } else if (contributed.imprint && imprint) {
    reasons.push(`Small-press imprint (${imprint.label})`);
  } else if (contributed.age && year != null) {
    reasons.push(`${year} edition`);
  } else if (cues[0] && medianPrice != null) {
    reasons.push(cueReason(cues[0]));
  }

  return {
    score: finalScore,
    label: COLLECTIBILITY_LABELS[finalScore],
    reasons: uniqueReasons(reasons),
  };
}
