import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { readDiscoverCache, readPublication, shuffle } from "@/lib/discover";
import { sizedEbayImage } from "@/lib/ebay";
import { CATEGORIES, type Category } from "@/lib/architects";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { BookCoverPlaceholder } from "@/app/_components/BookCoverPlaceholder";
import { InlineBlockButton } from "@/app/_components/InlineBlockButton";
import { bookHref } from "@/lib/book-href";
import { scoreCollectibility } from "@/lib/collectibility";
import { CollectibilityPips } from "@/app/_components/CollectibilityPips";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 60;

type SearchParams = Promise<{ category?: string; page?: string }>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { category } = await searchParams;
  const activeCat =
    category && (CATEGORIES as readonly string[]).includes(category)
      ? (category as Category)
      : null;
  const title = activeCat
    ? `Discover ${activeCat.toLowerCase()}`
    : "Discover — browse the archive";
  const description = activeCat
    ? `Browse ${activeCat.toLowerCase()} in the ${SITE_NAME} archive, one page at a time.`
    : `Browse the full ${SITE_NAME} archive of architecture, design, and theory books across nine categories, one page at a time.`;
  const canonical = activeCat
    ? `/discover?category=${encodeURIComponent(activeCat)}`
    : "/discover";
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}${canonical}`,
    },
  };
}

function isCategory(value: string | undefined): value is Category {
  if (!value) return false;
  return (CATEGORIES as readonly string[]).includes(value);
}

export default async function Discover({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { category: categoryParam, page: pageParam } = await searchParams;
  const activeCategory: Category | "All" = isCategory(categoryParam)
    ? categoryParam
    : "All";

  const entries = readDiscoverCache();
  const { volume } = readPublication();

  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);

  const filtered =
    activeCategory === "All"
      ? entries
      : entries.filter((e) => e.category === activeCategory);

  // Order is deterministic per issue: shuffle seed = volume, so the sequence
  // stays stable across pages and reloads within a week, then refreshes when
  // the warmup publishes a new issue.
  const ordered = shuffle(filtered, volume);

  const totalPages = Math.max(1, Math.ceil(ordered.length / PAGE_SIZE));
  const rawPage = Number.parseInt(pageParam ?? "1", 10);
  const page = Number.isFinite(rawPage)
    ? Math.min(Math.max(rawPage, 1), totalPages)
    : 1;
  const start = (page - 1) * PAGE_SIZE;
  const visible = ordered.slice(start, start + PAGE_SIZE);

  const baseQuery = activeCategory === "All" ? "" : `category=${encodeURIComponent(activeCategory)}`;
  const pageHref = (p: number) => {
    const parts = [baseQuery, p > 1 ? `page=${p}` : ""].filter(Boolean);
    return parts.length > 0 ? `/discover?${parts.join("&")}` : "/discover";
  };

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <main className="mx-auto max-w-7xl px-10 py-16">
        <div className="mb-10">
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
            The full archive
          </p>
          <h1 className="text-5xl font-normal leading-[1.05] tracking-tight mb-6">
            Discover
          </h1>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
            {entries.length > 0
              ? activeCategory === "All"
                ? `${start + 1}–${start + visible.length} of ${filtered.length} titles · Page ${page} of ${totalPages}`
                : `${start + 1}–${start + visible.length} of ${filtered.length} in ${activeCategory} · Page ${page} of ${totalPages}`
              : "Cache empty"}
          </p>
        </div>

        <nav
          className="flex gap-x-6 gap-y-2 flex-wrap mb-10 pb-6 border-b border-black"
          aria-label="Filter by category"
        >
          <CategoryPill
            href="/discover"
            label="All"
            count={entries.length}
            active={activeCategory === "All"}
          />
          {CATEGORIES.map((cat) => {
            const count = counts.get(cat) ?? 0;
            if (count === 0) return null;
            return (
              <CategoryPill
                key={cat}
                href={`/discover?category=${encodeURIComponent(cat)}`}
                label={cat}
                count={count}
                active={activeCategory === cat}
              />
            );
          })}
        </nav>

        {entries.length === 0 ? (
          <div className="py-20 max-w-xl">
            <p className="text-xl leading-[1.5] text-[#222] mb-6">
              The discovery cache is empty.
            </p>
            <p className="text-sm text-[#555] leading-[1.6] mb-8">
              Troves pre-populates this page from a local cache. Run the
              warm-up script once to populate it.
            </p>
            <pre className="text-xs font-[family-name:var(--font-mono)] bg-[#F2F2F2] p-4">
{`cd ~/projects/arch-books
npm run warm:discover`}
            </pre>
          </div>
        ) : visible.length === 0 ? (
          <p className="text-sm text-[#555] py-10">
            No cached titles in {activeCategory}.
          </p>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-10">
            {visible.map((e) => (
              <li key={`${e.name}-${e.slug}`} className="group">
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
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A] mb-1 truncate">
                    {e.name}
                  </p>
                  <h3 className="text-xs leading-[1.3] line-clamp-2 group-hover:underline mb-1">
                    {e.title}
                  </h3>
                  <div className="flex items-center justify-between gap-2 mt-1">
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

        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="mt-20 pt-6 border-t border-black flex items-baseline justify-between text-xs uppercase tracking-[0.25em]"
          >
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="text-[#555] hover:text-black hover:underline"
                rel="prev"
              >
                ← Previous
              </Link>
            ) : (
              <span className="text-[#CCC]">← Previous</span>
            )}
            <span className="text-[#9A9A9A]">
              Page{" "}
              <span className="text-[#111] font-[family-name:var(--font-mono)] tracking-normal">
                {page}
              </span>{" "}
              of{" "}
              <span className="text-[#111] font-[family-name:var(--font-mono)] tracking-normal">
                {totalPages}
              </span>
            </span>
            {page < totalPages ? (
              <Link
                href={pageHref(page + 1)}
                className="text-[#555] hover:text-black hover:underline"
                rel="next"
              >
                Next →
              </Link>
            ) : (
              <span className="text-[#CCC]">Next →</span>
            )}
          </nav>
        )}
      </main>
    </div>
  );
}

function CategoryPill({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={
        "text-xs uppercase tracking-[0.2em] pb-1 transition-colors " +
        (active
          ? "text-black border-b border-black font-medium"
          : "text-[#555] hover:text-black border-b border-transparent hover:border-[#CCC]")
      }
    >
      {label}
      <span className={"ml-1.5 " + (active ? "text-[#555]" : "text-[#9A9A9A]")}>
        · {count}
      </span>
    </Link>
  );
}
