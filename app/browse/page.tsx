import type { Metadata } from "next";
import { ARCHITECTS } from "@/lib/architects";
import { fetchBio, type Bio } from "@/lib/bio";
import { LiveBrowseGrid } from "../_components/LiveBrowseGrid";
import { findCachedBooksForQuery } from "@/lib/book-resolve";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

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
  const description = `Browse books by and about ${query} on ${SITE_NAME} — aggregated, deduplicated, and cross-referenced by title, publisher, and ISBN.`;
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

  const isArchitectQuery = ARCHITECT_SET.has(query.toLowerCase());
  // Bio fetch hits Wikipedia (and optionally Claude), not eBay — safe to keep
  // on the server even while the eBay quota is throttled.
  const bio: Bio | null = isArchitectQuery ? await fetchBio(query) : null;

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
          </div>

          {bio && (
            <section className="mb-16 max-w-2xl">
              <div className="w-16 h-px bg-black mb-8" />
              <p className="text-base leading-[1.6] text-[#333]">{bio.text}</p>
            </section>
          )}

          <div className="h-px bg-black mb-10" />
          <div className="flex items-baseline justify-between mb-10">
            <h3 className="text-xs uppercase tracking-[0.3em]">Titles</h3>
          </div>

          <LiveBrowseGrid
            query={query}
            entries={findCachedBooksForQuery(query)}
          />
        </main>
      </div>
    </div>
  );
}
