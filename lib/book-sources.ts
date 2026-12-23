import {
  bibliographicMatchAgrees,
  cleanSearchAuthor,
  combineTitleAndSubtitle,
  identityTitleForMatch,
  isMessyAuthor,
  searchTitleQueries,
  titlesDescribeSameBook,
} from "./listing-title";

const UA = "Troves/0.1 (architecture book summaries; https://troves.app)";

export type BookSourceRecord = {
  provider: "open-library" | "google-books" | "troves-cache";
  url?: string;
  id?: string;
  fields: string[];
};

export type BibliographicFacts = {
  title: string | null;
  authors: string[];
  publishers: string[];
  publishDate: string | null;
  isbn: string | null;
  description: string | null;
  subjects: string[];
  pageCount: number | null;
  sources: BookSourceRecord[];
};

export type TrovesListingSignals = {
  name: string;
  category?: string | null;
  title: string;
  author: string | null;
  publisher: string | null;
  year: string | null;
  isbn: string | null;
  price?: string | null;
  currency?: string | null;
  itemId?: string | null;
  url?: string | null;
  listings?: { itemId?: string | null; url?: string | null }[] | null;
  listingTitle?: string | null;
};

function digitsOnly(value: string): string {
  return value.replace(/[^0-9Xx]/g, "");
}

function isbn10CheckDigit(nine: string): string {
  const sum = [...nine].reduce(
    (total, digit, index) => total + (10 - index) * Number(digit),
    0,
  );
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? "X" : String(check);
}

export function isbnCandidates(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const compact = digitsOnly(raw).toUpperCase();
  const out = new Set<string>();
  if (compact) out.add(compact);
  // eBay/Troves cache often stores ISBN-10 without the check digit.
  if (/^\d{9}$/.test(compact)) out.add(compact + isbn10CheckDigit(compact));
  if (/^\d{12}$/.test(compact)) {
    // Incomplete ISBN-13: leave as-is; title search is the fallback.
  }
  return [...out];
}

function asText(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object" && "value" in value) {
    const inner = (value as { value?: unknown }).value;
    if (typeof inner === "string" && inner.trim()) return inner.trim();
  }
  return null;
}

function unique(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

let googleBooksUnavailable = false;

async function fetchJson(
  url: string,
  options?: { trackGoogleQuota?: boolean },
): Promise<unknown | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
      if (options?.trackGoogleQuota && response.status === 429) {
        googleBooksUnavailable = true;
        return null;
      }
      if (response.status === 429 || response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }
      if (!response.ok) return null;
      return await response.json();
    } catch {
      if (attempt === 2) return null;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  return null;
}

async function fetchOpenLibraryWork(
  workKey: string,
): Promise<{ description: string | null; subjects: string[]; url: string }> {
  const url = `https://openlibrary.org${workKey}.json`;
  const payload = (await fetchJson(url)) as {
    description?: unknown;
    subjects?: unknown;
  } | null;
  const subjects = Array.isArray(payload?.subjects)
    ? payload.subjects.filter((item): item is string => typeof item === "string")
    : [];
  return {
    description: asText(payload?.description),
    subjects,
    url: `https://openlibrary.org${workKey}`,
  };
}

async function fetchOpenLibraryByIsbn(
  isbn: string,
  book: TrovesListingSignals,
): Promise<BibliographicFacts | null> {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`;
  const payload = (await fetchJson(url)) as Record<string, unknown> | null;
  const record = payload?.[`ISBN:${isbn}`] as
    | {
        url?: string;
        key?: string;
        title?: string;
        subtitle?: string;
        authors?: Array<{ name?: string }>;
        publishers?: Array<{ name?: string }>;
        publish_date?: string;
        subjects?: Array<{ name?: string }>;
        number_of_pages?: number;
        identifiers?: { isbn_13?: string[]; isbn_10?: string[] };
      }
    | undefined;
  if (!record?.title) return null;
  if (
    !bibliographicMatchAgrees(
      book,
      record.title,
      record.subtitle,
      (record.authors ?? []).map((author) => author.name).filter((name): name is string => Boolean(name)),
    )
  ) {
    return null;
  }

  const editionKey = record.key;
  let description: string | null = null;
  let subjects = (record.subjects ?? [])
    .map((subject) => subject.name)
    .filter((name): name is string => Boolean(name));

  if (editionKey) {
    const edition = (await fetchJson(
      `https://openlibrary.org${editionKey}.json`,
    )) as { works?: Array<{ key?: string }>; description?: unknown } | null;
    description = asText(edition?.description);
    const workKey = edition?.works?.[0]?.key;
    if (workKey) {
      const work = await fetchOpenLibraryWork(workKey);
      description = description ?? work.description;
      subjects = unique([...subjects, ...work.subjects]);
    }
  }

  const fields = ["title"];
  if (record.authors?.length) fields.push("authors");
  if (record.publishers?.length) fields.push("publishers");
  if (record.publish_date) fields.push("publish_date");
  if (description) fields.push("description");
  if (subjects.length) fields.push("subjects");

  return {
    title: combineTitleAndSubtitle(record.title, record.subtitle),
    authors: unique((record.authors ?? []).map((author) => author.name)),
    publishers: unique((record.publishers ?? []).map((publisher) => publisher.name)),
    publishDate: record.publish_date ?? null,
    isbn:
      record.identifiers?.isbn_13?.[0] ??
      record.identifiers?.isbn_10?.[0] ??
      isbn,
    description,
    subjects,
    pageCount:
      typeof record.number_of_pages === "number" ? record.number_of_pages : null,
    sources: [
      {
        provider: "open-library",
        url: record.url ?? `https://openlibrary.org/isbn/${isbn}`,
        id: isbn,
        fields,
      },
    ],
  };
}

