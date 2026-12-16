"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sizedEbayImage } from "@/lib/ebay";
import type { BookGroup } from "@/lib/group";
import { FavoriteButton } from "./FavoriteButton";
import { BookCoverPlaceholder } from "./BookCoverPlaceholder";

type State =
  | { phase: "loading" }
  | { phase: "ok"; groups: BookGroup[] }
  | { phase: "error"; message: string };

export function LiveBrowseGrid({ query }: { query: string }) {
  const [state, setState] = useState<State>({ phase: "loading" });

  useEffect(() => {
    let alive = true;
    setState({ phase: "loading" });
    fetch(`/api/browse?q=${encodeURIComponent(query)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) {
          setState({ phase: "error", message: body.error ?? `HTTP ${res.status}` });
          return;
        }
        setState({ phase: "ok", groups: body.groups ?? [] });
      })
      .catch((err) => {
        if (!alive) return;
        setState({
          phase: "error",
          message: err instanceof Error ? err.message : "Network error",
        });
      });
    return () => {
      alive = false;
    };
  }, [query]);

  if (state.phase === "loading") {
    return (
      <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
        Loading titles…
      </p>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="border-t border-b border-black py-6">
        <p className="text-xs uppercase tracking-[0.25em] mb-2">
          Listings temporarily unavailable
        </p>
        <p className="text-sm text-[#555]">
          We couldn&apos;t load listings right now. Try again in a few minutes.
        </p>
      </div>
    );
  }

  const { groups } = state;
  if (groups.length === 0) {
    return (
      <p className="text-sm text-[#555]">
        No results for &ldquo;{query}&rdquo;.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-8 gap-y-16">
      {groups.map((g) => (
        <li key={g.slug} className="group">
          <Link
            href={`/book/${g.slug}?q=${encodeURIComponent(query)}`}
            className="block"
          >
            <div className="aspect-[3/4] relative bg-[#F2F2F2] mb-6 overflow-hidden">
              {g.image ? (
                <Image
                  src={sizedEbayImage(g.image, 640) ?? g.image}
                  alt={g.representativeTitle}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  className="object-contain p-4 transition-opacity duration-300 group-hover:opacity-90"
                  unoptimized
                />
              ) : (
                <BookCoverPlaceholder size="md" />
              )}
              <div className="absolute top-2 left-2">
                <FavoriteButton
                  book={{
                    slug: g.slug,
                    title: g.canonicalTitle ?? g.representativeTitle,
                    author: g.author,
                    publisher: g.publisher,
                    year: g.year,
                    image: g.image,
                    isbn: g.isbn,
                    query,
                  }}
                />
              </div>
              {g.count > 1 && (
                <span className="absolute top-3 right-3 text-[10px] uppercase tracking-[0.2em] text-[#555] bg-white px-2 py-1">
                  {g.count} listings
                </span>
              )}
            </div>
            <h4 className="text-base leading-snug mb-2 line-clamp-2 group-hover:underline">
              {g.canonicalTitle ?? g.representativeTitle}
            </h4>
            {g.author && (
              <p className="text-xs uppercase tracking-[0.15em] text-[#777] mb-3">
                {g.author}
              </p>
            )}
            {(g.publisher || g.year) && (
              <p className="text-xs text-[#555] mb-4">
                {[g.publisher, g.year].filter(Boolean).join(", ")}
              </p>
            )}
            <p className="text-xs font-[family-name:var(--font-mono)] text-[#111]">
              {g.currency} {g.minPrice.toFixed(2)}
              {g.count > 1 && g.maxPrice > g.minPrice && (
                <span className="text-[#777]"> — {g.maxPrice.toFixed(2)}</span>
              )}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
