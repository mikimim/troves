import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { readDiscoverCache, shuffle } from "@/lib/discover";
import { sizedEbayImage } from "@/lib/ebay";
import { CATEGORIES, type Category } from "@/lib/architects";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { BookCoverPlaceholder } from "@/app/_components/BookCoverPlaceholder";
import { InlineBlockButton } from "@/app/_components/InlineBlockButton";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 60;

type SearchParams = Promise<{ category?: string }>;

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
    : "Discover — architecture books rotating daily";
  const description = activeCat
    ? `A rotating selection of ${activeCat.toLowerCase()} on ${SITE_NAME}. Fresh picks every few hours from an archive of over a thousand titles.`
    : `A rotating selection of architecture, design, and theory books across nine categories on ${SITE_NAME}. Fresh picks every few hours.`;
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
  const { category: categoryParam } = await searchParams;
  const activeCategory: Category | "All" = isCategory(categoryParam)
    ? categoryParam
    : "All";

  const entries = readDiscoverCache();

  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);

  const filtered =
    activeCategory === "All"
      ? entries
      : entries.filter((e) => e.category === activeCategory);

  const seed = Math.floor(Date.now() / 1000 / 300); // reshuffle every 5 min
  const shuffled = shuffle(filtered, seed).slice(0, PAGE_SIZE);

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <main className="mx-auto max-w-7xl px-10 py-16">
        <div className="mb-10">
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
            A rotating selection
          </p>
          <h1 className="text-5xl font-normal leading-[1.05] tracking-tight mb-6">
            Discover
          </h1>
          <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
            {entries.length > 0
              ? activeCategory === "All"
                ? `${Math.min(PAGE_SIZE, filtered.length)} of ${filtered.length} cached titles — reshuffled every 5 minutes`
                : `${Math.min(PAGE_SIZE, filtered.length)} of ${filtered.length} in ${activeCategory} — reshuffled every 5 minutes`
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
        ) : shuffled.length === 0 ? (
          <p className="text-sm text-[#555] py-10">
            No cached titles in {activeCategory}.
          </p>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-10">
            {shuffled.map((e) => (
              <li key={`${e.name}-${e.slug}`} className="group">
                <Link
                  href={`/book/${e.slug}?q=${encodeURIComponent(e.name)}`}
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
                  {e.year && <p className="text-[10px] text-[#777]">{e.year}</p>}
                </Link>
              </li>
            ))}
          </ul>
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
