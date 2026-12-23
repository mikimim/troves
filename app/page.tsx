import Image from "next/image";
import { sizedEbayImage } from "@/lib/ebay";
import Link from "next/link";
import { CATEGORIES, type Category } from "@/lib/architects";
import {
  readDiscoverCache,
  readPublication,
  shuffle,
  type DiscoverEntry,
} from "@/lib/discover";
import { formatPublishedDate } from "@/lib/site";
import { PixelAssembly } from "./_components/PixelAssembly";
import { BookCoverPlaceholder } from "./_components/BookCoverPlaceholder";
import { InlineBlockButton } from "./_components/InlineBlockButton";
import { bookHref } from "@/lib/book-href";
import { scoreCollectibility } from "@/lib/collectibility";
import { CollectibilityPips } from "./_components/CollectibilityPips";

export const dynamic = "force-dynamic";

const ROW_SIZE = 6;

type Row = {
  category: Category;
  entries: DiscoverEntry[];
};

export default function Home() {
  const cache = readDiscoverCache();
  const { volume, publishedAt } = readPublication();
  const publishedDate = formatPublishedDate(publishedAt);
  const seed = Math.floor(Date.now() / 1000 / 300); // reshuffle every 5 min

  const pick = (cat: Category, offset: number): DiscoverEntry[] =>
    shuffle(
      cache.filter((e) => e.category === cat),
      seed + offset,
    ).slice(0, ROW_SIZE);

  const rows: Row[] = CATEGORIES.map((cat, i) => ({
    category: cat,
    entries: pick(cat, i),
  })).filter((r) => r.entries.length > 0);

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <main>
        {/* Hero */}
        <section
          data-pixel-hero
          className="relative mx-auto max-w-7xl px-10 pt-32 pb-32 border-b border-black"
        >
          <div className="flex items-baseline justify-between mb-14 text-[11px] uppercase tracking-[0.3em] text-[#9A9A9A]">
            <p className="flex items-baseline gap-3">
              <span className="font-[family-name:var(--font-mono)] text-[#111] tabular-nums tracking-[0.1em]">
                Vol. {volume}
              </span>
              {publishedDate && (
                <>
                  <span aria-hidden>·</span>
                  <span>Weekly</span>
                  <span aria-hidden>·</span>
                  <span>{publishedDate}</span>
                </>
              )}
            </p>
            <p className="hidden sm:flex items-baseline gap-3">
              <span className="font-[family-name:var(--font-mono)] text-[#111] tabular-nums tracking-[0.1em]">
                {cache.length.toLocaleString()}
              </span>
              <span>Titles in catalogue</span>
            </p>
          </div>
          <h2 className="mb-16">
            <PixelAssembly text="Troves" />
          </h2>
          <div className="w-16 h-px bg-black mb-10" />
          <p className="text-xl leading-[1.5] max-w-2xl text-[#222]">
            An evolving archive of secondhand architecture, design, and theory books, updated weekly
          </p>
        </section>

        {rows.map((row, i) => (
          <section
            key={row.category}
            className="mx-auto max-w-7xl px-4 md:px-10 py-20 border-b border-black"
          >
            <div className="flex items-baseline justify-between gap-4 mb-10">
              <div className="flex items-baseline gap-3 md:gap-6 min-w-0">
                <span className="text-xs font-[family-name:var(--font-mono)] text-[#9A9A9A]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="text-2xl md:text-3xl tracking-tight font-normal truncate">
                  {row.category}
                </h3>
              </div>
              <Link
                href={`/discover?category=${encodeURIComponent(row.category)}`}
                className="shrink-0 whitespace-nowrap text-xs uppercase tracking-[0.25em] text-[#555] hover:text-black hover:underline"
              >
                Browse all →
              </Link>
            </div>

            {row.entries.length === 0 ? (
              <p className="text-sm text-[#9A9A9A]">
                Cache empty — run{" "}
                <code className="font-[family-name:var(--font-mono)]">
                  npm run warm:discover
                </code>
                .
              </p>
            ) : (
              <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-5 gap-y-10">
                {row.entries.map((e) => (
                  <li key={`${row.category}-${e.name}`} className="group">
                    <Link
                      href={bookHref(e.slug, e.name)}
                      className="block"
                    >
                      <div className="aspect-[3/4] relative bg-[#F2F2F2] mb-3 overflow-hidden">
                        {e.image ? (
                          <Image
                            src={sizedEbayImage(e.image, 500) ?? e.image}
                            alt={e.title}
                            fill
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
                            className="object-contain p-2 transition-opacity duration-300 group-hover:opacity-85"
                            unoptimized
                          />
                        ) : (
                          <BookCoverPlaceholder size="sm" />
                        )}
                        <InlineBlockButton name={e.name} title={e.title} />
                      </div>
                      <h4 className="text-xs leading-[1.3] mb-1 line-clamp-2 group-hover:underline">
                        {e.name}
                      </h4>
                      <div className="flex items-center justify-between gap-2">
                        {e.year ? (
                          <p className="text-[10px] text-[#777]">{e.year}</p>
                        ) : (
                          <span />
                        )}
                        <CollectibilityPips result={scoreCollectibility(e)} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

      </main>
    </div>
  );
}
