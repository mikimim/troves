import Image from "next/image";
import Link from "next/link";
import { CATEGORIES, type Category } from "@/lib/architects";
import {
  readDiscoverCache,
  readDiscoverCacheUpdatedAt,
  shuffle,
  type DiscoverEntry,
} from "@/lib/discover";
import { PixelAssembly } from "./_components/PixelAssembly";

export const dynamic = "force-dynamic";

const ROW_SIZE = 6;

type Row = {
  category: Category;
  entries: DiscoverEntry[];
};

function formatPullDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

function formatLastPull(iso: string | null): string {
  const d = formatPullDate(iso);
  return d ? `Last pull · ${d}` : "Awaiting first pull";
}

export default function Home() {
  const cache = readDiscoverCache();
  const updatedAt = readDiscoverCacheUpdatedAt();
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
          <div className="flex items-baseline justify-between mb-14">
            <p className="flex items-baseline gap-2.5 text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
              <span>Last pull</span>
              {formatPullDate(updatedAt) ? (
                <span className="text-base font-[family-name:var(--font-mono)] text-[#111] tabular-nums tracking-normal leading-none normal-case">
                  {formatPullDate(updatedAt)}
                </span>
              ) : (
                <span>Awaiting first pull</span>
              )}
            </p>
            <p className="hidden sm:flex items-baseline gap-2.5 text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
              <span className="text-base font-[family-name:var(--font-mono)] text-[#111] tabular-nums tracking-normal leading-none">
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
            An evolving archive of architecture, design, and theory books —
            catalogued, cross-referenced, and sourced live from eBay.
          </p>
        </section>

        {rows.map((row, i) => (
          <section
            key={row.category}
            className="mx-auto max-w-7xl px-10 py-20 border-b border-black"
          >
            <div className="flex items-baseline justify-between mb-10">
              <div className="flex items-baseline gap-6">
                <span className="text-xs font-[family-name:var(--font-mono)] text-[#9A9A9A]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="text-3xl tracking-tight font-normal">{row.category}</h3>
              </div>
              <Link
                href={`/discover?category=${encodeURIComponent(row.category)}`}
                className="text-xs uppercase tracking-[0.25em] text-[#555] hover:text-black hover:underline"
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
                      href={`/browse?q=${encodeURIComponent(e.name)}`}
                      className="block"
                    >
                      <div className="aspect-[3/4] relative bg-[#F2F2F2] mb-3 overflow-hidden">
                        {e.image ? (
                          <Image
                            src={e.image}
                            alt={e.title}
                            fill
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
                            className="object-contain p-2 transition-opacity duration-300 group-hover:opacity-85"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.2em] text-[#9A9A9A]">
                            No cover
                          </div>
                        )}
                      </div>
                      <h4 className="text-xs leading-[1.3] mb-1 line-clamp-2 group-hover:underline">
                        {e.name}
                      </h4>
                      {e.year && (
                        <p className="text-[10px] text-[#777]">{e.year}</p>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {/* Colophon */}
        <section
          id="colophon"
          className="mx-auto max-w-7xl px-10 py-24"
        >
          <div className="flex items-baseline justify-between mb-16">
            <h3 className="text-xs uppercase tracking-[0.3em]">Colophon</h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-7 max-w-2xl">
              <p className="text-base leading-[1.65] text-[#222] mb-6">
                Troves is a living catalogue of books about and by architects,
                designers, critics, historians, and theorists. Each title links
                to live listings on eBay, deduplicated by ISBN and perceptual
                image matching so that one book is one entry — no matter how
                many sellers list it under different names.
              </p>
              <p className="text-base leading-[1.65] text-[#222]">
                Architect biographies draw from Wikipedia where available and
                are otherwise generated by Claude. Visit the browse view to
                filter by category, search by name, or jump by letter.
              </p>
            </div>

            <dl className="lg:col-span-5 space-y-5 text-sm">
              <div className="flex gap-8 border-b border-[#E5E5E5] pb-4">
                <dt className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] w-28 shrink-0 pt-0.5">
                  Listings
                </dt>
                <dd>eBay Browse API</dd>
              </div>
              <div className="flex gap-8 border-b border-[#E5E5E5] pb-4">
                <dt className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] w-28 shrink-0 pt-0.5">
                  Biographies
                </dt>
                <dd>Wikipedia · Claude (Anthropic)</dd>
              </div>
              <div className="flex gap-8 border-b border-[#E5E5E5] pb-4">
                <dt className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] w-28 shrink-0 pt-0.5">
                  Typography
                </dt>
                <dd>Space Grotesk · JetBrains Mono</dd>
              </div>
              <div className="flex gap-8 border-b border-[#E5E5E5] pb-4">
                <dt className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A] w-28 shrink-0 pt-0.5">
                  Catalogue
                </dt>
                <dd>{cache.length} cached titles</dd>
              </div>
            </dl>
          </div>
        </section>

        <footer className="mx-auto max-w-7xl px-10 py-10 border-t border-black">
          <div className="text-xs uppercase tracking-[0.25em] text-[#555]">
            Troves · {formatLastPull(updatedAt)}
          </div>
        </footer>
      </main>
    </div>
  );
}
