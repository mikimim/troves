import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import {
  fetchBibliographicFacts,
  formatGroundedFacts,
  groundedFactsLeakMarketplaceSignals,
  hasEnoughBibliographicFacts,
  trovesCacheSource,
  type BookSourceRecord,
  type TrovesListingSignals,
} from "./book-sources";
import { canCallGrok, completeGrok } from "./xai";
import { writeJsonAtomic } from "./atomic-json";

export type BookSummaryInput = TrovesListingSignals & {
  slug: string;
};

export type BookRelevance = "relevant" | "irrelevant" | "uncertain";

export type SummaryReviewDecision = "kept";

export type SummaryRecord = {
  text: string;
  fingerprint: string;
  generatedAt: string;
  sources: BookSourceRecord[];
  relevance?: BookRelevance;
  relevanceReason?: string;
  // Missing on legacy summary verdicts and on the first title/listing
  // classifier. "2" marks a verdict from the book-itself relevance rules.
  relevanceVersion?: string;
  reviewDecision?: SummaryReviewDecision;
  reviewedAt?: string;
};

export type RelevanceVerdict = {
  relevance: BookRelevance;
  relevanceReason: string;
};

type SummaryCacheFile = {
  updatedAt: string | null;
  summaries: Record<string, SummaryRecord>;
};

export type ParsedGrokSummary = {
  summary: string;
  relevance: BookRelevance;
  relevanceReason: string;
};

const CACHE_PATH = path.join(process.cwd(), "data", "book-summaries.json");
// Bump when prompt, payload, or acceptance rules change so cached notes regenerate.
export const SUMMARY_CACHE_VERSION = "4";
// Bump when the title/listing relevance rules change. Old relevance-only
// verdicts are redone once; grounded summaries are left in place.
export const RELEVANCE_CACHE_VERSION = "4";
const TROVES_SCOPE =
  "architecture, urbanism and cities, landscape architecture, interior design, industrial design, graphic design, typography, product design, fashion design, color, craft, decorative arts, jewelry design, architectural history, theory, and criticism, painting, drawing, sculpture, printmaking, photography, spatial, light, and environmental art, and monographs, journals, or exhibition catalogues about architecture, design, art, artists, or designers";
export const SUMMARY_SYSTEM_PROMPT =
  "You write notes for a curated second-hand architecture and design bookshop. Alongside each note, judge whether the book belongs in Troves. Respond with a single JSON object and no other text, using the keys \"summary\", \"relevance\", and \"relevanceReason\". The summary value must be exactly 2-3 concise sentences in a warm, precise bookshop voice. No fluff and no sales language. Ground every claim ONLY in the retrieved bibliographic sources and verified book metadata provided by the user. Do not add facts from general knowledge, and do not write a generic encyclopedia blurb. Talk about the book or work itself: what it is about and why it matters, using only the retrieved description and subjects. Add a brief collectibility note only when it is tied to verified edition or publisher facts, such as original publication year, publisher, or notable early printings, and frame those facts as being about the work or its editions in general. Never claim that any copy currently for sale is a first edition, a specific printing, or a particular edition. Never mention prices, currencies, listing amounts, or that a book is currently listed or for sale. Never mention internal shop category names, catalogue placement, or phrases such as listed under or in the current catalogue. Vary sentence openings and rhythm from book to book; do not reuse a stock formula such as \"It matters to architects and designers for\". Never invent print runs, edition sizes, scarcity, or rarity. If author, publisher, or year is missing, write around the gap without mentioning that information is missing. If the retrieved sources are not reliable enough to support a factual summary, set summary to UNKNOWN. Troves scope is " +
  TROVES_SCOPE +
  ". Artist books and exhibition catalogues about an artist's or designer's practice are in scope even when the catalogue name is a publisher, editor, or another person. Judge whether the book itself is about architecture, design, art, or artists. The associated catalogue name is context only: a mismatch must not make an in-scope book irrelevant, and a match must not make an off-topic book relevant. Prefer the title, listing headline, description, and subjects over a conflicting author or publisher field. A wrong or mismatched author or publisher is not grounds for irrelevant or uncertain when the title or retrieved sources clearly show an in-scope work. Never cite the associated catalogue name as evidence of what the book contains. A personal or catalogue name appearing in a title or headline is not by itself evidence of subject. A subject counts as design only when the book itself is mainly about its design, not merely because the object was designed. Car, brand, sports, and hobby histories are off-topic unless the book is mainly about design. General travel guides and magazines are off-topic unless the title, headline, or retrieved sources clearly show an architecture, art, or design focus. Set relevance to relevant when the supplied evidence clearly shows the book itself is in that scope. Set relevance to irrelevant when the supplied evidence clearly shows the item is off-topic, including unrelated novels, cookbooks, self-help, sports, generic textbooks, blank journals, calendars, general travel guides and magazines, theology, law, promotional or coupon listings, invitations, and other non-book listings. A shared personal name is not enough to make an off-topic book relevant. Set relevance to uncertain when the title and sources are too thin to tell, or the connection is plausible but unclear. Do not use uncertain merely because author, publisher, or catalogue name disagree with a clear in-scope title. General philosophy, political theory, literary criticism, or social theory with no visible architecture, design, or art connection is uncertain. Do not mark a true Troves architecture, design, or art book as irrelevant merely because the title is unusual or the catalogue name differs. relevanceReason must be one short factual sentence that relies only on the supplied evidence, especially when relevance is irrelevant or uncertain. Do not invent plot, genre, authorship, or subject facts that are not in the sources.";

