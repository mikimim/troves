import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import Anthropic from "@anthropic-ai/sdk";

export type BookSummaryInput = {
  name: string;
  category?: string | null;
  title: string;
  author: string | null;
  publisher: string | null;
  year: string | null;
  isbn: string | null;
  slug: string;
};

type SummaryRecord = {
  text: string;
  fingerprint: string;
  generatedAt: string;
};

type SummaryCacheFile = {
  updatedAt: string | null;
  summaries: Record<string, SummaryRecord>;
};

const CACHE_PATH = path.join(process.cwd(), "data", "book-summaries.json");

const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
let writeChain: Promise<void> = Promise.resolve();

let anthropicClient: Anthropic | null = null;
function getAnthropic(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!anthropicClient) anthropicClient = new Anthropic();
  return anthropicClient;
}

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

function formatBookFacts(book: BookSummaryInput): string {
  const lines = [`Title: ${book.title}`, `Catalogue listing: ${book.name}`];
  if (book.category) lines.push(`Category: ${book.category}`);
  if (book.author) lines.push(`Author: ${book.author}`);
  if (book.publisher) lines.push(`Publisher: ${book.publisher}`);
  if (book.year) lines.push(`Year: ${book.year}`);
  if (book.isbn) lines.push(`ISBN: ${book.isbn}`);
  return lines.join("\n");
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

async function generateSummary(book: BookSummaryInput): Promise<string | null> {
  const client = getAnthropic();
  if (!client) return null;

  try {
    const response = await client.messages.create({
      model: "claude-opus-4-7",
      max_tokens: 300,
      output_config: { effort: "low" },
      system:
        "You write notes for a curated second-hand architecture and design bookshop. Output exactly 2-3 concise sentences in a warm, precise bookshop voice. No fluff and no sales language. First say what the book is about and why it matters to architects, designers, or enthusiasts. Then add a brief collectibility note only when it is grounded in well-known facts, such as a sought-after out-of-print monograph, a notable publisher, or a scarce periodical issue. Never invent print runs, edition sizes, or rarity claims; if you are unsure, omit collectibility. Use only the metadata provided. If author, publisher, or year is missing, write around the gap without mentioning that information is missing. If you cannot identify the book well enough to write a factual summary, respond with exactly UNKNOWN and nothing else.",
      messages: [
        {
          role: "user",
          content: `Write a summary for this book:\n${formatBookFacts(book)}`,
        },
      ],
    });

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    return cleanSummary(text);
  } catch {
    return null;
  }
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
    const text = await generateSummary(book);
    if (!text) return null;
    memory.set(inflightKey, text);
    persistSummary(key, {
      text,
      fingerprint,
      generatedAt: new Date().toISOString(),
    });
    await writeChain;
    return text;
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
