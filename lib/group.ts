import type { Listing, ItemDetails } from "./ebay";
import { hamming } from "./phash";

const NOISE_WORDS = [
  "hardcover",
  "paperback",
  "softcover",
  "hardback",
  "hard cover",
  "soft cover",
  "hb",
  "pb",
  "hc",
  "sc",
  "dj",
  "dustjacket",
  "dust jacket",
  "slipcase",
  "folio",
  "volume",
  "vol",
  "signed",
  "autographed",
  "sealed",
  "rare",
  "vintage",
  "brand new",
  "like new",
  "very good",
  "acceptable",
  "ex library",
  "ex\\.? library",
  "edition",
  "ed\\.",
  "printing",
  "print",
  "book",
  "nonfiction",
  "non-fiction",
  "english",
  "free shipping",
  "oop",
  "out of print",
  "new",
  "used",
  "fine",
  "good",
  "numbered",
  "limited",
  "large",
  "small",
];

const EDITION_PATTERNS = [
  /\b\d+(st|nd|rd|th)\s+(edition|ed|printing|print)\b/g,
  /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(edition|ed|printing|print)\b/g,
];

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "of",
  "in",
  "on",
  "for",
  "with",
  "by",
  "to",
  "from",
  "at",
  "de",
  "la",
  "le",
  "el",
  "il",
  "du",
  "des",
  "da",
  "di",
]);

export function normalizeTitle(title: string): string {
  let t = ` ${title.toLowerCase()} `;

  t = t.replace(/\(.*?\)/g, " ");
  t = t.replace(/\[.*?\]/g, " ");
  t = t.replace(/\bisbn[-: ]*[\dxX-]+\b/g, " ");

  for (const pat of EDITION_PATTERNS) t = t.replace(pat, " ");

  for (const w of NOISE_WORDS) {
    t = t.replace(new RegExp(`\\b${w}\\b`, "g"), " ");
  }

  t = t.replace(/\b(19|20)\d{2}\b/g, " ");
  t = t.replace(/[^\w\s]/g, " ");
  t = t.replace(/\s+/g, " ").trim();

  return t;
}

function titleTokens(title: string): Set<string> {
  const normalized = normalizeTitle(title);
  const tokens = normalized
    .split(" ")
    .filter((w) => w.length > 1 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  return new Set(tokens);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const x of a) if (b.has(x)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// eBay image URLs look like https://i.ebayimg.com/images/g/<id>/s-l<size>.<ext>
// Different size variants of the same image share <id>, so we key on that.
function imageKey(url: string | null): string | null {
  if (!url) return null;
  const m = url.match(/\/images\/g\/([^/]+)\//);
  if (m) return m[1];
  return url.split("?")[0];
}

export function slugify(normalized: string): string {
  return normalized.replace(/\s+/g, "-").slice(0, 80) || "book";
}

export type BookGroup = {
  slug: string;
  normalizedTitle: string;
  representativeTitle: string;
  canonicalTitle: string | null;
  author: string | null;
  publisher: string | null;
  year: string | null;
  format: string | null;
  isbn: string | null;
  image: string | null;
  minPrice: number;
  maxPrice: number;
  currency: string;
  count: number;
  listings: Listing[];
};

function parsePrice(p: string): number {
  const n = parseFloat(p);
  return Number.isFinite(n) ? n : Infinity;
}

class DSU {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[ra] = rb;
  }
}

const JACCARD_THRESHOLD = 0.72;
const PHASH_THRESHOLD = 6;

const ROMAN: Record<string, number> = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
};

// Extract volume/part/book numbers so series entries don't collapse into one.
// Returns a sorted comma-list ("1", "2", "1,2,3") or null if nothing found.
export function extractVolume(title: string): string | null {
  const stripped = title
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\[.*?\]/g, " ")
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\bisbn[-: ]*[\dxX-]+\b/g, " ")
    .replace(/\b\d{3,}\b/g, " ")
    .replace(/\b\d+(st|nd|rd|th)\s+(edition|ed|printing|print)\b/g, " ")
    .replace(/\b\d+\s*x\b/g, " ");

  const nums = new Set<number>();
  for (const m of stripped.matchAll(/\b(\d{1,2})\b/g)) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 20) nums.add(n);
  }
  for (const m of stripped.matchAll(/\b([ivx]{2,4})\b/g)) {
    if (m[1] in ROMAN) nums.add(ROMAN[m[1]]);
  }

  if (nums.size === 0) return null;
  return [...nums].sort((a, b) => a - b).join(",");
}

// Returns true if two volume signatures disagree (both set, different).
function volumeVetoes(a: string | null, b: string | null): boolean {
  return a != null && b != null && a !== b;
}