// Separate from SUMMARY_SYSTEM_PROMPT: this call never writes a summary.
// Catalogue name and category are classification signals only. A shared name
// is not evidence that the book belongs in Troves.
export const RELEVANCE_SYSTEM_PROMPT =
  "You judge whether a catalogue item belongs in Troves, a curated second-hand architecture and design bookshop. Respond with a single JSON object and no other text, using the keys \"relevance\" and \"relevanceReason\". Do not write a summary. Troves scope is " +
  TROVES_SCOPE +
  ". Artist books and exhibition catalogues about an artist's or designer's practice are in scope even when the catalogue name is a publisher, editor, or another person. Judge whether the book itself is about architecture, design, art, or artists. Read the catalogue title and listing headline first. Those two fields are the primary evidence. Author and publisher are secondary and often wrong on second-hand listings. Do not use a catalogue name or category as evidence of what the book contains. A personal or catalogue name appearing in the title or headline is not by itself evidence of subject. If the title or listing headline clearly shows an in-scope work, set relevance to relevant even when author or publisher disagree. Do not mark a book irrelevant or uncertain merely because the author or publisher looks wrong. A mismatch must not make an in-scope book irrelevant, and a match must not make an off-topic book relevant. A name or surname alone is not evidence of relevance: different people and products can share a name. A subject counts as design only when the book itself is mainly about its design, not merely because the object was designed. Car, brand, sports, and hobby histories are off-topic unless the title or headline shows the book is mainly about design. General travel guides and magazines are off-topic unless the title or headline clearly shows an architecture, art, or design focus. Set relevance to relevant when the title or listing headline clearly shows the book itself is in Troves scope. Set relevance to irrelevant when the title or listing headline clearly shows the item is off-topic, including unrelated novels, cookbooks, self-help, sports, generic textbooks, blank journals, calendars, general travel guides and magazines, theology, law, promotional or coupon listings, discount instructions such as follow-image or percent-off titles, invitations, object or hobby histories, and other non-book listings. Set relevance to uncertain when the title and listing headline are too thin to tell, the connection is plausible but unclear, or a promotional catalogue title still has a listing headline that might describe a real in-scope book. Do not use uncertain merely because metadata fields conflict. General philosophy, political theory, literary criticism, or social theory with no visible architecture, design, or art connection is uncertain. Do not mark a true Troves architecture, design, or art book as irrelevant merely because the title is unusual or the catalogue name differs. relevanceReason must be one short factual sentence that relies only on the supplied metadata, especially when relevance is irrelevant or uncertain. Do not invent plot, genre, authorship, or subject facts that are not in the supplied fields.";

