import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import {
  fetchBibliographicFacts,
  formatGroundedFacts,
  hasEnoughBibliographicFacts,
  trovesCacheSource,
  type BookSourceRecord,
  type TrovesListingSignals,
} from "./book-sources";
import { completeGrok } from "./xai";

export type BookSummaryInput = TrovesListingSignals & {
  slug: string;
};

type SummaryRecord = {
  text: string;
  fingerprint: string;
  generatedAt: string;
  sources: BookSourceRecord[];
};

type SummaryCacheFile = {
  updatedAt: string | null;
  summaries: Record<string, SummaryRecord>;
};

const CACHE_PATH = path.join(process.cwd(), "data", "book-summaries.json");
const SUMMARY_SYSTEM_PROMPT =
  "You write notes for a curated second-hand architecture and design bookshop. Output exactly 2-3 concise sentences in a warm, precise bookshop voice. No fluff and no sales language. Ground every claim ONLY in the retrieved bibliographic sources and verified catalogue metadata provided by the user. Do not add facts from general knowledge, and do not write a generic encyclopedia blurb. First say what the book is about and why it matters to architects, designers, or enthusiasts, using only the retrieved description and subjects. Then add a brief collectibility note only when it is tied to observable signals in the provided sources, such as publisher, year, edition, current listing price, or listing count. Never invent print runs, edition sizes, scarcity, or rarity. If author, publisher, or year is missing, write around the gap without mentioning that information is missing. If the retrieved sources are not reliable enough to support a factual summary, respond with exactly UNKNOWN and nothing else.";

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
    book.name,
    book.slug,
    book.title,
    book.author ?? "",
    book.publisher ?? "",
    book.year ?? "",
    book.isbn ?? "",
    book.category ?? "",
  ].join("\t");
}

function readSummaryCache(): SummaryCacheFile {
  try {
    if (!fs.existsSync(CACHE_PATH)) return emptyCache();
    const parsed = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return emptyCache();
    }
    const summaries =
      parsed.summaries && typeof parsed.summaries === "object"
        ? (parsed.summaries as Record<string, SummaryRecord>)
        : {};
    return {
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
      summaries,
    };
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

export function readCachedSummary(book: BookSummaryInput): string | null {
  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  const remembered = memory.get(`${key}::${fingerprint}`);
  if (remembered) return remembered;

  const record = readSummaryCache().summaries[key];
  if (!record || record.fingerprint !== fingerprint) return null;
  const text = typeof record.text === "string" ? record.text.trim() : "";
  if (!text) return null;
  memory.set(`${key}::${fingerprint}`, text);
  return text;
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
  return cleaned;
}

async function generateSummary(
  book: BookSummaryInput,
): Promise<{ text: string; sources: BookSourceRecord[] } | null> {
  if (!process.env.XAI_API_KEY?.trim()) return null;

  const facts = await fetchBibliographicFacts(book);
  if (!hasEnoughBibliographicFacts(facts)) return null;

  const text = await completeGrok({
    system: SUMMARY_SYSTEM_PROMPT,
    user: `Write a summary for this book using only these sources:\n${formatGroundedFacts(book, facts)}`,
    maxTokens: 300,
    temperature: 0.3,
  });
  const cleaned = text ? cleanSummary(text) : null;
  if (!cleaned) return null;

  return {
    text: cleaned,
    sources: [...facts.sources, trovesCacheSource(book)],
  };
}

export async function ensureBookSummary(
  book: BookSummaryInput,
): Promise<string | null> {
  const cached = readCachedSummary(book);
  if (cached) return cached;

  const key = summaryKey(book);
  const fingerprint = summaryFingerprint(book);
  const inflightKey = `${key}::${fingerprint}`;
  const pending = inflight.get(inflightKey);
  if (pending) return pending;

  const task = (async () => {
    const generated = await generateSummary(book);
    if (!generated) return null;
    memory.set(inflightKey, generated.text);
    persistSummary(key, {
      text: generated.text,
      fingerprint,
      generatedAt: new Date().toISOString(),
      sources: generated.sources,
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

export function readSummaryCacheStats(): {
  count: number;
  updatedAt: string | null;
} {
  const file = readSummaryCache();
  return { count: Object.keys(file.summaries).length, updatedAt: file.updatedAt };
}
