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
import { completeGrok } from "./xai";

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
  reviewDecision?: SummaryReviewDecision;
  reviewedAt?: string;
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
export const SUMMARY_SYSTEM_PROMPT =
  "You write notes for a curated second-hand architecture and design bookshop. Alongside each note, judge whether the book belongs in Troves. Respond with a single JSON object and no other text, using the keys \"summary\", \"relevance\", and \"relevanceReason\". The summary value must be exactly 2-3 concise sentences in a warm, precise bookshop voice. No fluff and no sales language. Ground every claim ONLY in the retrieved bibliographic sources and verified book metadata provided by the user. Do not add facts from general knowledge, and do not write a generic encyclopedia blurb. Talk about the book or work itself: what it is about and why it matters, using only the retrieved description and subjects. Add a brief collectibility note only when it is tied to verified edition or publisher facts, such as original publication year, publisher, or notable early printings, and frame those facts as being about the work or its editions in general. Never claim that any copy currently for sale is a first edition, a specific printing, or a particular edition. Never mention prices, currencies, listing amounts, or that a book is currently listed or for sale. Never mention internal shop category names, catalogue placement, or phrases such as listed under or in the current catalogue. Vary sentence openings and rhythm from book to book; do not reuse a stock formula such as \"It matters to architects and designers for\". Never invent print runs, edition sizes, scarcity, or rarity. If author, publisher, or year is missing, write around the gap without mentioning that information is missing. If the retrieved sources are not reliable enough to support a factual summary, set summary to UNKNOWN. Troves scope is architecture, urbanism, landscape architecture, interior design, industrial design, graphic design, product design, architectural history, theory, and criticism, spatial, light, and environmental art such as James Turrell or Olafur Eliasson, photography of architecture and built environments, and monographs or exhibition catalogues for the matched architect, designer, artist, or design publisher named in the sources. Artist books and exhibition catalogues about that matched person's practice are in scope. Set relevance to relevant when the book is clearly in that scope and connected to the matched name. Set relevance to irrelevant when the book is clearly off-topic, including unrelated novels, cookbooks, self-help, sports, generic textbooks, a different person who shares a name or surname with the matched architect or designer, or an off-topic book that only matched a publisher name. Set relevance to uncertain when the sources are too thin or the connection is plausible but unclear. Do not mark a true Troves architecture or design book as irrelevant merely because the title is unusual. relevanceReason must be one short factual sentence explaining the judgment, especially when relevance is irrelevant or uncertain.";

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
  if (!text || !fingerprint) return null;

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

  if (isBookRelevance(record.relevance)) {
    parsed.relevance = record.relevance;
  }
  if (typeof record.relevanceReason === "string" && record.relevanceReason.trim()) {
    parsed.relevanceReason = record.relevanceReason.trim();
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
  fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2));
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
      file.summaries[key] = record;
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
  const record = matchingRecord(book);
  return Boolean(
    record &&
      isBookRelevance(record.relevance) &&
      typeof record.relevanceReason === "string" &&
      record.relevanceReason.trim(),
  );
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
  text: string;
  relevance: BookRelevance;
  relevanceReason: string;
  sources: BookSourceRecord[];
} | null> {
  if (!process.env.XAI_API_KEY?.trim()) return null;

  const facts = await fetchBibliographicFacts(book);
  if (!facts || !hasEnoughBibliographicFacts(facts)) return null;

  const groundedFacts = formatGroundedFacts(book, facts);
  if (groundedFactsLeakMarketplaceSignals(groundedFacts, book)) return null;

  const text = await completeGrok({
    system: SUMMARY_SYSTEM_PROMPT,
    user: [
      "Write a summary of the book or work itself and judge whether it belongs in Troves, using only these sources.",
      "Return a single JSON object with keys summary, relevance, and relevanceReason.",
      "Do not mention prices, shop categories, catalogue placement, or whether any copy is for sale.",
      "Do not identify any currently listed copy as a first edition or specific printing.",
      "Use natural, varied phrasing in the summary.",
      groundedFacts,
    ].join("\n"),
    maxTokens: 550,
    temperature: 0.4,
  });
  const parsed = text ? parseGrokSummaryPayload(text) : null;
  if (!parsed) return null;

  return {
    text: parsed.summary,
    relevance: parsed.relevance,
    relevanceReason: parsed.relevanceReason,
    sources: [...facts.sources, trovesCacheSource(book)],
  };
}

export async function ensureBookSummary(
  book: BookSummaryInput,
  options?: { requireRelevance?: boolean },
): Promise<string | null> {
  const cached = readCachedSummary(book);
  const requireRelevance = options?.requireRelevance === true;
  if (cached && (!requireRelevance || cachedSummaryHasRelevance(book))) {
    return cached;
  }

  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  const inflightKey = `${key}::${fingerprint}::${requireRelevance ? "rel" : "sum"}`;
  const pending = inflight.get(inflightKey);
  if (pending) return pending;

  const task = (async () => {
    // Book pages keep showing a legacy cached note even when relevance has
    // not been classified yet. Warmup asks for relevance and regenerates.
    if (cached && !requireRelevance) return cached;
    if (cached && !process.env.XAI_API_KEY?.trim()) return cached;

    const generated = await generateSummary(book);
    if (!generated) return cached;
    memory.set(`${key}::${fingerprint}`, generated.text);
    persistSummary(key, {
      text: generated.text,
      fingerprint,
      generatedAt: new Date().toISOString(),
      sources: generated.sources,
      relevance: generated.relevance,
      relevanceReason: generated.relevanceReason,
    });
    await writeChain;
    return generated.text;
  })();

  inflight.set(inflightKey, task);
  try {
    return await task;
  } finally {
    inflight.delete(inflightKey);
  }
}

export const getBookSummary = cache(ensureBookSummary);

export function keepSummaryReview(book: Pick<BookSummaryInput, "name" | "slug">): boolean {
  const key = summaryKey(book);
  const file = readSummaryCache();
  const record = file.summaries[key];
  if (!record) return false;
  file.summaries[key] = {
    ...record,
    reviewDecision: "kept",
    reviewedAt: new Date().toISOString(),
  };
  writeSummaryCache(file);
  return true;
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
