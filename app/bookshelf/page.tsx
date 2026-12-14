"use client";
// Note: bookshelf is a per-device localStorage view — noindex is set on the
// server page at app/bookshelf/metadata via nested layout isn't straightforward
// in a client page, so robots.ts handles disallowing /bookshelf from crawlers.

import Image from "next/image";
import { sizedEbayImage } from "@/lib/ebay";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  onBookshelfChange,
  readBookshelf,
  removeFavorite,
  type FavoriteBook,
} from "@/lib/bookshelf";

export default function BookshelfPage() {
  const [hydrated, setHydrated] = useState(false);
  const [books, setBooks] = useState<FavoriteBook[]>([]);

  useEffect(() => {
    setHydrated(true);
    setBooks(readBookshelf());
    return onBookshelfChange(() => setBooks(readBookshelf()));
  }, []);

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <main className="mx-auto max-w-7xl px-10 py-16">
        <div className="mb-16">
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
            Personal · Local to this device
          </p>
          <h1 className="text-5xl font-normal leading-[1.05] tracking-tight mb-6">
            My Bookshelf
          </h1>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
            {hydrated
              ? `${books.length} ${books.length === 1 ? "title" : "titles"}`
              : "—"}
          </p>
        </div>

        <div className="h-px bg-black mb-10" />

        {!hydrated ? (
          <p className="text-sm text-[#9A9A9A]">Loading…</p>
        ) : books.length === 0 ? (
          <div className="py-20 max-w-xl">
            <p className="text-xl leading-[1.5] text-[#222] mb-6">
              Your bookshelf is empty.
            </p>
            <p className="text-sm text-[#555] leading-[1.6] mb-8">
              As you browse, tap the bookmark icon on any book to save it here.
              The bookshelf is private to this device — no account required,
              nothing synced.
            </p>
            <Link
              href="/browse"
              className="inline-block text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
            >
              Start browsing →
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-16">
            {books.map((b) => (
              <li key={b.slug} className="group">
                <div className="relative">
                  <Link
                    href={`/book/${b.slug}?q=${encodeURIComponent(b.query)}`}
                    className="block"
                  >
                    <div className="aspect-[3/4] relative bg-[#F2F2F2] mb-6 overflow-hidden">
                      {b.image ? (
                        <Image
                          src={sizedEbayImage(b.image, 640) ?? b.image}
                          alt={b.title}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          className="object-contain p-4 transition-opacity duration-300 group-hover:opacity-90"
                          unoptimized
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.2em] text-[#9A9A9A]">
                          No image
                        </div>
                      )}
                    </div>
                    <h3 className="text-base leading-snug mb-2 line-clamp-2 group-hover:underline">
                      {b.title}
                    </h3>
                    {b.author && (
                      <p className="text-xs uppercase tracking-[0.15em] text-[#777] mb-3">
                        {b.author}
                      </p>
                    )}
                    {(b.publisher || b.year) && (
                      <p className="text-xs text-[#555] mb-4">
                        {[b.publisher, b.year].filter(Boolean).join(", ")}
                      </p>
                    )}
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A]">
                      Via {b.query}
                    </p>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeFavorite(b.slug)}
                    aria-label="Remove from bookshelf"
                    className="mt-3 text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A] hover:text-black hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