type OpenLibrarySearchDoc = {
  key?: string;
  title?: string;
  subtitle?: string;
  author_name?: string[];
  first_publish_year?: number;
  isbn?: string[];
  publisher?: string[];
  subject?: string[];
};

async function searchOpenLibrary(
  query: { title?: string; q?: string; author?: string | null },
): Promise<OpenLibrarySearchDoc[]> {
  const params = new URLSearchParams({
    limit: "8",
    fields: "key,title,subtitle,author_name,first_publish_year,isbn,publisher,subject",
  });
  if (query.title) params.set("title", query.title);
  if (query.q) params.set("q", query.q);
  if (query.author) params.set("author", query.author);
  const payload = (await fetchJson(
    `https://openlibrary.org/search.json?${params.toString()}`,
  )) as { docs?: OpenLibrarySearchDoc[] } | null;
  return payload?.docs ?? [];
}

function agreeingOpenLibraryDocs(
  docs: OpenLibrarySearchDoc[],
  book: TrovesListingSignals,
): OpenLibrarySearchDoc[] {
  return docs.filter(
    (entry) =>
      entry.title &&
      entry.key &&
      bibliographicMatchAgrees(
        book,
        entry.title,
        entry.subtitle,
        entry.author_name,
      ),
  );
}

function rankOpenLibraryDoc(doc: OpenLibrarySearchDoc): number {
  return (doc.subject?.length ?? 0) + (doc.isbn?.length ? 1 : 0);
}

async function factsFromOpenLibraryDoc(
  doc: OpenLibrarySearchDoc,
): Promise<BibliographicFacts | null> {
  if (!doc.title || !doc.key) return null;
  const work = await fetchOpenLibraryWork(doc.key);
  const fields = ["title"];
  if (doc.author_name?.length) fields.push("authors");
  if (doc.publisher?.length) fields.push("publishers");
  if (doc.first_publish_year) fields.push("publish_date");
  if (work.description) fields.push("description");
  if ((doc.subject?.length ?? 0) + work.subjects.length > 0) fields.push("subjects");

  return {
    title: combineTitleAndSubtitle(doc.title, doc.subtitle),
    authors: unique(doc.author_name ?? []),
    publishers: unique(doc.publisher ?? []),
    publishDate: doc.first_publish_year ? String(doc.first_publish_year) : null,
    isbn: doc.isbn?.[0] ?? null,
    description: work.description,
    subjects: unique([...(doc.subject ?? []), ...work.subjects]).slice(0, 12),
    pageCount: null,
    sources: [
      {
        provider: "open-library",
        url: work.url,
        id: doc.key,
        fields,
      },
    ],
  };
}

