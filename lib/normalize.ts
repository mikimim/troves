// Title-normalization helpers. Kept in a separate file (no imports) so client
// components can use them without pulling in sharp via lib/phash.ts.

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

export function slugify(normalized: string): string {
  return normalized.replace(/\s+/g, "-").slice(0, 80) || "book";
}
