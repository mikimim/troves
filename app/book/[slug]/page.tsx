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
import { readCachedNames } from "@/lib/discover";
import { bookHref } from "@/lib/book-href";
import { resolveBookDetail } from "@/lib/book-resolve";
import { getBookSummary } from "@/lib/book-summary";
import { SITE_NAME, SITE_URL, SHOW_COLLECTIBILITY } from "@/lib/site";
import { BookCoverPlaceholder } from "@/app/_components/BookCoverPlaceholder";
import { InlineBlockButton } from "@/app/_components/InlineBlockButton";
import { CollectibilityPips } from "@/app/_components/CollectibilityPips";
import { scoreCollectibility } from "@/lib/collectibility";

export const dynamic = "force-dynamic";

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
  const resolved = await resolveBookDetail(slug, q);
  const query = q?.trim() || "architecture book";

  if (resolved.status !== "ok") {
    const title = slug.replace(/-/g, " ");
    return {
      title,
      description: `${title}. Live price and seller listings on ${SITE_NAME}.`,
    };
  }

  const { book } = resolved;
  const summary = await getBookSummary(book);
  const metaTitle = book.author ? `${book.title} — ${book.author}` : book.title;
  const descParts = [
    book.author ? `by ${book.author}` : null,
    book.publisher,
    book.year,
    `Live price and seller listings on ${SITE_NAME}.`,
  ].filter(Boolean);
  const description = summary ?? `${book.title}. ${descParts.join(" · ")}`;
  const canonical = bookHref(book.slug, resolved.query || query);
  return {
    title: metaTitle,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${metaTitle} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}${canonical}`,
      type: "article",
      images: book.image ? [book.image] : undefined,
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
  const resolved = await resolveBookDetail(slug, q);

  if (resolved.status === "blocked") {
    const { blocked } = resolved;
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

  if (resolved.status === "missing") notFound();

  const { book, query } = resolved;
  const summary = await getBookSummary(book);
  const collectibility = scoreCollectibility({
    title: book.title,
    publisher: book.publisher,
    year: book.year,
    price: book.price,
    currency: book.currency,
    listings: book.listingsPopulated ? book.listings : undefined,
  });
  const cachedNames = readCachedNames();
  const availableArchitects = ARCHITECT_ENTRIES.filter((e) =>
    cachedNames.has(e.name.toLowerCase()),
  );

  const price = Number.parseFloat(book.price);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: book.title,
    ...(summary && { description: summary }),
    ...(book.author && {
      author: { "@type": "Person", name: book.author },
    }),
    ...(book.publisher && {
      publisher: { "@type": "Organization", name: book.publisher },
    }),
    ...(book.year && { datePublished: book.year }),
    ...(book.isbn && { isbn: book.isbn }),
    ...(book.image && { image: book.image }),
    url: `${SITE_URL}${bookHref(book.slug, query)}`,
    ...(Number.isFinite(price) && {
      offers: {
        "@type": "Offer",
        priceCurrency: book.currency,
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
                {book.image ? (
                  <Image
                    src={sizedEbayImage(book.image, 960) ?? book.image}
                    alt={book.title}
                    fill
                    sizes="(max-width: 640px) 100vw, 320px"
                    className="object-contain p-4"
                    unoptimized
                  />
                ) : (
                  <BookCoverPlaceholder size="lg" />
                )}
                <InlineBlockButton name={book.name} title={book.title} />
              </div>
            </div>

            <div className="sm:col-span-8">
              <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
                01 / Title
              </p>
              <h1 className="text-4xl leading-[1.1] tracking-tight mb-6 font-normal">
                {book.title}
              </h1>
              {book.author && (
                <p
                  className={`text-xs uppercase tracking-[0.2em] text-[#555] ${
                    summary ? "mb-6" : "mb-8"
                  }`}
                >
                  {book.author}
                </p>
              )}
              {summary && (
                <p className="text-base leading-[1.6] text-[#333] mb-8 max-w-xl">
                  {summary}
                </p>
              )}

              <div className="w-16 h-px bg-black mb-8" />

              <dl className="space-y-3 text-sm mb-10">
                {book.publisher && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      Publisher
                    </dt>
                    <dd>{book.publisher}</dd>
                  </div>
                )}
                {book.year && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      Year
                    </dt>
                    <dd>{book.year}</dd>
                  </div>
                )}
                {book.isbn && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      ISBN
                    </dt>
                    <dd className="font-[family-name:var(--font-mono)] text-xs">
                      {book.isbn}
                    </dd>
                  </div>
                )}
                {Number.isFinite(price) && (
                  <div className="flex gap-6">
                    <dt className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A] w-24 shrink-0 pt-0.5">
                      From
                    </dt>
                    <dd className="font-[family-name:var(--font-mono)]">
                      {book.currency} {price.toFixed(2)}
                    </dd>
                  </div>
                )}
              </dl>

              {SHOW_COLLECTIBILITY && (
                <div className="mb-10">
                  <Link
                    href="/about#collectibility"
                    className="inline-block text-xs uppercase tracking-[0.2em] text-[#9A9A9A] mb-3 underline decoration-[#D0D0D0] underline-offset-4 hover:text-black hover:decoration-black"
                  >
                    Collectibility
                  </Link>
                  <CollectibilityPips result={collectibility} variant="detail" />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-8">
                <FavoriteButton
                  variant="text"
                  book={{
                    slug: book.slug,
                    title: book.title,
                    author: book.author,
                    publisher: book.publisher,
                    year: book.year,
                    image: book.image,
                    isbn: book.isbn,
                    query,
                  }}
                />
                <a
                  href={amazonUrl({
                    isbn: book.isbn,
                    title: book.title,
                    author: book.author,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
                >
                  {book.isbn ? "View on Amazon →" : "Search on Amazon →"}
                </a>
              </div>
            </div>
          </div>

          <LiveListings book={book} />
        </main>
      </div>
    </div>
  );
}