async function fetchOpenLibraryByTitle(
  book: TrovesListingSignals,
): Promise<BibliographicFacts | null> {
  const identity = identityTitleForMatch(book);
  const queries = searchTitleQueries(identity);
  const cleanedAuthor = cleanSearchAuthor(book.author);
  // Try the seller author first, then retry without it. Messy multi-author
  // strings often empty an Open Library search that succeeds on title alone.
  const authorAttempts = cleanedAuthor ? [cleanedAuthor, null] : [null];

  const seen = new Set<string>();
  const matches: OpenLibrarySearchDoc[] = [];

  const consider = (docs: OpenLibrarySearchDoc[]) => {
    for (const doc of agreeingOpenLibraryDocs(docs, book)) {
      if (!doc.key || seen.has(doc.key)) continue;
      seen.add(doc.key);
      matches.push(doc);
    }
  };

  for (const title of queries) {
    for (const author of authorAttempts) {
      consider(await searchOpenLibrary({ title, author }));
      if (matches.some((doc) => (doc.subject?.length ?? 0) >= 2)) break;
    }
    if (matches.length === 0) {
      consider(await searchOpenLibrary({ q: title }));
    }
    if (matches.some((doc) => (doc.subject?.length ?? 0) >= 2)) break;
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => rankOpenLibraryDoc(b) - rankOpenLibraryDoc(a));

  let best: BibliographicFacts | null = null;
  for (const doc of matches.slice(0, 3)) {
    const facts = await factsFromOpenLibraryDoc(doc);
    if (!facts) continue;
    if (
      best?.title &&
      facts.title &&
      !titlesDescribeSameBook(best.title, facts.title)
    ) {
      continue;
    }
    best = mergeFacts(best, facts);
    if (hasEnoughBibliographicFacts(best)) return best;
  }
  return best;
}

async function fetchGoogleBooks(
  book: TrovesListingSignals,
): Promise<BibliographicFacts | null> {
  if (googleBooksUnavailable) return null;
  const queryTitle = searchTitleQueries(identityTitleForMatch(book))[0];
  const cleanedAuthor = cleanSearchAuthor(book.author);
  const query = book.isbn
    ? `isbn:${isbnCandidates(book.isbn).at(-1) ?? book.isbn}`
    : [
        `intitle:${queryTitle}`,
        cleanedAuthor && !isMessyAuthor(book.author)
          ? `inauthor:${cleanedAuthor}`
          : null,
      ]
        .filter(Boolean)
        .join("+");
  const params = new URLSearchParams({ q: query, maxResults: "5" });
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) params.set("key", apiKey);

  const payload = (await fetchJson(
    `https://www.googleapis.com/books/v1/volumes?${params.toString()}`,
    { trackGoogleQuota: true },
  )) as {
    items?: Array<{
      id?: string;
      volumeInfo?: {
        title?: string;
        subtitle?: string;
        authors?: string[];
        publisher?: string;
        publishedDate?: string;
        description?: string;
        categories?: string[];
        pageCount?: number;
        industryIdentifiers?: Array<{ identifier?: string }>;
        infoLink?: string;
      };
    }>;
  } | null;

  const item = payload?.items?.find(
    (entry) =>
      entry.volumeInfo?.title &&
      bibliographicMatchAgrees(
        book,
        entry.volumeInfo.title,
        entry.volumeInfo.subtitle,
        entry.volumeInfo.authors,
      ),
  );
  const info = item?.volumeInfo;
  if (!item?.id || !info?.title) return null;

  const fields = ["title"];
  if (info.authors?.length) fields.push("authors");
  if (info.publisher) fields.push("publishers");
  if (info.publishedDate) fields.push("publish_date");
  if (info.description) fields.push("description");
  if (info.categories?.length) fields.push("subjects");

  return {
    title: combineTitleAndSubtitle(info.title, info.subtitle),
    authors: unique(info.authors ?? []),
    publishers: unique([info.publisher]),
    publishDate: info.publishedDate ?? null,
    isbn: info.industryIdentifiers?.[0]?.identifier ?? book.isbn,
    description: info.description?.trim() || null,
    subjects: unique(info.categories ?? []),
    pageCount: typeof info.pageCount === "number" ? info.pageCount : null,
    sources: [
      {
        provider: "google-books",
        url: info.infoLink ?? `https://books.google.com/books?id=${item.id}`,
        id: item.id,
        fields,
      },
    ],
  };
}

function mergeFacts(
  primary: BibliographicFacts | null,
  secondary: BibliographicFacts | null,
): BibliographicFacts | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  return {
    title: primary.title ?? secondary.title,
    authors: unique([...primary.authors, ...secondary.authors]),
    publishers: unique([...primary.publishers, ...secondary.publishers]),
    publishDate: primary.publishDate ?? secondary.publishDate,
    isbn: primary.isbn ?? secondary.isbn,
    description: primary.description ?? secondary.description,
    subjects: unique([...primary.subjects, ...secondary.subjects]).slice(0, 12),
    pageCount: primary.pageCount ?? secondary.pageCount,
    sources: [...primary.sources, ...secondary.sources],
  };
}