// Second look for a held first verdict. Author, publisher, and catalogue name
// are omitted so a bad secondary field cannot keep an in-scope title hidden.
export const RELEVANCE_TITLE_SYSTEM_PROMPT =
  "You judge whether a catalogue item belongs in Troves using only the catalogue title and listing headline. Respond with a single JSON object and no other text, using the keys \"relevance\" and \"relevanceReason\". Do not write a summary. Troves scope is " +
  TROVES_SCOPE +
  ". If the title or listing headline clearly shows an in-scope book, journal, monograph, or exhibition catalogue, set relevance to relevant. A subject counts as design only when the book itself is mainly about its design, not merely because the object was designed. Car, brand, sports, and hobby histories are off-topic unless the title or headline shows the book is mainly about design. General travel guides and magazines are off-topic unless the title or headline clearly shows an architecture, art, or design focus. A personal name appearing in the title or headline is not by itself evidence of subject. If the title clearly shows a novel, cookbook, self-help book, sports item, generic textbook, blank journal, calendar, general travel guide or magazine, theology, law, promotional or coupon listing, invitation, object or hobby history, or other non-book item, set relevance to irrelevant. If the catalogue title is a promotional discount instruction, do not set relevance to relevant even when the listing headline names a real book. Set relevance to uncertain when the title and listing headline are too thin, fields conflict, or the work is general philosophy, political theory, literary criticism, or social theory with no visible architecture, design, or art connection. relevanceReason must be one short factual sentence that relies only on the supplied title and listing headline. Do not invent facts that are not in those fields.";

const DISTINCTIVE_INTERNAL_CATEGORIES = [
  "Theorists, Critics & Historians",
  "Theorists, Critics and Historians",
  "theorists and critics",
  "theorists & critics",
  "Landscape & Urbanism",
  "Landscape and Urbanism",
  "Collectives & Movements",
  "Collectives and Movements",
];

const PRICE_LEAK_PATTERN =
  /(?:\b(?:USD|EUR|GBP|CAD|AUD|JPY)\b)|(?:[$£€¥]\s*\d)|(?:\b\d+[.,]\d{2}\b)|(?:\b(?:currently\s+)?(?:listed|priced|selling|available)\s+at\b)|(?:\blisting price\b)|(?:\bprice(?:d)?\s+(?:of|at)\b)/i;

const CATALOGUE_LEAK_PATTERN =
  /\b(?:current catalogue|in the catalogue|listed under|shop category|internal category)\b/i;

const LISTED_COPY_PATTERN =
  /\b(?:this copy|the listed copy|listed copy|copy for sale|currently for sale|currently listed)\b/i;

const LISTED_EDITION_CLAIM_PATTERN =
  /(?:\b(?:this|the listed|the current|available)\b.{0,48}\b(?:first edition|first printing|specific printing)\b)|(?:\b(?:first edition|first printing|specific printing)\b.{0,48}\b(?:listed|catalogue|for sale|this copy|currently)\b)/i;

const RELEVANCE_VALUES = new Set<BookRelevance>([
  "relevant",
  "irrelevant",
  "uncertain",
]);

const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
let writeChain: Promise<void> = Promise.resolve();

function emptyCache(): SummaryCacheFile {
  return { updatedAt: null, summaries: {} };
}

export function summaryKey(book: Pick<BookSummaryInput, "name" | "slug">): string {
  return `${book.name}::${book.slug}`;
}

export function summaryFingerprint(book: BookSummaryInput): string {
  return [
    SUMMARY_CACHE_VERSION,
    book.name,
    book.slug,
    book.title,
    book.author ?? "",
    book.publisher ?? "",
    book.year ?? "",
    book.isbn ?? "",
  ].join("\t");
}

export function summaryHasForbiddenContent(text: string): boolean {
  const haystack = text.trim();
  if (!haystack) return true;
  if (PRICE_LEAK_PATTERN.test(haystack)) return true;
  if (CATALOGUE_LEAK_PATTERN.test(haystack)) return true;
  if (LISTED_COPY_PATTERN.test(haystack)) return true;
  if (LISTED_EDITION_CLAIM_PATTERN.test(haystack)) return true;
  const lower = haystack.toLowerCase();
  return DISTINCTIVE_INTERNAL_CATEGORIES.some((category) =>
    lower.includes(category.toLowerCase()),
  );
}