export function groupListings(
  listings: Listing[],
  phashByUrl?: Map<string, bigint>,
  detailsByItemId?: Map<string, ItemDetails>,
): BookGroup[] {
  const n = listings.length;
  if (n === 0) return [];

  const tokens = listings.map((l) => titleTokens(l.title));
  const imgKeys = listings.map((l) => imageKey(l.image));
  const phashes = listings.map((l) =>
    l.image && phashByUrl ? (phashByUrl.get(l.image) ?? null) : null,
  );
  const volumes = listings.map((l) => extractVolume(l.title));
  const details = listings.map((l) => detailsByItemId?.get(l.itemId) ?? null);
  const isbns = details.map((d) => d?.isbn ?? null);

  const dsu = new DSU(n);

  const canMerge = (i: number, j: number): boolean => {
    if (dsu.find(i) === dsu.find(j)) return false;
    const rootI = dsu.find(i);
    const rootJ = dsu.find(j);
    // Veto if any pair across the two clusters has disagreeing ISBNs or volumes.
    for (let a = 0; a < n; a++) {
      if (dsu.find(a) !== rootI) continue;
      for (let b = 0; b < n; b++) {
        if (dsu.find(b) !== rootJ) continue;
        if (isbns[a] && isbns[b] && isbns[a] !== isbns[b]) return false;
        if (volumeVetoes(volumes[a], volumes[b])) return false;
      }
    }
    return true;
  };

  // Highest-confidence signal: identical ISBN → always merge.
  const byIsbn = new Map<string, number[]>();
  isbns.forEach((isbn, i) => {
    if (!isbn) return;
    const arr = byIsbn.get(isbn) ?? [];
    arr.push(i);
    byIsbn.set(isbn, arr);
  });
  for (const arr of byIsbn.values()) {
    for (let i = 1; i < arr.length; i++) {
      // No canMerge check needed; identical ISBN overrides other signals.
      dsu.union(arr[0], arr[i]);
    }
  }

  // Merge by same image key first — highest-confidence signal.
  const byImg = new Map<string, number[]>();
  imgKeys.forEach((key, i) => {
    if (!key) return;
    const arr = byImg.get(key) ?? [];
    arr.push(i);
    byImg.set(key, arr);
  });
  for (const arr of byImg.values()) {
    for (let i = 1; i < arr.length; i++) {
      if (canMerge(arr[0], arr[i])) dsu.union(arr[0], arr[i]);
    }
  }

  // Merge by perceptual hash (different URLs, same-looking cover).
  for (let i = 0; i < n; i++) {
    if (phashes[i] == null) continue;
    for (let j = i + 1; j < n; j++) {
      if (phashes[j] == null) continue;
      if (hamming(phashes[i]!, phashes[j]!) <= PHASH_THRESHOLD && canMerge(i, j)) {
        dsu.union(i, j);
      }
    }
  }

  // Then merge by fuzzy title (Jaccard).
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (tokens[i].size < 2 || tokens[j].size < 2) continue;
      if (jaccard(tokens[i], tokens[j]) >= JACCARD_THRESHOLD && canMerge(i, j)) {
        dsu.union(i, j);
      }
    }
  }

  // Collect clusters.
  const clusters = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = dsu.find(i);
    const arr = clusters.get(root) ?? [];
    arr.push(i);
    clusters.set(root, arr);
  }

  const pickMode = (values: (string | null)[]): string | null => {
    const counts = new Map<string, number>();
    for (const v of values) {
      if (!v) continue;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    let best: string | null = null;
    let bestCount = 0;
    for (const [v, c] of counts) {
      if (
        c > bestCount ||
        (c === bestCount && best != null && v.length > best.length)
      ) {
        best = v;
        bestCount = c;
      }
    }
    return best;
  };

  const groups: BookGroup[] = [];
  for (const indices of clusters.values()) {
    const bucket = indices.map((i) => listings[i]);
    const bucketDetails = indices.map((i) => details[i]);
    const sortedByPrice = [...bucket].sort(
      (a, b) => parsePrice(a.price) - parsePrice(b.price),
    );
    const cheapest = sortedByPrice[0];
    const prices = sortedByPrice
      .map((l) => parsePrice(l.price))
      .filter(Number.isFinite);

    const representativeTitle = [...bucket].sort(
      (a, b) => a.title.length - b.title.length,
    )[0].title;

    const canonicalTitle = pickMode(bucketDetails.map((d) => d?.title ?? null));
    const author = pickMode(bucketDetails.map((d) => d?.author ?? null));
    const publisher = pickMode(bucketDetails.map((d) => d?.publisher ?? null));
    const year = pickMode(bucketDetails.map((d) => d?.year ?? null));
    const format = pickMode(bucketDetails.map((d) => d?.format ?? null));
    const isbn = pickMode(bucketDetails.map((d) => d?.isbn ?? null));

    const image = bucket.find((l) => l.image)?.image ?? null;
    const normalizedKey = normalizeTitle(canonicalTitle ?? representativeTitle);

    groups.push({
      slug: slugify(normalizedKey),
      normalizedTitle: normalizedKey,
      representativeTitle,
      canonicalTitle,
      author,
      publisher,
      year,
      format,
      isbn,
      image,
      minPrice: prices[0] ?? 0,
      maxPrice: prices[prices.length - 1] ?? 0,
      currency: cheapest.currency,
      count: bucket.length,
      listings: sortedByPrice,
    });
  }

  // Ensure unique slugs. Handles the case where a suffix-derived slug
  // (e.g. "foo-2") collides with another group's natural slug.
  const taken = new Set<string>();
  for (const g of groups) {
    let candidate = g.slug;
    let i = 1;
    while (taken.has(candidate)) {
      candidate = `${g.slug}-${i++}`;
    }
    taken.add(candidate);
    g.slug = candidate;
  }

  return groups.sort((a, b) => a.minPrice - b.minPrice);
}