export function hasEnoughBibliographicFacts(
  facts: BibliographicFacts | null,
): boolean {
  if (!facts) return false;
  const hasNarrative = Boolean(facts.description && facts.description.length >= 40);
  const hasSubjects = facts.subjects.length >= 2;
  return Boolean(facts.title) && (hasNarrative || hasSubjects);
}

export async function fetchBibliographicFacts(
  book: TrovesListingSignals,
): Promise<BibliographicFacts | null> {
  let openLibrary: BibliographicFacts | null = null;
  for (const isbn of isbnCandidates(book.isbn)) {
    openLibrary = await fetchOpenLibraryByIsbn(isbn, book);
    if (openLibrary) break;
  }
  if (!hasEnoughBibliographicFacts(openLibrary)) {
    const byTitle = await fetchOpenLibraryByTitle(book);
    openLibrary = mergeSameBookFacts(openLibrary, byTitle);
  }

  const googleBooks = hasEnoughBibliographicFacts(openLibrary)
    ? null
    : await fetchGoogleBooks(book);
  const merged = mergeSameBookFacts(openLibrary, googleBooks);
  if (
    merged &&
    !bibliographicMatchAgrees(book, merged.title, null, merged.authors)
  ) {
    return null;
  }
  return merged;
}

function mergeSameBookFacts(
  primary: BibliographicFacts | null,
  secondary: BibliographicFacts | null,
): BibliographicFacts | null {
  if (!primary) return secondary;
  if (!secondary) return primary;
  if (
    primary.title &&
    secondary.title &&
    !titlesDescribeSameBook(primary.title, secondary.title)
  ) {
    return hasEnoughBibliographicFacts(primary) ||
      !hasEnoughBibliographicFacts(secondary)
      ? primary
      : secondary;
  }
  return mergeFacts(primary, secondary);
}

export function trovesCacheSource(book: TrovesListingSignals): BookSourceRecord {
  const fields = ["title", "name"];
  if (book.author) fields.push("author");
  if (book.publisher) fields.push("publisher");
  if (book.year) fields.push("year");
  if (book.isbn) fields.push("isbn");
  return { provider: "troves-cache", fields };
}

export function formatGroundedFacts(
  book: TrovesListingSignals,
  facts: BibliographicFacts,
): string {
  const lines = [
    "Retrieved bibliographic facts about the work and published editions in general.",
    "These dates and publishers describe the work or a retrieved edition record. They do not identify any specific copy currently offered for sale.",
    facts.title ? `Matched title: ${facts.title}` : null,
    facts.authors.length ? `Matched authors: ${facts.authors.join(", ")}` : null,
    facts.publishers.length
      ? `Matched publishers: ${facts.publishers.join(", ")}`
      : null,
    facts.publishDate
      ? `Matched publish date: ${facts.publishDate} (work or retrieved edition record; not proof of the edition of any copy for sale)`
      : null,
    facts.isbn ? `Matched ISBN: ${facts.isbn}` : null,
    facts.pageCount ? `Page count: ${facts.pageCount}` : null,
    facts.subjects.length ? `Subjects: ${facts.subjects.join("; ")}` : null,
    facts.description ? `Description: ${facts.description}` : null,
    "",
    "Verified book metadata used only to identify the work:",
    `Title: ${book.title}`,
    `Associated name: ${book.name}`,
    book.author ? `Author: ${book.author}` : null,
    book.publisher ? `Publisher: ${book.publisher}` : null,
    book.year
      ? `Year: ${book.year} (identifying metadata only; do not treat this as a first-edition or printing claim)`
      : null,
    book.isbn ? `ISBN: ${book.isbn}` : null,
  ];
  return lines.filter((line) => line !== null).join("\n");
}

export function groundedFactsLeakMarketplaceSignals(
  payload: string,
  book: TrovesListingSignals,
): boolean {
  const haystack = payload.toLowerCase();
  const category = book.category?.trim();
  if (category && /[,&]| /.test(category) && haystack.includes(category.toLowerCase())) {
    return true;
  }
  if (/\bcategory\s*:/i.test(payload)) return true;
  if (/\blisting price\b/i.test(payload) || /\blisting count\b/i.test(payload)) {
    return true;
  }
  const price = book.price?.trim();
  const currency = book.currency?.trim();
  if (price && currency) {
    const priced = `${currency} ${price}`.toLowerCase();
    if (haystack.includes(priced) || haystack.includes(`${price} ${currency}`.toLowerCase())) {
      return true;
    }
  }
  if (price && /(?:listing|cached|current).{0,24}price/i.test(payload) && payload.includes(price)) {
    return true;
  }
  return false;
}
