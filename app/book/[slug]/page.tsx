import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sizedEbayImage } from "@/lib/ebay";
import { amazonUrl } from "@/lib/amazon";
import { FavoriteButton } from "@/app/_components/FavoriteButton";
import { DetailSidebar } from "@/app/_components/DetailSidebar";
import { LiveListings } from "@/app/_components/LiveListings";
import { ARCHITECT_ENTRIES } from "@/lib/architects";
import { readBlocklist, readCachedNames, readDiscoverCache } from "@/lib/discover";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { BookCoverPlaceholder } from "@/app/_components/BookCoverPlaceholder";
import { InlineBlockButton } from "@/app/_components/InlineBlockButton";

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

  const snapshot = readDiscoverCache().find((e) => e.slug === slug);
  if (!snapshot) {
    // Slug not in cache. Check whether it corresponds to something on the
    // blocklist (slug ≈ titleKey with hyphens for spaces) and, if so, render
    // a friendly "removed" page instead of a bare 404.
    const titleKeyFromSlug = slug.replace(/-/g, " ").trim();
    const blocked = readBlocklist().find(
      (b) => b.titleKey === titleKeyFromSlug,
    );
    if (blocked) {
      return (
        <div className="min-h-screen bg-white text-[#111]">
          <main className="mx-auto max-w-2xl px-10 py-24 text-center">
            <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
              Removed
            </p>
            <h1 className="text-4xl font-normal leading-[1.1] tracking-tight mb-6">
              This book is no longer in the archive.
            </h1>
            <p className="text-sm text-[#555] mb-10">
              An editor removed “{blocked.title}” from Troves. Explore other
              books on the homepage.
            </p>
            <Link
              href="/"
              className="inline-block text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
            >
              Back to home →
            </Link>
          </main>
        </div>
      );
    }
    notFound();
  }

  const query = q?.trim() || snapshot.name;

  const cachedNames = readCachedNames();
  const availableArchitects = ARCHITECT_ENTRIES.filter((e) =>
    cachedNames.has(e.name.toLowerCase()),
  );

  const price = Number.parseFloat(snapshot.price);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: snapshot.title,
    ...(snapshot.author && {
      author: { "@type": "Person", name: snapshot.author },
    }),
    ...(snapshot.publisher && {
      publisher: { "@type": "Organization", name: snapshot.publisher },
    }),
    ...(snapshot.year && { datePublished: snapshot.year }),
    ...(snapshot.isbn && { isbn: snapshot.isbn }),
    ...(snapshot.image && { image: snapshot.image }),
    url: `${SITE_URL}/book/${encodeURIComponent(slug)}?q=${encodeURIComponent(query)}`,
    ...(Number.isFinite(price) && {
      offers: {
        "@type": "Offer",
        priceCurrency: snapshot.currency,
        price: price.toFixed(2),
        availability: "https://schema.org/InStock",
      },
    }),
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
                {snapshot.image ? (
                  <Image
                    src={sizedEbayImage(snapshot.image, 960) ?? snapshot.image}
                    alt={snapshot.title}
                    fill
                    sizes="(max-width: 640px) 100vw, 320px"
                    className="object-contain p-4"
                    unoptimized
                  />
                ) : (
                  <BookCoverPlaceholder size="lg" />
                )}
                <InlineBlockButton name={snapshot.name} title={snapshot.title} />
              </div>
            </div>

            <div className="sm:col-span-8">
              <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
                01 / Title
              </p>
              <h1 className="text-4xl leading-[1.1] tracking-tight mb-6 font-normal">
                {snapshot.title}
              </h1>
              {snapshot.author && (
                <p className="text-xs uppercase tracking-[0.2em] text-[#555] mb-8">
                  {snapshot.author}
                </p>
              )}

              <div className="w-16 h-px bg-black mb-8" />

              <dl className="space-y-3 text-sm mb-10">
                {snapshot.publisher && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      Publisher
                    </dt>
                    <dd>{snapshot.publisher}</dd>
                  </div>
                )}
                {snapshot.year && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      Year
                    </dt>
                    <dd>{snapshot.year}</dd>
                  </div>
                )}
                {snapshot.isbn && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      ISBN
                    </dt>
                    <dd className="font-[family-name:var(--font-mono)] text-xs">
                      {snapshot.isbn}
                    </dd>
                  </div>
                )}
                {Number.isFinite(price) && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      From
                    </dt>
                    <dd className="font-[family-name:var(--font-mono)]">
                      {snapshot.currency} {price.toFixed(2)}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="flex flex-wrap items-center gap-8">
                <FavoriteButton
                  variant="text"
                  book={{
                    slug: snapshot.slug,
                    title: snapshot.title,
                    author: snapshot.author,
                    publisher: snapshot.publisher,
                    year: snapshot.year,
                    image: snapshot.image,
                    isbn: snapshot.isbn,
                    query,
                  }}
                />
                <a
                  href={amazonUrl({
                    isbn: snapshot.isbn,
                    title: snapshot.title,
                    author: snapshot.author,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
                >
                  {snapshot.isbn ? "View on Amazon →" : "Search on Amazon →"}
                </a>
              </div>
            </div>
          </div>

          <LiveListings slug={slug} query={query} />
        </main>
      </div>
    </div>
  );
}