export function isAcceptableSummary(text: string): boolean {
  return cleanSummary(text) !== null;
}

export function isBookRelevance(value: unknown): value is BookRelevance {
  return typeof value === "string" && RELEVANCE_VALUES.has(value as BookRelevance);
}

export function parseSummaryRecord(raw: unknown): SummaryRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const text = typeof record.text === "string" ? record.text.trim() : "";
  const fingerprint =
    typeof record.fingerprint === "string" ? record.fingerprint : "";
  if (!fingerprint) return null;

  const relevance = isBookRelevance(record.relevance) ? record.relevance : undefined;
  const relevanceReason =
    typeof record.relevanceReason === "string" && record.relevanceReason.trim()
      ? record.relevanceReason.trim()
      : undefined;
  // Relevance-only records keep a verdict when no grounded summary exists.
  if (!text && !(relevance && relevanceReason)) return null;

  const sources = Array.isArray(record.sources)
    ? (record.sources as BookSourceRecord[])
    : [];
  const parsed: SummaryRecord = {
    text,
    fingerprint,
    generatedAt:
      typeof record.generatedAt === "string"
        ? record.generatedAt
        : new Date(0).toISOString(),
    sources,
  };

  if (relevance) {
    parsed.relevance = relevance;
  }
  if (relevanceReason) {
    parsed.relevanceReason = relevanceReason;
  }
  if (typeof record.relevanceVersion === "string" && record.relevanceVersion.trim()) {
    parsed.relevanceVersion = record.relevanceVersion.trim();
  }
  if (record.reviewDecision === "kept") {
    parsed.reviewDecision = "kept";
  }
  if (typeof record.reviewedAt === "string" && record.reviewedAt.trim()) {
    parsed.reviewedAt = record.reviewedAt;
  }
  return parsed;
}

export function parseSummaryCacheFile(raw: unknown): SummaryCacheFile {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyCache();
  const parsed = raw as Record<string, unknown>;
  const summaries: Record<string, SummaryRecord> = {};
  if (parsed.summaries && typeof parsed.summaries === "object") {
    for (const [key, value] of Object.entries(
      parsed.summaries as Record<string, unknown>,
    )) {
      const record = parseSummaryRecord(value);
      if (record) summaries[key] = record;
    }
  }
  return {
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    summaries,
  };
}

function extractJsonObject(raw: string): unknown | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? trimmed).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function cleanRelevanceReason(text: string): string | null {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length < 12 || cleaned.length > 280) return null;
  return cleaned;
}

