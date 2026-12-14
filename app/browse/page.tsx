import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { searchArchitectureBooks, fetchItemDetails } from "@/lib/ebay";
import { ARCHITECTS } from "@/lib/architects";
import { groupListings } from "@/lib/group";
import { hashImages } from "@/lib/phash";
import { fetchBio, type Bio } from "@/lib/bio";
import { isPublication, listingMatchesPublication } from "@/lib/publication";
import { FavoriteButton } from "../_components/FavoriteButton";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const ARCHITECT_SET = new Set(ARCHITECTS.map((n) => n.toLowerCase()));

type SearchParams = Promise<{ q?: string }>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { q } = await searchParams;
  const query = q?.trim() || "architecture books";
  const title = `${query} — books, prices, and listings`;
  const description = `Browse books by and about ${query}. Live eBay listings aggregated, deduplicated, and cross-referenced with publisher and ISBN data on ${SITE_NAME}.`;
  const canonical = `/browse?q=${encodeURIComponent(query)}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}${canonical}`,
      type: "website",
    },
  };
}

export default async function Browse({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { q } = await searchParams;
  const query = q?.trim() || "Le Corbusier";

  let groups: ReturnType<typeof groupListings> = [];
  let error: string | null = null;
  let bio: Bio | null = null;

  const isArchitectQuery = ARCHITECT_SET.has(query.toLowerCase());

  try {
    const queryIsPublication = isPublication(query);
    const fetchLimit = queryIsPublication ? 100 : 50;
    const [listings, bioResult] = await Promise.all([
      searchArchitectureBooks(query, fetchLimit),
      isArchitectQuery ? fetchBio(query) : Promise.resolve(null),
    ]);
    bio = bioResult;
    const [phashes, details] = await Promise.all([
      hashImages(listings.map((l) => l.image)),
      fetchItemDetails(listings.map((l) => l.itemId)),
    ]);
    const filteredListings = queryIsPublication
      ? listings.filter((l) => {
          const d = details.get(l.itemId);
          return listingMatchesPublication(query, d?.publisher, d?.title ?? l.title);
        })
      : listings;
    groups = groupListings(filteredListings, phashes, details);
  } catch (err) {
    error = err instanceof Error ? err.message : "Unknown error";
  }

  return (
    <div className="min-h-screen bg-white text-[#111]">
      <div className="mx-auto max-w-7xl px-10 py-16">
        <main className="min-w-0">
          <div className="mb-10">
            <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mb-4">
              01 / Selection
            </p>
            <h2 className="text-5xl font-normal leading-[1.05] tracking-tight mb-6">
              {query}
            </h2>
            {!error && (
              <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
                {groups.length} {groups.length === 1 ? "work" : "works"}
              </p>
            )}
          </div>

          {bio && (
            <section className="mb-16 max-w-2xl">
              <div className="w-16 h-px bg-black mb-8" />
              <p className="text-base leading-[1.6] text-[#333]">{bio.text}</p>
              <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] mt-6">
                {bio.source === "wikipedia" ? (
                  <>
                    Source —{" "}
                    <a
                      href={bio.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-black hover:underline"
                    >
                      Wikipedia
                    </a>
                  </>
                ) : (
                  <>Source — AI-generated · verify details</>
                )}
              </p>
            </section>
          )}

          <div className="h-px bg-black mb-10" />
          <div className="flex items-baseline justify-between mb-10">
            <h3 className="text-xs uppercase tracking-[0.3em]">Titles</h3>
            {!error && (
              <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
                {groups.length} {groups.length === 1 ? "work" : "works"}
              </span>
            )}
          </div>

          {error ? (
            <div className="border-t border-b border-black py-6">
              <p className="text-xs uppercase tracking-[0.25em] mb-2">
                Couldn&apos;t load listings
              </p>
              <p className="font-mono text-xs text-[#555]">{error}</p>
            </div>
          ) : groups.length === 0 ? (
            <p className="text-sm text-[#555]">
              No results for &ldquo;{query}&rdquo;.
            </p>
          ) : (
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
                          src={g.image}
                          alt={g.representativeTitle}
                          fill
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          className="object-contain p-4 transition-opacity duration-300 group-hover:opacity-90"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.2em] text-[#9A9A9A]">
                          No image
                        </div>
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
          )}
        </main>
      </div>
    </div>
  );
}
