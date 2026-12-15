import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { searchArchitectureBooks, fetchItemDetails, sizedEbayImage } from "@/lib/ebay";
import { groupListings } from "@/lib/group";
import { hashImages } from "@/lib/phash";
import { amazonUrl } from "@/lib/amazon";
import { FavoriteButton } from "@/app/_components/FavoriteButton";
import { DetailSidebar } from "@/app/_components/DetailSidebar";
import { ARCHITECT_ENTRIES } from "@/lib/architects";
import { readCachedNames, readDiscoverCache } from "@/lib/discover";
import { SITE_NAME, SITE_URL } from "@/lib/site";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ q?: string }>;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const { q } = await searchParams;
  const query = q?.trim() || "architecture book";
  // Resolve title from the local discover cache when possible — avoids an
  // extra eBay call just for metadata.
  const snapshot = readDiscoverCache().find((e) => e.slug === slug);
  const title = snapshot?.title ?? slug.replace(/-/g, " ");
  const author = snapshot?.author;
  const publisher = snapshot?.publisher;
  const year = snapshot?.year;
  const metaTitle = author ? `${title} — ${author}` : title;
  const descParts = [
    author ? `by ${author}` : null,
    publisher,
    year,
    `Live price and seller listings on ${SITE_NAME}.`,
  ].filter(Boolean);
  const description = `${title}. ${descParts.join(" · ")}`;
  const canonical = `/book/${encodeURIComponent(slug)}?q=${encodeURIComponent(query)}`;
  return {
    title: metaTitle,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${metaTitle} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}${canonical}`,
      type: "article",
      images: snapshot?.image ? [snapshot.image] : undefined,
    },
  };
}

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const { q } = await searchParams;
  const query = q?.trim() || "architecture book";

  const cachedNames = readCachedNames();
  const availableArchitects = ARCHITECT_ENTRIES.filter((e) =>
    cachedNames.has(e.name.toLowerCase()),
  );

  let groups: ReturnType<typeof groupListings> = [];
  let fetchError: string | null = null;
  try {
    const listings = await searchArchitectureBooks(query, 50);
    const [phashes, details] = await Promise.all([
      hashImages(listings.map((l) => l.image)),
      fetchItemDetails(listings.map((l) => l.itemId)),
    ]);
    groups = groupListings(listings, phashes, details);
  } catch (err) {
    console.error("[book detail] fetch failed:", err);
    fetchError = err instanceof Error ? err.message : "Unknown error";
  }

  const group = groups.find((g) => g.slug === slug);

  // If we have the error, render a graceful page with the sidebar still visible.
  if (fetchError) {
    return (
      <div className="min-h-screen bg-white text-[#111]">
        <div className="mx-auto max-w-7xl flex flex-col lg:flex-row gap-12 px-10 py-10">
          <DetailSidebar architects={availableArchitects} activeName={query} />
          <main className="flex-1 min-w-0">
            <Link
              href={`/browse?q=${encodeURIComponent(query)}`}
              className="inline-block mb-12 text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline"
            >
              ← Back to {query}
            </Link>
            <div className="border-t border-b border-black py-10 max-w-2xl">
              <p className="text-xs uppercase tracking-[0.25em] mb-4">
                Listings temporarily unavailable
              </p>
              <p className="text-base text-[#333] leading-[1.6]">
                We couldn&apos;t load listings for this title right now. This
                is usually transient — try again in a few minutes.
              </p>
              {/* TEMP DEBUG — remove once root cause is confirmed */}
              <pre className="mt-6 text-xs text-[#999] whitespace-pre-wrap break-all font-mono">
                debug: {fetchError}
              </pre>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!group) notFound();

  const bookTitle = group.canonicalTitle ?? group.representativeTitle;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: bookTitle,
    ...(group.author && { author: { "@type": "Person", name: group.author } }),
    ...(group.publisher && {
      publisher: { "@type": "Organization", name: group.publisher },
    }),
    ...(group.year && { datePublished: group.year }),
    ...(group.isbn && { isbn: group.isbn }),
    ...(group.image && { image: group.image }),
    url: `${SITE_URL}/book/${encodeURIComponent(slug)}?q=${encodeURIComponent(query)}`,
    offers: {
      "@type": "AggregateOffer",
      offerCount: group.count,
      priceCurrency: group.currency,
      lowPrice: group.minPrice.toFixed(2),
      highPrice: group.maxPrice.toFixed(2),
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto max-w-7xl flex flex-col lg:flex-row gap-12 px-10 py-10">
        <DetailSidebar architects={availableArchitects} activeName={query} />
        <main className="flex-1 min-w-0">
          <Link
            href={`/browse?q=${encodeURIComponent(query)}`}
            className="inline-block mb-12 text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline"
          >
            ← Back to {query}
          </Link>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-12 mb-20">
          <div className="sm:col-span-4">
            <div className="aspect-[3/4] relative bg-[#F2F2F2] overflow-hidden">
              {group.image ? (
                <Image
                  src={sizedEbayImage(group.image, 960) ?? group.image}
                  alt={group.representativeTitle}
                  fill
                  sizes="(max-width: 640px) 100vw, 320px"
                  className="object-contain p-4"
                  unoptimized
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.2em] text-[#9A9A9A]">
                  No image
                </div>
              )}
            </div>
          </div>

          <div className="sm:col-span-8">
            <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
              01 / Title
            </p>
            <h1 className="text-4xl leading-[1.1] tracking-tight mb-6 font-normal">
              {group.canonicalTitle ?? group.representativeTitle}
            </h1>
            {group.author && (
              <p className="text-xs uppercase tracking-[0.2em] text-[#555] mb-8">
                {group.author}
              </p>
            )}

            <div className="w-16 h-px bg-black mb-8" />

            <dl className="space-y-3 text-sm mb-10">
              {group.publisher && (
                <div className="flex gap-6">
                  <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                    Publisher
                  </dt>
                  <dd>{group.publisher}</dd>
                </div>
              )}
              {group.year && (
                <div className="flex gap-6">
                  <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                    Year
                  </dt>
                  <dd>{group.year}</dd>
                </div>
              )}
              {group.format && (
                <div className="flex gap-6">
                  <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                    Format
                  </dt>
                  <dd>{group.format}</dd>
                </div>
              )}
              {group.isbn && (
                <div className="flex gap-6">
                  <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                    ISBN
                  </dt>
                  <dd className="font-[family-name:var(--font-mono)] text-xs">{group.isbn}</dd>
                </div>
              )}
              <div className="flex gap-6">
                <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                  Range
                </dt>
                <dd className="font-[family-name:var(--font-mono)]">
                  {group.currency} {group.minPrice.toFixed(2)}
                  {group.count > 1 && group.maxPrice > group.minPrice && (
                    <> — {group.maxPrice.toFixed(2)}</>
                  )}
                </dd>
              </div>
              <div className="flex gap-6">
                <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                  Listings
                </dt>
                <dd>{group.count}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-8">
              <FavoriteButton
                variant="text"
                book={{
                  slug: group.slug,
                  title: group.canonicalTitle ?? group.representativeTitle,
                  author: group.author,
                  publisher: group.publisher,
                  year: group.year,
                  image: group.image,
                  isbn: group.isbn,
                  query,
                }}
              />
              <a
                href={amazonUrl({
                  isbn: group.isbn,
                  title: group.canonicalTitle ?? group.representativeTitle,
                  author: group.author,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
              >
                {group.isbn ? "View on Amazon →" : "Search on Amazon →"}
              </a>
            </div>
          </div>
        </div>

        <div className="h-px bg-black mb-10" />
        <div className="flex items-baseline justify-between mb-10">
          <h2 className="text-xs uppercase tracking-[0.3em]">All Listings</h2>
          <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
            {group.count} {group.count === 1 ? "seller" : "sellers"}
          </span>
        </div>

        <ul className="border-t border-black">
          {group.listings.map((l) => (
            <li key={l.itemId} className="border-b border-[#E5E5E5]">
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group grid grid-cols-12 gap-6 items-center py-6 hover:bg-[#FAFAFA] px-2 -mx-2"
              >
                <div className="col-span-2 sm:col-span-1 aspect-square relative bg-[#F2F2F2] overflow-hidden">
                  {l.image && (
                    <Image
                      src={sizedEbayImage(l.image, 140) ?? l.image}
                      alt=""
                      fill
                      sizes="80px"
                      className="object-contain p-1"
                      unoptimized
                    />
                  )}
                </div>
                <div className="col-span-7 sm:col-span-8 min-w-0">
                  <p className="text-sm leading-snug line-clamp-2 mb-2 group-hover:underline">
                    {l.title}
                  </p>
                  <p className="text-xs uppercase tracking-[0.15em] text-[#777]">
                    {l.condition ?? "—"}
                    {l.seller && ` · ${l.seller}`}
                  </p>
                </div>
                <div className="col-span-3 text-right">
                  <div className="text-base font-[family-name:var(--font-mono)] mb-1">
                    {l.currency} {l.price}
                  </div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A] group-hover:text-black">
                    View listing →
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
        </main>
      </div>
    </div>
  );
}
