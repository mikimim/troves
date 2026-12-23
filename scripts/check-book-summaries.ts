import { readDiscoverCache } from "../lib/discover";
import {
  readCachedSummary,
  summaryFingerprint,
  summaryKey,
  ensureBookSummary,
} from "../lib/book-summary";
import {
  hasEnoughBibliographicFacts,
  isbnCandidates,
} from "../lib/book-sources";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  const entries = readDiscoverCache();
  assert(entries.length > 0, "discover cache should not be empty");

  const keys = new Set<string>();
  for (const entry of entries) {
    const key = summaryKey(entry);
    assert(!keys.has(key), `duplicate summary key ${key}`);
    keys.add(key);
    assert(
      summaryFingerprint(entry).includes(entry.title),
      `fingerprint should include title for ${entry.slug}`,
    );
  }

  const sample = entries[0];
  const before = readCachedSummary(sample);
  const uncached = {
    ...sample,
    slug: `${sample.slug}-summary-check-missing`,
    title: `${sample.title} (summary check)`,
  };
  assert(
    readCachedSummary(uncached) === null,
    "an unknown fingerprint should miss the summary cache",
  );

  const previousKey = process.env.XAI_API_KEY;
  delete process.env.XAI_API_KEY;
  const missingKey = await ensureBookSummary(uncached);
  if (previousKey) process.env.XAI_API_KEY = previousKey;

  assert(
    missingKey === null,
    "missing API key should skip generation instead of throwing",
  );
  assert(
    readCachedSummary(sample) === before,
    "a cache miss for another book should not disturb an existing summary",
  );
  assert(
    readCachedSummary(uncached) === null,
    "a failed generation should not write a summary",
  );

  assert(
    isbnCandidates("050051908").includes("0500519080"),
    "9-digit cached ISBNs should gain an ISBN-10 check digit",
  );
  assert(
    hasEnoughBibliographicFacts({
      title: "Architecture Matters",
      authors: ["Aaron Betsky"],
      publishers: ["Thames & Hudson"],
      publishDate: "2017",
      isbn: "0500519080",
      description:
        "Architecture matters. To our cities, to our planet, to our personal lives.",
      subjects: ["Architecture", "Philosophy"],
      pageCount: 144,
      sources: [],
    }),
    "a retrieved description should be enough to ground a summary",
  );
  assert(
    !hasEnoughBibliographicFacts({
      title: "Unknown periodical",
      authors: [],
      publishers: [],
      publishDate: null,
      isbn: null,
      description: null,
      subjects: [],
      pageCount: null,
      sources: [],
    }),
    "thin bibliographic facts should skip summary generation",
  );

  const sparse = entries.find(
    (entry) => !entry.author && !entry.publisher && !entry.year,
  );
  if (sparse) {
    assert(
      summaryKey(sparse).startsWith(`${sparse.name}::`),
      "sparse periodical entries still get a stable summary key",
    );
  }

  console.log(
    `ok: ${entries.length} summary keys, cache reads, and missing-key degradation`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
