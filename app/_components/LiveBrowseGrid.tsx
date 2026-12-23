import Image from "next/image";
import Link from "next/link";
import { sizedEbayImage } from "@/lib/ebay";
import type { DiscoverEntry } from "@/lib/discover-types";
import { FavoriteButton } from "./FavoriteButton";
import { BookCoverPlaceholder } from "./BookCoverPlaceholder";
import { bookHref } from "@/lib/book-href";
import { scoreCollectibility } from "@/lib/collectibility";
import { CollectibilityPips } from "./CollectibilityPips";

export function LiveBrowseGrid({
  query,
  entries,
}: {
  query: string;
  entries: DiscoverEntry[];
}) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-[#555]">
        No cached titles for &ldquo;{query}&rdquo; in this week&apos;s issue.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-8 gap-y-16">
      {entries.map((e) => {
        const price = Number.parseFloat(e.price);
        const collectibility = scoreCollectibility(e);
        return (
          <li key={`${e.name}-${e.slug}`} className="group">
            <Link href={bookHref(e.slug, e.name)} className="block">
              <div className="aspect-[3/4] relative bg-[#F2F2F2] mb-6 overflow-hidden">
                {e.image ? (
                  <Image
                    src={sizedEbayImage(e.image, 640) ?? e.image}
                    alt={e.title}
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
                      slug: e.slug,
                      title: e.title,
                      author: e.author,
                      publisher: e.publisher,
                      year: e.year,
                      image: e.image,
                      isbn: e.isbn,
                      query: e.name,
                    }}
                  />
                </div>
              </div>
              <h4 className="text-base leading-snug mb-2 line-clamp-2 group-hover:underline">
                {e.title}
              </h4>
              {e.author && (
                <p className="text-xs uppercase tracking-[0.15em] text-[#777] mb-3">
                  {e.author}
                </p>
              )}
              {(e.publisher || e.year) && (
                <p className="text-xs text-[#555] mb-4">
                  {[e.publisher, e.year].filter(Boolean).join(", ")}
                </p>
              )}
              <div className="flex items-center justify-between gap-3">
                {Number.isFinite(price) ? (
                  <p className="text-xs font-[family-name:var(--font-mono)] text-[#111]">
                    {e.currency} {price.toFixed(2)}
                  </p>
                ) : (
                  <span />
                )}
                <CollectibilityPips result={collectibility} />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
