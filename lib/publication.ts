import { ARCHITECT_ENTRIES } from "./architects";

const PUBLICATION_NAMES = new Set(
  ARCHITECT_ENTRIES.filter((e) => e.category === "Publications").map((e) =>
    e.name.toLowerCase(),
  ),
);

// Single-word publication names that are also ordinary words, surnames, or
// place names. Title fallback for these must look like that periodical or
// imprint, not any book that happens to contain the word.
const AMBIGUOUS_PUBLICATION_NAMES = new Set([
  "assemblage",
  "batsford",
  "baumeister",
  "detail",
  "jovis",
  "mark",
  "maxxi",
  "pin up",
  "praxis",
  "projeto",
  "quodlibet",
  "space",
  "tectonica",
  "traces",
  "turner",
]);

const PERIODICAL_MARKERS =
  /\b(magazine|journal|heft|issue|vol|volume|nr|no|revue|zeitschrift|jahrbuch|arbok|yearbook|quarterly)\b/;
const YEAR = /\b(?:19|20)\d{2}\b/;
const ISSUE_NUMBER = /^(?:\d{1,4}(?:[\/.-]\d{1,4})?)$/;

export function isPublication(name: string): boolean {
  return PUBLICATION_NAMES.has(name.toLowerCase());
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Word-boundary phrase match. "any" won't match inside "many" or "company",
// and "pie books" won't match "easy pie recipes".
function wordPhraseMatch(haystack: string, needle: string): boolean {
  const h = normalize(haystack);
  const n = normalize(needle);
  if (!h || !n) return false;
  return new RegExp(`\\b${escapeRegex(n)}\\b`).test(h);
}

// Publisher match using word-boundary. Rejects "Any" matching "Page Street Publishing Company".
export function publisherMatches(
  publisher: string | null | undefined,
  publicationName: string,
): boolean {
  if (!publisher) return false;
  return wordPhraseMatch(publisher, publicationName);
}

function remainderLooksLikeIssue(remainder: string): boolean {
  if (!remainder) return true;
  if (PERIODICAL_MARKERS.test(remainder) || YEAR.test(remainder)) return true;
  const tokens = remainder.split(" ").filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => ISSUE_NUMBER.test(token));
}

// Single-word publication names such as "Detail" or "Space" are ordinary
// English words. A title fallback may accept them only when the listing is
// actually that periodical, not a novel or another book that merely contains
// the word.
function titleLooksLikePublication(
  publicationName: string,
  title: string,
): boolean {
  const t = normalize(title);
  const n = normalize(publicationName);
  if (!t || !n || !wordPhraseMatch(title, publicationName)) return false;

  if (!AMBIGUOUS_PUBLICATION_NAMES.has(n)) return true;

  const leading = new RegExp(`^(?:\\d{1,8}\\s+)?${escapeRegex(n)}(?:\\s+|$)`);
  if (leading.test(t)) {
    return remainderLooksLikeIssue(t.replace(leading, "").trim());
  }

  return (
    new RegExp(`\\b(?:edition|editions)\\s+${escapeRegex(n)}\\b`).test(t) ||
    new RegExp(
      `\\b${escapeRegex(n)}\\s+(?:verlag|magazine|journal|publications?)\\b`,
    ).test(t)
  );
}

// Primary signal: publisher metadata names the publication.
// Fallback: for publication names ≥5 chars, the item title identifies that
// publication. A shared ordinary word such as "Detail" in "Minor Detail" is
// not enough. Short names (2G, Any, Log) get no title fallback because they
// false-match too easily.
export function listingMatchesPublication(
  publicationName: string,
  publisher: string | null | undefined,
  title: string | null | undefined,
): boolean {
  if (publisherMatches(publisher, publicationName)) return true;
  const letters = publicationName.replace(/[^a-z0-9]/gi, "");
  if (letters.length >= 5 && title && titleLooksLikePublication(publicationName, title)) {
    return true;
  }
  return false;
}
