import fs from "node:fs";
import path from "node:path";
import { readDiscoverCacheUnfiltered } from "../lib/discover";
import {
  isAcceptableSummary,
  parseGrokRelevancePayload,
  parseGrokSummaryPayload,
  parseSummaryCacheFile,
  parseSummaryRecord,
  readCachedRelevance,
  readCachedSummary,
  readCachedSummaryRecord,
  summaryFingerprint,
  summaryHasForbiddenContent,
  summaryKey,
  classifyBookRelevance,
  ensureBookRelevance,
  ensureBookSummary,
  formatRelevanceSignals,
  formatHeldRelevanceSignals,
  keepSummaryReview,
  clearSummaryMemoryForTests,
  cachedRelevanceIsCurrent,
  relevanceNeedsRedo,
  RELEVANCE_CACHE_VERSION,
  RELEVANCE_SYSTEM_PROMPT,
  RELEVANCE_TITLE_SYSTEM_PROMPT,
  SUMMARY_SYSTEM_PROMPT,
} from "../lib/book-summary";
import { isQueuedRelevance, readRelevanceReviewQueue } from "../lib/relevance-review";
import { isHeldForRelevanceReview } from "../lib/public-visibility";
import { setGrokCompleterForTests } from "../lib/xai";
import {
  formatGroundedFacts,
  groundedFactsLeakMarketplaceSignals,
  hasEnoughBibliographicFacts,
  isbnCandidates,
  trovesCacheSource,
} from "../lib/book-sources";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  const entries = readDiscoverCacheUnfiltered();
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

  const listing = {
    name: "Aaron Betsky",
    slug: "architecture-matters",
    category: "Theorists, Critics & Historians",
    title: "Architecture Matters",
    author: "Aaron Betsky",
    publisher: "Thames & Hudson",
    year: "2017",
    isbn: "0500519080",
    price: "13.05",
    currency: "USD",
    itemId: "1234567890",
    url: "https://www.ebay.com/itm/1234567890",
    listings: [
      {
        itemId: "1234567890",
        url: "https://www.ebay.com/itm/1234567890",
      },
      {
        itemId: "0987654321",
        url: "https://www.ebay.com/itm/0987654321",
      },
    ],
  };
  const facts = {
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
  };
  for (const entry of entries) {
    const entryPayload = formatGroundedFacts(entry, {
      ...facts,
      title: entry.title,
    });
    assert(
      !groundedFactsLeakMarketplaceSignals(entryPayload, entry),
      `prompt payload leaked marketplace signals for ${entry.slug}`,
    );
    if (entry.category && /[,&]| /.test(entry.category)) {
      assert(
        !entryPayload.includes(entry.category),
        `prompt payload included internal category for ${entry.slug}`,
      );
    }
    if (entry.price && entry.currency) {
      assert(
        !entryPayload.includes(`${entry.currency} ${entry.price}`),
        `prompt payload included listing price for ${entry.slug}`,
      );
    }
  }

  const payload = formatGroundedFacts(listing, facts);
  assert(
    !groundedFactsLeakMarketplaceSignals(payload, listing),
    "Grok prompt payload should omit listing price and internal category",
  );
  assert(!payload.includes("13.05"), "prompt payload must not include listing price");
  assert(!payload.includes("USD"), "prompt payload must not include listing currency");
  assert(
    !payload.includes("Theorists, Critics & Historians"),
    "prompt payload must not include internal category names",
  );
  assert(!/category\s*:/i.test(payload), "prompt payload must not include a category field");
  assert(!/listing price/i.test(payload), "prompt payload must not mention listing price");
  assert(!/listing count/i.test(payload), "prompt payload must not mention listing count");
  assert(
    !payload.includes("0987654321") && !payload.includes("1234567890"),
    "prompt payload must not include individual listing ids",
  );
  assert(!/current catalogue/i.test(payload), "prompt payload must not mention the catalogue");
  assert(payload.includes("Architecture Matters"), "prompt payload should keep the book title");
  assert(payload.includes("Thames & Hudson"), "prompt payload should keep verified publisher");
  assert(
    payload.includes("not proof of the edition of any copy for sale"),
    "publish dates should be framed as work or edition records, not the listed copy",
  );
  assert(
    !summaryFingerprint(listing).includes("Theorists"),
    "summary fingerprint should not depend on internal category",
  );
  assert(
    !summaryFingerprint(listing).includes("13.05"),
    "summary fingerprint should not depend on listing price",
  );
  assert(
    !trovesCacheSource(listing).fields.includes("price") &&
      !trovesCacheSource(listing).fields.includes("category") &&
      !trovesCacheSource(listing).fields.includes("listing"),
    "summary provenance should not record price, category, or listing as grounding fields",
  );
  assert(
    /never mention prices/i.test(SUMMARY_SYSTEM_PROMPT) &&
      /never mention internal shop category names/i.test(SUMMARY_SYSTEM_PROMPT) &&
      /never claim that any copy currently for sale is a first edition/i.test(
        SUMMARY_SYSTEM_PROMPT,
      ),
    "system prompt should forbid prices, categories, and listed-copy edition claims",
  );

  const leakedPrice =
    "The 1843 first edition of this work appears in the current catalogue at USD 13.05.";
  const leakedCategory =
    "It matters to architects and designers for its criticism, and is listed under theorists and critics.";
  const leakedEdition =
    "This copy is a first edition from 1843 and remains a landmark of architectural theory.";
  const cleanNote =
    "Architecture Matters, Aaron Betsky's 2017 Thames & Hudson essay, argues that buildings shape civic life as much as they shelter it. The book remains a compact primer for readers who want criticism tied to lived cities rather than isolated monuments.";
  const workLevelEditionNote =
    "First published in 1843, this treatise remains a foundational text for readers of architectural theory. Later reprints kept its argument about building, ornament, and civic life in circulation.";

  assert(
    summaryHasForbiddenContent(leakedPrice),
    "summaries must not quote listing prices or catalogue placement",
  );
  assert(
    summaryHasForbiddenContent(leakedCategory),
    "summaries must not mention internal category names",
  );
  assert(
    summaryHasForbiddenContent(leakedEdition),
    "summaries must not claim the listed copy is a first edition",
  );
  assert(
    !summaryHasForbiddenContent(cleanNote),
    "a grounded note about the work itself should pass leak checks",
  );
  assert(
    !summaryHasForbiddenContent(workLevelEditionNote),
    "collectibility notes about the work or its editions in general should be allowed",
  );
  assert(!isAcceptableSummary(leakedPrice), "priced catalogue notes should be rejected");
  assert(!isAcceptableSummary(leakedCategory), "category notes should be rejected");
  assert(isAcceptableSummary(cleanNote), "a clean bookshop note should be accepted");
  assert(
    isAcceptableSummary(workLevelEditionNote),
    "a work-level first-publication note should be accepted",
  );

  const grokJson = JSON.stringify({
    summary: cleanNote,
    relevance: "relevant",
    relevanceReason:
      "Architecture criticism by the matched theorist, grounded in the retrieved description.",
  });
  const parsedGrok = parseGrokSummaryPayload(grokJson);
  assert(parsedGrok?.summary === cleanNote, "JSON summary text should parse");
  assert(parsedGrok?.relevance === "relevant", "JSON relevance should parse");
  assert(
    parsedGrok?.relevanceReason.includes("matched theorist"),
    "JSON relevanceReason should parse",
  );

  const fenced = parseGrokSummaryPayload(
    "```json\n" +
      JSON.stringify({
        summary: cleanNote,
        relevance: "irrelevant",
        relevanceReason:
          "Fiction novel by a different author sharing the same surname, unrelated to architecture or design.",
      }) +
      "\n```",
  );
  assert(fenced?.relevance === "irrelevant", "fenced JSON relevance should parse");

  const leakedJson = parseGrokSummaryPayload(
    JSON.stringify({
      summary: leakedPrice,
      relevance: "relevant",
      relevanceReason: "Looks like an architecture book from the retrieved sources.",
    }),
  );
  assert(leakedJson === null, "JSON summaries that leak prices should be rejected");

  const unknownJson = parseGrokSummaryPayload(
    JSON.stringify({
      summary: "UNKNOWN",
      relevance: "uncertain",
      relevanceReason: "Retrieved sources are too thin to identify the work.",
    }),
  );
  assert(unknownJson === null, "UNKNOWN summaries should not be cached");

  const missingRelevance = parseGrokSummaryPayload(
    JSON.stringify({ summary: cleanNote }),
  );
  assert(
    missingRelevance === null,
    "Grok JSON without relevance fields should be rejected",
  );

  const legacyRecord = parseSummaryRecord({
    text: cleanNote,
    fingerprint: "legacy-fingerprint",
    generatedAt: "2026-12-01T00:00:00.000Z",
    sources: [],
  });
  assert(legacyRecord?.text === cleanNote, "legacy summaries without relevance should parse");
  assert(
    legacyRecord?.relevance === undefined,
    "legacy summaries should remain valid without relevance fields",
  );

  const classifiedRecord = parseSummaryRecord({
    text: cleanNote,
    fingerprint: "classified-fingerprint",
    generatedAt: "2026-12-23T00:00:00.000Z",
    sources: [],
    relevance: "uncertain",
    relevanceReason: "The matched publisher is in scope, but the title looks off-topic.",
  });
  assert(
    classifiedRecord?.relevance === "uncertain",
    "classified summaries should keep relevance",
  );
  assert(
    classifiedRecord?.relevanceReason?.includes("off-topic"),
    "classified summaries should keep relevanceReason",
  );

  const cacheFile = parseSummaryCacheFile({
    updatedAt: null,
    summaries: {
      "Aaron Betsky::architecture-matters": {
        text: cleanNote,
        fingerprint: "legacy-fingerprint",
        generatedAt: "2026-12-01T00:00:00.000Z",
        sources: [],
      },
      "Luster::luster-a-novel": {
        text: cleanNote,
        fingerprint: "classified-fingerprint",
        generatedAt: "2026-12-23T00:00:00.000Z",
        sources: [],
        relevance: "irrelevant",
        relevanceReason:
          "Fiction novel unrelated to architecture, design, or the matched publisher list.",
      },
    },
  });
  assert(
    cacheFile.summaries["Aaron Betsky::architecture-matters"]?.relevance ===
      undefined,
    "cache parsing should keep legacy entries without relevance",
  );
  assert(
    cacheFile.summaries["Luster::luster-a-novel"]?.relevance === "irrelevant",
    "cache parsing should keep classified relevance fields",
  );

  assert(
    isQueuedRelevance("irrelevant") && isQueuedRelevance("uncertain"),
    "irrelevant and uncertain books should enter the review queue",
  );
  assert(
    !isQueuedRelevance("relevant") && !isQueuedRelevance("irrelevant", "kept"),
    "relevant or kept books should stay out of the review queue",
  );

  assert(
    /"relevance"/.test(SUMMARY_SYSTEM_PROMPT) &&
      /relevanceReason/.test(SUMMARY_SYSTEM_PROMPT) &&
      /architecture, urbanism and cities, landscape architecture/i.test(
        SUMMARY_SYSTEM_PROMPT,
      ) &&
      /unrelated novels, cookbooks, self-help, sports/i.test(SUMMARY_SYSTEM_PROMPT),
    "system prompt should request relevance classification and define Troves scope",
  );

  const rejectedWithVerdict = JSON.stringify({
    summary: leakedPrice,
    relevance: "irrelevant",
    relevanceReason:
      "The listing is a cookbook unrelated to architecture or the matched architect.",
  });
  assert(
    parseGrokSummaryPayload(rejectedWithVerdict) === null,
    "a leaked summary should still be rejected",
  );
  assert(
    parseGrokRelevancePayload(rejectedWithVerdict)?.relevance === "irrelevant",
    "a valid relevance verdict should survive a rejected summary",
  );

  const relevanceOnly = parseSummaryRecord({
    text: "",
    fingerprint: "relevance-only-fingerprint",
    generatedAt: "2026-12-29T00:00:00.000Z",
    sources: [],
    relevance: "uncertain",
    relevanceReason:
      "The catalogue metadata is too thin to tell whether this item is in scope.",
  });
  assert(
    relevanceOnly?.relevance === "uncertain" && relevanceOnly.text === "",
    "relevance-only cache records should parse without summary text",
  );
  assert(
    parseSummaryRecord({
      text: "",
      fingerprint: "empty-without-verdict",
      generatedAt: "2026-12-29T00:00:00.000Z",
      sources: [],
    }) === null,
    "empty records without a verdict should still be rejected",
  );

  const duke = entries.find(
    (entry) => entry.slug === "the-duke-of-brooklyn-a-novel",
  );
  const cookbook = entries.find(
    (entry) => entry.slug === "tell-your-neighbor-cookbook-wmfr-1230-high-point",
  );
  const womenInWhite = entries.find(
    (entry) => entry.slug === "the-women-in-white-a-novel",
  );
  const promo = entries.find(
    (entry) =>
      entry.name === "Marshall McLuhan" &&
      entry.title === "Follow image 2 to get 40% off",
  );
  assert(
    duke && cookbook && womenInWhite && promo,
    "named off-topic and promotional examples should exist in the discover cache",
  );

  const dukeSignals = formatRelevanceSignals(duke);
  assert(
    !dukeSignals.includes("Catalogue name") &&
      !dukeSignals.includes("Catalogue category") &&
      !dukeSignals.includes("Collectives & Movements"),
    "relevance signals should not send catalogue name or category as content evidence",
  );
  assert(
    dukeSignals.includes("The Duke of Brooklyn"),
    "relevance signals should include the catalogue title",
  );
  assert(
    dukeSignals.indexOf("Catalogue title:") <
      dukeSignals.indexOf("Author metadata, may be wrong:"),
    "relevance signals should present the catalogue title before author metadata",
  );
  assert(
    Boolean(duke.listingTitle) && dukeSignals.includes(duke.listingTitle ?? ""),
    "relevance signals should include the listing headline when it is stored",
  );
  assert(
    Boolean(duke.author) &&
      dukeSignals.indexOf("Listing headline:") <
        dukeSignals.indexOf("Author metadata, may be wrong:"),
    "relevance signals should present the listing headline before author metadata",
  );
  assert(
    !dukeSignals.includes(duke.price) && !/listing price/i.test(dukeSignals),
    "relevance signals must not include listing prices",
  );
  assert(
    /name or surname alone is not evidence/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /promotional or coupon listings/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /set relevance to uncertain when the title and listing headline are too thin/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /mismatch must not make an in-scope book irrelevant/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /match must not make an off-topic book relevant/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /do not invent plot, genre, authorship, or subject facts/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /fashion design/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /general philosophy/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /typography/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /jewelry design/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /do not use uncertain merely because metadata fields conflict/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /read the catalogue title and listing headline first/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /mainly about its design/i.test(RELEVANCE_SYSTEM_PROMPT) &&
      /general travel guides and magazines are off-topic/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ) &&
      /do not use a catalogue name or category as evidence/i.test(
        RELEVANCE_SYSTEM_PROMPT,
      ),
    "relevance prompt should judge the book itself, reject invented facts, and hold unclear philosophy",
  );
  assert(
    /title and listing headline/i.test(RELEVANCE_TITLE_SYSTEM_PROMPT) &&
      /do not set relevance to relevant even when the listing headline names a real book/i.test(
        RELEVANCE_TITLE_SYSTEM_PROMPT,
      ),
    "held-title second look should judge from title and headline and keep promotional titles held",
  );
  assert(
    /connected to the matched name/i.test(SUMMARY_SYSTEM_PROMPT) === false &&
      /mismatch must not make an in-scope book irrelevant/i.test(
        SUMMARY_SYSTEM_PROMPT,
      ) &&
      /do not invent plot, genre, authorship, or subject facts/i.test(
        SUMMARY_SYSTEM_PROMPT,
      ),
    "summary relevance rules should use the same book-itself judgment",
  );

  const wigglesworth = entries.find(
    (entry) => entry.slug === "the-everyday-and-architecture",
  );
  const rykwert = entries.find(
    (entry) =>
      entry.slug ===
      "seduction-of-place-the-city-in-the-twenty-first-century-and-beyond",
  );
  const spaceDrawing = entries.find((entry) => entry.slug === "space-drawing");
  assert(
    wigglesworth && rykwert && spaceDrawing,
    "conflicting-signal examples should exist in the discover cache",
  );
  const wigglesworthSignals = formatRelevanceSignals(wigglesworth);
  assert(
    wigglesworthSignals.includes("The Everyday and Architecture") &&
      wigglesworthSignals.includes("Smith Wigglesworth") &&
      Boolean(wigglesworth.listingTitle) &&
      wigglesworthSignals.includes(wigglesworth.listingTitle ?? ""),
    "relevance signals should keep conflicting title, author, and listing headline fields",
  );
  const rykwertSignals = formatRelevanceSignals(rykwert);
  assert(
    rykwertSignals.includes("Seduction of Place") &&
      rykwertSignals.includes("Chris Ware") &&
      Boolean(rykwert.listingTitle) &&
      rykwertSignals.includes(rykwert.listingTitle ?? ""),
    "relevance signals should keep a conflicting author beside the catalogue title",
  );
  const drawingSignals = formatRelevanceSignals(spaceDrawing);
  assert(
    drawingSignals.includes("SPACE DRAWING") &&
      Boolean(spaceDrawing.listingTitle) &&
      drawingSignals.includes(spaceDrawing.listingTitle ?? ""),
    "relevance signals should include a listing headline that identifies the work",
  );
  assert(
    /may be wrong/i.test(wigglesworthSignals) &&
      /must not override a clear in-scope title/i.test(wigglesworthSignals) &&
      /do not invent facts/i.test(wigglesworthSignals),
    "relevance input should treat author metadata as fallible and avoid invented facts",
  );
  const algarve = entries.find(
    (entry) =>
      entry.slug ===
      "algarve-merian-heft-2-21-jahrgang-lino-raul-luis-forjaz-trigueiros-h",
  );
  assert(algarve, "the travel-magazine example should exist in the discover cache");
  const algarveSignals = formatRelevanceSignals(algarve);
  assert(
    algarveSignals.includes(algarve.title) &&
      !algarveSignals.includes("Catalogue name") &&
      /personal name inside the title or headline/i.test(algarveSignals),
    "a travel listing that embeds a catalogue name should not send that name as a separate content field",
  );
  const heldRykwertSignals = formatHeldRelevanceSignals(rykwert);
  assert(
    heldRykwertSignals.includes("Seduction of Place") &&
      Boolean(rykwert.listingTitle) &&
      heldRykwertSignals.includes(rykwert.listingTitle ?? ""),
    "held second-look input should keep the title and listing headline",
  );
  assert(
    !heldRykwertSignals.includes("Chris Ware") &&
      !heldRykwertSignals.includes("Catalogue name") &&
      !heldRykwertSignals.includes("Author metadata"),
    "held second-look input should omit conflicting author and catalogue-name fields",
  );

  const summariesPath = path.join(process.cwd(), "data", "book-summaries.json");
  const originalSummaries = fs.readFileSync(summariesPath, "utf8");
  const grokCalls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("openlibrary.org") || url.includes("googleapis.com")) {
      return new Response("{}", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    fs.writeFileSync(
      summariesPath,
      JSON.stringify({ updatedAt: null, summaries: {} }, null, 2),
    );
    clearSummaryMemoryForTests();

    setGrokCompleterForTests(async (options) => {
      grokCalls.push(options.system);
      if (options.system === SUMMARY_SYSTEM_PROMPT) {
        return JSON.stringify({
          summary: leakedPrice,
          relevance: "relevant",
          relevanceReason:
            "The retrieved sources describe an architecture monograph by the matched author.",
        });
      }
      const user = options.user.toLowerCase();
      if (user.includes("follow image 2 to get 40% off")) {
        return JSON.stringify({
          relevance: "irrelevant",
          relevanceReason:
            "The catalogue title is a promotional discount instruction rather than a book.",
        });
      }
      if (user.includes("cookbook") || user.includes("a novel")) {
        return JSON.stringify({
          relevance: "irrelevant",
          relevanceReason:
            "The title is an off-topic novel or cookbook, and a shared catalogue name is not evidence of relevance.",
        });
      }
      return JSON.stringify({
        relevance: "uncertain",
        relevanceReason:
          "The available catalogue metadata is too thin to confirm Troves relevance.",
      });
    });

    const dukeSummary = await ensureBookSummary(duke, { requireRelevance: true });
    assert(dukeSummary === null, "a book without bibliographic facts should not invent a summary");
    assert(
      readCachedSummary(duke) === null,
      "pages should not receive an empty or invented summary",
    );
    assert(
      readCachedRelevance(duke)?.relevance === "irrelevant",
      "the Duke of Brooklyn novel should receive a separate irrelevant verdict",
    );
    assert(
      isHeldForRelevanceReview(duke),
      "an irrelevant book without a summary should be held for review",
    );

    await ensureBookSummary(cookbook, { requireRelevance: true });
    await ensureBookSummary(womenInWhite, { requireRelevance: true });
    await ensureBookSummary(promo, { requireRelevance: true });
    assert(
      readCachedRelevance(cookbook)?.relevance === "irrelevant",
      "the Wes Jones cookbook should be classified from title metadata",
    );
    assert(
      readCachedRelevance(womenInWhite)?.relevance === "irrelevant",
      "the Sarah Whiting novel should be classified from title metadata",
    );
    assert(
      readCachedRelevance(promo)?.relevance === "irrelevant",
      "the Marshall McLuhan promotional listing should be caught",
    );

    const queue = readRelevanceReviewQueue();
    for (const example of [duke, cookbook, womenInWhite, promo]) {
      const item = queue.find((entry) => entry.name === example.name);
      assert(item, `${example.name} should appear in the admin relevance queue`);
      assert(item.summary === null, `${example.name} should queue without an empty summary`);
      assert(item.ebayHref, `${example.name} should link to the original eBay details page`);
      assert(item.ebayExact, `${example.name} should use the exact eBay item URL`);
    }

    const callsAfterFirstPass = grokCalls.length;
    await ensureBookRelevance(duke);
    await ensureBookSummary(duke, { requireRelevance: true });
    assert(
      grokCalls.length === callsAfterFirstPass,
      "a current verdict should not be classified again",
    );

    assert(keepSummaryReview(duke), "keep should work for a relevance-only record");
    assert(
      !isHeldForRelevanceReview(duke),
      "a kept relevance-only book should return to the public catalogue",
    );

    const changed = { ...cookbook, title: `${cookbook.title} revised` };
    assert(
      readCachedRelevance(changed) === null,
      "a verdict should go stale when the book title changes",
    );
    assert(
      !isHeldForRelevanceReview(changed),
      "a stale verdict should not keep a changed book hidden before reclassification",
    );

    const currentNote = {
      ...relevantFixture(entries),
    };
    fs.writeFileSync(
      summariesPath,
      JSON.stringify(
        {
          updatedAt: "2026-12-29T00:00:00.000Z",
          summaries: {
            [summaryKey(currentNote.book)]: currentNote.record,
          },
        },
        null,
        2,
      ),
    );
    clearSummaryMemoryForTests();
    grokCalls.length = 0;
    const reused = await ensureBookSummary(currentNote.book, {
      requireRelevance: true,
    });
    assert(
      reused === currentNote.record.text,
      "a current summary should be reused",
    );
    assert(
      grokCalls.length === 0,
      "warmup should not regenerate a current summary that already has a verdict",
    );

    const summaryWithoutVerdict = {
      ...currentNote.record,
      relevance: undefined,
      relevanceReason: undefined,
    };
    fs.writeFileSync(
      summariesPath,
      JSON.stringify(
        {
          updatedAt: "2026-12-29T00:00:00.000Z",
          summaries: {
            [summaryKey(currentNote.book)]: summaryWithoutVerdict,
          },
        },
        null,
        2,
      ),
    );
    clearSummaryMemoryForTests();
    grokCalls.length = 0;
    const keptNote = await ensureBookSummary(currentNote.book, {
      requireRelevance: true,
    });
    assert(
      keptNote === currentNote.record.text,
      "filling a missing verdict should keep the current summary text",
    );
    assert(
      grokCalls.length === 2 &&
        grokCalls[0] === RELEVANCE_SYSTEM_PROMPT &&
        grokCalls[1] === RELEVANCE_TITLE_SYSTEM_PROMPT,
      "a held first verdict on a current summary should get one title-only second look",
    );
    assert(
      readCachedRelevance(currentNote.book)?.relevance === "uncertain",
      "the separate relevance call should store a verdict on the existing summary",
    );

    const redoBook = wigglesworth;
    fs.writeFileSync(
      summariesPath,
      JSON.stringify(
        {
          updatedAt: "2026-12-29T00:00:00.000Z",
          summaries: {
            [summaryKey(redoBook)]: {
              text: "",
              fingerprint: summaryFingerprint(redoBook),
              generatedAt: "2026-12-29T18:00:00.000Z",
              sources: [],
              relevance: "irrelevant",
              relevanceReason:
                "Author metadata does not match the catalogue name, so the book was treated as off-topic.",
              reviewDecision: "kept",
              reviewedAt: "2026-12-29T18:05:00.000Z",
            },
            [summaryKey(cookbook)]: {
              text: "",
              fingerprint: summaryFingerprint(cookbook),
              generatedAt: "2026-12-29T18:00:00.000Z",
              sources: [],
              relevance: "irrelevant",
              relevanceReason:
                "Cookbook title with a shared catalogue name, held by the first title listing check.",
            },
            [summaryKey(currentNote.book)]: currentNote.record,
          },
        },
        null,
        2,
      ),
    );
    clearSummaryMemoryForTests();
    assert(
      relevanceNeedsRedo(readCachedSummaryRecord(redoBook)),
      "a first-branch relevance-only verdict should need one redo",
    );
    assert(
      !cachedRelevanceIsCurrent(redoBook),
      "an old title/listing verdict should not count as current",
    );
    assert(
      isHeldForRelevanceReview(cookbook),
      "a held title/listing verdict should stay hidden while the redo is pending",
    );
    assert(
      !isHeldForRelevanceReview(redoBook),
      "a Keep decision should still publish a book while its verdict awaits redo",
    );
    assert(
      !relevanceNeedsRedo(readCachedSummaryRecord(currentNote.book)),
      "a grounded summary verdict should not be redone by the title/listing pass",
    );

    grokCalls.length = 0;
    setGrokCompleterForTests(async (options) => {
      grokCalls.push(options.system);
      return JSON.stringify({
        relevance: "relevant",
        relevanceReason:
          "The catalogue title and listing headline describe an architecture book.",
      });
    });
    const redone = await ensureBookRelevance(redoBook);
    assert(redone?.relevance === "relevant", "the redo should store the new verdict");
    assert(
      grokCalls.length === 1 && grokCalls[0] === RELEVANCE_SYSTEM_PROMPT,
      "the redo should classify once with the book-itself prompt",
    );
    const redoneRecord = readCachedSummaryRecord(redoBook);
    assert(
      redoneRecord?.relevanceVersion === RELEVANCE_CACHE_VERSION,
      "the redo should stamp the current relevance version",
    );
    assert(
      redoneRecord?.reviewDecision === "kept",
      "the redo should preserve an existing Keep decision",
    );
    assert(
      readCachedSummary(currentNote.book) === currentNote.record.text,
      "redoing title/listing verdicts should not wipe a grounded summary",
    );

    grokCalls.length = 0;
    await ensureBookRelevance(redoBook);
    await ensureBookSummary(redoBook, { requireRelevance: true });
    assert(
      grokCalls.length === 0,
      "a redone title/listing verdict should not be classified again",
    );

    setGrokCompleterForTests(async () => null);
    const pendingHold = {
      ...cookbook,
    };
    fs.writeFileSync(
      summariesPath,
      JSON.stringify(
        {
          updatedAt: "2026-12-29T00:00:00.000Z",
          summaries: {
            [summaryKey(pendingHold)]: {
              text: "",
              fingerprint: summaryFingerprint(pendingHold),
              generatedAt: "2026-12-29T18:00:00.000Z",
              sources: [],
              relevance: "irrelevant",
              relevanceReason:
                "Cookbook title with a shared catalogue name, held by the first title listing check.",
            },
          },
        },
        null,
        2,
      ),
    );
    clearSummaryMemoryForTests();
    const failedRedo = await ensureBookRelevance(pendingHold);
    assert(
      failedRedo?.relevance === "irrelevant",
      "a failed redo should keep the previous held verdict",
    );
    assert(
      isHeldForRelevanceReview(pendingHold),
      "a held book should stay hidden if the redo call fails",
    );

    fs.writeFileSync(
      summariesPath,
      JSON.stringify({ updatedAt: null, summaries: {} }, null, 2),
    );
    clearSummaryMemoryForTests();
    grokCalls.length = 0;
    setGrokCompleterForTests(async (options) => {
      grokCalls.push(options.system);
      if (options.system === RELEVANCE_TITLE_SYSTEM_PROMPT) {
        return JSON.stringify({
          relevance: "relevant",
          relevanceReason:
            "The catalogue title and listing headline describe a city and architecture book.",
        });
      }
      return JSON.stringify({
        relevance: "irrelevant",
        relevanceReason:
          "The author metadata does not match the catalogue name.",
      });
    });
    const rescued = await classifyBookRelevance(rykwert);
    assert(
      rescued?.relevance === "relevant",
      "a title-only second look should be able to publish a held in-scope book",
    );
    assert(
      grokCalls.length === 2 &&
        grokCalls[0] === RELEVANCE_SYSTEM_PROMPT &&
        grokCalls[1] === RELEVANCE_TITLE_SYSTEM_PROMPT,
      "a held first verdict should trigger exactly one title-only second look",
    );

    grokCalls.length = 0;
    setGrokCompleterForTests(async (options) => {
      grokCalls.push(options.system);
      if (options.system === RELEVANCE_TITLE_SYSTEM_PROMPT) {
        return JSON.stringify({
          relevance: "irrelevant",
          relevanceReason: "The catalogue title identifies the item as a novel.",
        });
      }
      return JSON.stringify({
        relevance: "irrelevant",
        relevanceReason: "The catalogue title identifies the item as a novel.",
      });
    });
    const stillHeld = await classifyBookRelevance(duke);
    assert(
      stillHeld?.relevance === "irrelevant",
      "a title-only second look should keep a clearly off-topic book held",
    );

    setGrokCompleterForTests(async () => null);
    const transient = {
      ...womenInWhite,
      slug: `${womenInWhite.slug}-transient-check`,
      title: `${womenInWhite.title} transient`,
    };
    const transientVerdict = await ensureBookRelevance(transient);
    assert(
      transientVerdict === null,
      "a transient Grok failure should leave the book unclassified for the next run",
    );
  } finally {
    setGrokCompleterForTests(null);
    globalThis.fetch = originalFetch;
    fs.writeFileSync(summariesPath, originalSummaries);
    clearSummaryMemoryForTests();
  }

  console.log(
    `ok: ${entries.length} summary keys, cache reads, missing-key degradation, marketplace leak guards, and relevance parsing`,
  );
}

function relevantFixture(entries: ReturnType<typeof readDiscoverCacheUnfiltered>) {
  const book = entries.find((entry) => entry.name === "Aaron Betsky");
  if (!book) throw new Error("Aaron Betsky fixture should exist");
  return {
    book,
    record: {
      text: "Architecture Matters, Aaron Betsky's 2017 Thames & Hudson essay, argues that buildings shape civic life as much as they shelter it. The book remains a compact primer for readers who want criticism tied to lived cities rather than isolated monuments.",
      fingerprint: summaryFingerprint(book),
      generatedAt: "2026-12-23T00:00:00.000Z",
      sources: [],
      relevance: "relevant" as const,
      relevanceReason:
        "Architecture criticism by the matched theorist, grounded in the retrieved description.",
    },
  };
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