export function parseGrokSummaryPayload(raw: string): ParsedGrokSummary | null {
  const parsed = extractJsonObject(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const payload = parsed as Record<string, unknown>;
  const summaryRaw =
    typeof payload.summary === "string"
      ? payload.summary
      : typeof payload.text === "string"
        ? payload.text
        : "";
  if (summaryRaw.trim().toUpperCase() === "UNKNOWN") return null;
  const summary = cleanSummary(summaryRaw);
  if (!summary) return null;
  if (!isBookRelevance(payload.relevance)) return null;
  const relevanceReason =
    typeof payload.relevanceReason === "string"
      ? cleanRelevanceReason(payload.relevanceReason)
      : null;
  if (!relevanceReason) return null;
  return {
    summary,
    relevance: payload.relevance,
    relevanceReason,
  };
}

export function parseGrokRelevancePayload(raw: string): RelevanceVerdict | null {
  const parsed = extractJsonObject(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const payload = parsed as Record<string, unknown>;
  if (!isBookRelevance(payload.relevance)) return null;
  const relevanceReason =
    typeof payload.relevanceReason === "string"
      ? cleanRelevanceReason(payload.relevanceReason)
      : null;
  if (!relevanceReason) return null;
  return {
    relevance: payload.relevance,
    relevanceReason,
  };
}

export function formatRelevanceSignals(book: BookSummaryInput): string {
  const listingTitle = book.listingTitle?.trim() || null;
  const lines = [
    "Classify this catalogue item for Troves. Do not write a summary.",
    "Read the catalogue title and listing headline first. They are the primary evidence.",
    "Author and publisher are secondary and may be wrong.",
    "A conflicting author or publisher must not override a clear in-scope title or headline.",
    "Do not treat a personal name inside the title or headline as evidence of subject.",
    "Do not invent facts that are not listed here.",
    `Catalogue title: ${book.title}`,
    listingTitle ? `Listing headline: ${listingTitle}` : null,
    book.author ? `Author metadata, may be wrong: ${book.author}` : null,
    book.publisher ? `Publisher metadata, may be wrong: ${book.publisher}` : null,
    book.year ? `Year: ${book.year}` : null,
    book.isbn ? `ISBN: ${book.isbn}` : null,
  ];
  return lines.filter((line) => line !== null).join("\n");
}

export function formatHeldRelevanceSignals(book: BookSummaryInput): string {
  const listingTitle = book.listingTitle?.trim() || null;
  const lines = [
    "Second look at a held catalogue item. Use only the title and listing headline.",
    "Do not use author, publisher, or catalogue name. Those fields are omitted on purpose.",
    "Do not invent facts that are not listed here.",
    `Catalogue title: ${book.title}`,
    listingTitle ? `Listing headline: ${listingTitle}` : null,
  ];
  return lines.filter((line) => line !== null).join("\n");
}

function recordHasRelevance(record: SummaryRecord | null): boolean {
  return Boolean(
    record &&
      isBookRelevance(record.relevance) &&
      typeof record.relevanceReason === "string" &&
      record.relevanceReason.trim(),
  );
}

// First-branch title/listing verdicts were stored as relevance-only records
// with no relevanceVersion. Grounded-summary verdicts keep their notes and
// are not redone by this check.
export function relevanceNeedsRedo(record: SummaryRecord | null): boolean {
  if (!recordHasRelevance(record) || !record) return false;
  if (record.relevanceVersion === RELEVANCE_CACHE_VERSION) return false;
  return !record.text.trim();
}

function readSummaryCache(): SummaryCacheFile {
  try {
    if (!fs.existsSync(CACHE_PATH)) return emptyCache();
    return parseSummaryCacheFile(JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")));
  } catch {
    return emptyCache();
  }
}

function writeSummaryCache(file: SummaryCacheFile): void {
  const dir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const payload: SummaryCacheFile = {
    updatedAt: new Date().toISOString(),
    summaries: file.summaries,
  };
  writeJsonAtomic(CACHE_PATH, payload);
}

export function dropSummariesForKeys(keys: Iterable<string>): number {
  const drop = new Set(keys);
  if (drop.size === 0) return 0;
  const file = readSummaryCache();
  const next: Record<string, SummaryRecord> = {};
  let removed = 0;
  for (const [key, record] of Object.entries(file.summaries)) {
    if (drop.has(key)) {
      removed++;
      continue;
    }
    next[key] = record;
  }
  if (removed === 0) return 0;
  writeSummaryCache({ ...file, summaries: next });
  for (const key of [...memory.keys()]) {
    const summaryId = key.split("::").slice(0, 2).join("::");
    if (drop.has(summaryId)) memory.delete(key);
  }
  return removed;
}

export function pruneBlockedSummaries(
  allowedKeys?: Iterable<string>,
): number {
  const file = readSummaryCache();
  const allowed = allowedKeys ? new Set(allowedKeys) : null;
  const next: Record<string, SummaryRecord> = {};
  let removed = 0;
  for (const [key, record] of Object.entries(file.summaries)) {
    if (allowed && !allowed.has(key)) {
      removed++;
      continue;
    }
    next[key] = record;
  }
  if (removed === 0) return 0;
  writeSummaryCache({ ...file, summaries: next });
  for (const key of [...memory.keys()]) {
    const summaryId = key.split("::").slice(0, 2).join("::");
    if (allowed && !allowed.has(summaryId)) memory.delete(key);
  }
  return removed;
}

function persistSummary(key: string, record: SummaryRecord): void {
  writeChain = writeChain
    .then(() => {
      const file = readSummaryCache();
      const existing = file.summaries[key];
      const preservedReview =
        existing &&
        existing.fingerprint === record.fingerprint &&
        existing.reviewDecision === "kept"
          ? {
              reviewDecision: existing.reviewDecision,
              reviewedAt: existing.reviewedAt,
            }
          : {};
      file.summaries[key] = { ...record, ...preservedReview };
      writeSummaryCache(file);
    })
    .catch(() => {
      // Serverless filesystems are ephemeral; a failed write still leaves
      // the in-memory copy for later requests on this instance.
    });
}

function persistRelevanceVerdict(
  book: BookSummaryInput,
  verdict: RelevanceVerdict,
): void {
  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  writeChain = writeChain
    .then(() => {
      const file = readSummaryCache();
      const existing = file.summaries[key];
      const current =
        existing && existing.fingerprint === fingerprint ? existing : null;
      file.summaries[key] = {
        text: current?.text ?? "",
        fingerprint,
        generatedAt: current?.generatedAt ?? new Date().toISOString(),
        sources: current?.sources ?? [],
        relevance: verdict.relevance,
        relevanceReason: verdict.relevanceReason,
        relevanceVersion: RELEVANCE_CACHE_VERSION,
        reviewDecision: current?.reviewDecision,
        reviewedAt: current?.reviewedAt,
      };
      writeSummaryCache(file);
    })
    .catch(() => {
      // Serverless filesystems are ephemeral; a failed write still leaves
      // the in-memory copy for later requests on this instance.
    });
}

function matchingRecord(book: BookSummaryInput): SummaryRecord | null {
  const record = readSummaryCache().summaries[summaryKey(book)];
  if (!record || record.fingerprint !== summaryFingerprint(book)) return null;
  return record;
}

export function readCachedSummaryRecord(
  book: BookSummaryInput,
): SummaryRecord | null {
  return matchingRecord(book);
}

export function readCachedSummary(book: BookSummaryInput): string | null {
  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  const remembered = memory.get(`${key}::${fingerprint}`);
  if (remembered) return remembered;

  const record = matchingRecord(book);
  if (!record) return null;
  const text = record.text.trim();
  if (!text || summaryHasForbiddenContent(text)) return null;
  memory.set(`${key}::${fingerprint}`, text);
  return text;
}

export function cachedSummaryHasRelevance(book: BookSummaryInput): boolean {
  return recordHasRelevance(matchingRecord(book));
}

export function cachedRelevanceIsCurrent(book: BookSummaryInput): boolean {
  const record = matchingRecord(book);
  return recordHasRelevance(record) && !relevanceNeedsRedo(record);
}

export function readCachedRelevance(
  book: BookSummaryInput,
): RelevanceVerdict | null {
  const record = matchingRecord(book);
  if (
    !record ||
    !isBookRelevance(record.relevance) ||
    typeof record.relevanceReason !== "string" ||
    !record.relevanceReason.trim()
  ) {
    return null;
  }
  return {
    relevance: record.relevance,
    relevanceReason: record.relevanceReason.trim(),
  };
}

function cleanSummary(text: string): string | null {
  const cleaned = text
    .replace(/^["'\s]+|["'\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  if (cleaned.toUpperCase() === "UNKNOWN" || cleaned.toUpperCase().startsWith("UNKNOWN")) {
    return null;
  }
  if (cleaned.length < 40 || cleaned.length > 900) return null;
  if (summaryHasForbiddenContent(cleaned)) return null;
  return cleaned;
}

async function generateSummary(
  book: BookSummaryInput,
): Promise<{
  text: string | null;
  relevance: BookRelevance | null;
  relevanceReason: string | null;
  sources: BookSourceRecord[];
} | null> {
  if (!canCallGrok()) return null;

  const facts = await fetchBibliographicFacts(book);
  if (!facts || !hasEnoughBibliographicFacts(facts)) return null;

  const groundedFacts = formatGroundedFacts(book, facts);
  if (groundedFactsLeakMarketplaceSignals(groundedFacts, book)) return null;

  const text = await completeGrok({
    system: SUMMARY_SYSTEM_PROMPT,
    user: [
      "Write a summary of the book or work itself and judge whether it belongs in Troves, using only these sources.",
      "Return a single JSON object with keys summary, relevance, and relevanceReason.",
      "Judge whether the book itself is about architecture, design, art, or artists.",
      "The associated catalogue name is context only. A mismatch is not proof the book is off-topic.",
      "Prefer the title, description, and subjects over a conflicting author or publisher.",
      "Do not invent facts that are not in the supplied sources.",
      "Do not mention prices, shop categories, catalogue placement, or whether any copy is for sale.",
      "Do not identify any currently listed copy as a first edition or specific printing.",
      "Use natural, varied phrasing in the summary.",
      groundedFacts,
    ].join("\n"),
    maxTokens: 550,
    temperature: 0.4,
  });
  if (!text) return null;

  const parsed = parseGrokSummaryPayload(text);
  const verdict = parsed
    ? { relevance: parsed.relevance, relevanceReason: parsed.relevanceReason }
    : parseGrokRelevancePayload(text);
  if (!parsed && !verdict) return null;

  return {
    text: parsed?.summary ?? null,
    relevance: verdict?.relevance ?? null,
    relevanceReason: verdict?.relevanceReason ?? null,
    sources: [...facts.sources, trovesCacheSource(book)],
  };
}

async function requestRelevanceVerdict(
  system: string,
  user: string,
): Promise<RelevanceVerdict | null> {
  const text = await completeGrok({
    system,
    user,
    maxTokens: 220,
    temperature: 0.2,
  });
  return text ? parseGrokRelevancePayload(text) : null;
}

export async function classifyBookRelevance(
  book: BookSummaryInput,
): Promise<RelevanceVerdict | null> {
  if (!canCallGrok()) return null;

  const first = await requestRelevanceVerdict(
    RELEVANCE_SYSTEM_PROMPT,
    [
      "Judge whether this book itself belongs in Troves using only the catalogue metadata below.",
      "Return a single JSON object with keys relevance and relevanceReason.",
      "Read the catalogue title and listing headline first.",
      "An author or publisher mismatch is not proof that an in-scope book is off-topic.",
      "A shared name is not proof that an off-topic book is relevant.",
      "Do not cite a catalogue name as evidence of what the book contains.",
      "If the title or listing headline clearly shows an in-scope work, set relevance to relevant.",
      "A subject is design only when the book is mainly about its design.",
      "General travel guides and magazines are off-topic unless the title or headline clearly shows an architecture, art, or design focus.",
      "If the title and listing headline are insufficient, set relevance to uncertain.",
      "Do not invent facts that are not in the supplied fields.",
      formatRelevanceSignals(book),
    ].join("\n"),
  );
  if (!first) return null;
  if (first.relevance === "relevant") return first;

  // Held verdicts get one title-only second look. A clear in-scope title can
  // override a hold caused by a bad author, publisher, or catalogue name.
  const second = await requestRelevanceVerdict(
    RELEVANCE_TITLE_SYSTEM_PROMPT,
    [
      "This item was held on the first pass. Judge it again from the title and listing headline only.",
      "Return a single JSON object with keys relevance and relevanceReason.",
      "If the title or listing headline clearly shows an in-scope work, set relevance to relevant.",
      "A subject is design only when the book is mainly about its design.",
      "Keep novels, cookbooks, calendars, invitations, promotional titles, general travel magazines, object histories, and other off-topic items held.",
      "A personal name inside the title or headline is not by itself evidence of subject.",
      "Do not invent facts that are not in the supplied fields.",
      formatHeldRelevanceSignals(book),
    ].join("\n"),
  );
  if (second?.relevance === "relevant") return second;
  return first;
}

export async function ensureBookRelevance(
  book: BookSummaryInput,
): Promise<RelevanceVerdict | null> {
  const cached = readCachedRelevance(book);
  if (cached && cachedRelevanceIsCurrent(book)) return cached;

  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  const inflightKey = `${key}::${fingerprint}::relevance`;
  const pending = inflight.get(inflightKey);
  if (pending) {
    await pending;
    return readCachedRelevance(book);
  }

  const task = (async () => {
    if (!canCallGrok()) return readCachedSummary(book);
    const verdict = await classifyBookRelevance(book);
    if (!verdict) return readCachedSummary(book);
    persistRelevanceVerdict(book, verdict);
    await writeChain;
    return readCachedSummary(book);
  })();

  inflight.set(inflightKey, task);
  try {
    await task;
    return readCachedRelevance(book);
  } finally {
    inflight.delete(inflightKey);
  }
}

export async function ensureBookSummary(
  book: BookSummaryInput,
  options?: { requireRelevance?: boolean },
): Promise<string | null> {
  const cached = readCachedSummary(book);
  const requireRelevance = options?.requireRelevance === true;
  if (cached && (!requireRelevance || cachedRelevanceIsCurrent(book))) {
    return cached;
  }

  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  const inflightKey = `${key}::${fingerprint}::${requireRelevance ? "rel" : "sum"}`;
  const pending = inflight.get(inflightKey);
  if (pending) return pending;

  const task = (async () => {
    // Book pages keep showing a legacy cached note even when relevance has
    // not been classified yet. Warmup fills a missing verdict without
    // regenerating a current summary.
    if (cached && !requireRelevance) return cached;
    if (cached && !canCallGrok()) return cached;
    if (cached && requireRelevance) {
      if (!cachedRelevanceIsCurrent(book)) {
        await ensureBookRelevance(book);
      }
      return cached;
    }

    const generated = await generateSummary(book);
    if (generated?.text) {
      memory.set(`${key}::${fingerprint}`, generated.text);
      persistSummary(key, {
        text: generated.text,
        fingerprint,
        generatedAt: new Date().toISOString(),
        sources: generated.sources,
        relevance: generated.relevance ?? undefined,
        relevanceReason: generated.relevanceReason ?? undefined,
        relevanceVersion:
          generated.relevance && generated.relevanceReason
            ? RELEVANCE_CACHE_VERSION
            : undefined,
      });
      await writeChain;
    } else if (generated?.relevance && generated.relevanceReason) {
      persistRelevanceVerdict(book, {
        relevance: generated.relevance,
        relevanceReason: generated.relevanceReason,
      });
      await writeChain;
    }

    if (requireRelevance && !cachedRelevanceIsCurrent(book)) {
      await ensureBookRelevance(book);
    }
    return readCachedSummary(book) ?? cached;
  })();

  inflight.set(inflightKey, task);
  try {
    return await task;
  } finally {
    inflight.delete(inflightKey);
  }
}

export const getBookSummary = cache(ensureBookSummary);

export type ReviewActionFailure = {
  key: string;
  reason: string;
};

export type KeepReviewResult = {
  kept: string[];
  failed: ReviewActionFailure[];
};

export function keepSummaryReview(book: Pick<BookSummaryInput, "name" | "slug">): boolean {
  return keepSummaryReviews([summaryKey(book)]).kept.length === 1;
}

// One read-modify-write for the whole batch. A missing or unclassified
// record is reported and skipped; successful Keeps are written together.
export function keepSummaryReviews(keys: string[]): KeepReviewResult {
  const uniqueKeys = [...new Set(keys.map((key) => key.trim()).filter(Boolean))];
  const kept: string[] = [];
  const failed: ReviewActionFailure[] = [];
  if (uniqueKeys.length === 0) return { kept, failed };

  const file = readSummaryCache();
  const reviewedAt = new Date().toISOString();
  for (const key of uniqueKeys) {
    const record = file.summaries[key];
    if (!record) {
      failed.push({ key, reason: "No current relevance verdict for this book." });
      continue;
    }
    if (!isBookRelevance(record.relevance) || !record.relevanceReason?.trim()) {
      failed.push({ key, reason: "No current relevance verdict for this book." });
      continue;
    }
    file.summaries[key] = {
      ...record,
      reviewDecision: "kept",
      reviewedAt,
    };
    kept.push(key);
  }

  if (kept.length > 0) writeSummaryCache(file);
  return { kept, failed };
}

export function readSummaryCacheStats(): {
  count: number;
  updatedAt: string | null;
} {
  const file = readSummaryCache();
  return { count: Object.keys(file.summaries).length, updatedAt: file.updatedAt };
}

export function readAllSummaryRecords(): Record<string, SummaryRecord> {
  return readSummaryCache().summaries;
}

export function clearSummaryMemoryForTests(): void {
  memory.clear();
}
