export type FavoriteBook = {
  slug: string;
  title: string;
  author: string | null;
  publisher: string | null;
  year: string | null;
  image: string | null;
  isbn: string | null;
  query: string;
  addedAt: number;
};

const STORAGE_KEY = "troves.bookshelf.v1";
const EVENT_NAME = "troves:bookshelf-change";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function readBookshelf(): FavoriteBook[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function write(books: FavoriteBook[]) {
  if (!isBrowser()) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function isFavorited(slug: string): boolean {
  return readBookshelf().some((b) => b.slug === slug);
}

export function addFavorite(book: Omit<FavoriteBook, "addedAt">): void {
  const existing = readBookshelf();
  if (existing.some((b) => b.slug === book.slug)) return;
  write([{ ...book, addedAt: Date.now() }, ...existing]);
}

export function removeFavorite(slug: string): void {
  const existing = readBookshelf();
  write(existing.filter((b) => b.slug !== slug));
}

export function toggleFavorite(book: Omit<FavoriteBook, "addedAt">): boolean {
  if (isFavorited(book.slug)) {
    removeFavorite(book.slug);
    return false;
  }
  addFavorite(book);
  return true;
}

export function onBookshelfChange(cb: () => void): () => void {
  if (!isBrowser()) return () => {};
  const handler = () => cb();
  window.addEventListener(EVENT_NAME, handler);
  // Cross-tab sync via storage event
  const storageHandler = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb();
  };
  window.addEventListener("storage", storageHandler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", storageHandler);
  };
}
