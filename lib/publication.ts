import { ARCHITECT_ENTRIES } from "./architects";

const PUBLICATION_NAMES = new Set(
  ARCHITECT_ENTRIES.filter((e) => e.category === "Publications").map((e) =>
    e.name.toLowerCase(),
  ),
);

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

// Primary signal: publisher metadata names the publication.
// Fallback: for publication names ≥5 chars, the item title contains the
// publication name as a word phrase. Short names (2G, Any, Log) get no
// title fallback because they false-match too easily.
export function listingMatchesPublication(
  publicationName: string,
  publisher: string | null | undefined,
  title: string | null | undefined,
): boolean {
  if (publisherMatches(publisher, publicationName)) return true;
  const letters = publicationName.replace(/[^a-z0-9]/gi, "");
  if (letters.length >= 5 && title && wordPhraseMatch(title, publicationName)) {
    return true;
  }
  return false;
}
