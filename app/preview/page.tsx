import Link from "next/link";
import { Fraunces, Inter, Space_Grotesk, Archivo_Black } from "next/font/google";

const fraunces = Fraunces({ subsets: ["latin"], display: "swap" });
const inter = Inter({ subsets: ["latin"], display: "swap" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], display: "swap" });
const archivoBlack = Archivo_Black({ subsets: ["latin"], weight: "400", display: "swap" });

type SearchParams = Promise<{ style?: string }>;

type Book = {
  title: string;
  author: string;
  publisher: string;
  year: string;
  minPrice: number;
  maxPrice: number;
  listings: number;
};

const BOOKS: Book[] = [
  { title: "Le Corbusier: Le Grand", author: "Jean-Louis Cohen & Tim Benton", publisher: "Phaidon", year: "2008", minPrice: 155.00, maxPrice: 280.00, listings: 5 },
  { title: "Toward an Architecture", author: "Le Corbusier", publisher: "Getty Research Institute", year: "2007", minPrice: 32.50, maxPrice: 48.00, listings: 4 },
  { title: "The Modulor", author: "Le Corbusier", publisher: "Birkhäuser", year: "2004", minPrice: 42.00, maxPrice: 65.00, listings: 3 },
  { title: "Le Corbusier: A Life", author: "Nicholas Fox Weber", publisher: "Knopf", year: "2008", minPrice: 28.00, maxPrice: 44.00, listings: 3 },
  { title: "The Decorative Art of Today", author: "Le Corbusier", publisher: "MIT Press", year: "1987", minPrice: 24.00, maxPrice: 38.00, listings: 2 },
  { title: "Vers une Architecture", author: "Le Corbusier", publisher: "Flammarion", year: "1995", minPrice: 18.50, maxPrice: 29.00, listings: 2 },
];

const BIO = `Charles-Édouard Jeanneret, known as Le Corbusier, was a French-Swiss architectural designer, painter, urban planner and writer who is described as one of the pioneers of what is now regarded as modern architecture. He was born in Switzerland to French-speaking Swiss parents and acquired French nationality in 1930.`;

export default async function Preview({ searchParams }: { searchParams: SearchParams }) {
  const { style } = await searchParams;
  const current = style === "b" ? "b" : style === "c" ? "c" : "a";

  return (
    <div className="min-h-screen bg-zinc-100">
      <nav className="sticky top-0 z-20 bg-white border-b border-zinc-200 px-6 py-3 flex items-center gap-4 text-sm">
        <Link href="/" className="text-zinc-500 hover:text-zinc-900">← Back to app</Link>
        <div className="ml-auto flex gap-2">
          <StyleTab href="/preview?style=a" active={current === "a"} label="A — Editorial Archive" />
          <StyleTab href="/preview?style=b" active={current === "b"} label="B — Gallery White Cube" />
          <StyleTab href="/preview?style=c" active={current === "c"} label="C — Bauhaus-coded" />
        </div>
      </nav>

      {current === "a" && <StyleA />}
      {current === "b" && <StyleB />}
      {current === "c" && <StyleC />}
    </div>
  );
}

function StyleTab({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={
        "px-3 py-1.5 rounded-sm text-xs font-medium transition-colors " +
        (active
          ? "bg-zinc-900 text-white"
          : "bg-white border border-zinc-300 text-zinc-700 hover:bg-zinc-50")
      }
    >
      {label}
    </Link>
  );
}

// ---------- A — EDITORIAL ARCHIVE ----------

function StyleA() {
  return (
    <div className={`${inter.className}`} style={{ backgroundColor: "#F6F2E9", color: "#1C1B18" }}>
      <header className="mx-auto max-w-6xl px-10 pt-16 pb-10 border-b" style={{ borderColor: "#1C1B18" }}>
        <div className="flex items-baseline justify-between">
          <h1 className={`${fraunces.className} text-5xl tracking-tight`} style={{ fontWeight: 400 }}>
            Arch Books
          </h1>
          <p className="text-xs uppercase tracking-[0.2em]" style={{ color: "#8B2E1F" }}>
            Catalogue №4 · Winter 2026
          </p>
        </div>
        <p className={`${fraunces.className} italic text-base mt-3 max-w-md`} style={{ color: "#4A4642" }}>
          An archive of architecture books, sourced continuously from eBay.
        </p>
      </header>

      <main className="mx-auto max-w-6xl px-10 py-12">
        <section className="mb-16 grid grid-cols-12 gap-8 items-start">
          <div className="col-span-1 text-xs uppercase tracking-[0.2em]" style={{ color: "#8B2E1F" }}>
            01
          </div>
          <div className="col-span-11">
            <h2 className={`${fraunces.className} text-4xl mb-1`} style={{ fontWeight: 500 }}>Le Corbusier</h2>
            <p className="text-xs uppercase tracking-[0.2em] mb-6" style={{ color: "#6B6560" }}>
              Swiss-French · 1887–1965 · 41 books in catalogue
            </p>
            <p className={`${fraunces.className} text-lg leading-relaxed max-w-2xl`} style={{ color: "#2A2825" }}>
              {BIO}
            </p>
          </div>
        </section>

        <h3 className="text-xs uppercase tracking-[0.2em] mb-4" style={{ color: "#8B2E1F" }}>
          Selected Titles
        </h3>
        <ul className="grid grid-cols-3 gap-x-8 gap-y-10">
          {BOOKS.map((b, i) => (
            <li key={b.title} className="border-t pt-4" style={{ borderColor: "#1C1B18" }}>
              <div className="aspect-[3/4] mb-4" style={{ backgroundColor: "#E8E2D4" }} />
              <p className="text-xs uppercase tracking-[0.2em] mb-1" style={{ color: "#8B2E1F" }}>
                №{String(i + 1).padStart(2, "0")}
              </p>
              <h4 className={`${fraunces.className} text-xl leading-tight mb-1`} style={{ fontWeight: 500 }}>{b.title}</h4>
              <p className={`${fraunces.className} italic text-sm`} style={{ color: "#4A4642" }}>{b.author}</p>
              <p className="text-xs mt-1" style={{ color: "#6B6560" }}>
                {b.publisher} · {b.year}
              </p>
              <div className="flex items-baseline justify-between mt-4 pt-3 border-t" style={{ borderColor: "#D5CFC0" }}>
                <span className="text-sm">${b.minPrice.toFixed(2)}–{b.maxPrice.toFixed(2)}</span>
                <span className="text-xs uppercase tracking-[0.15em]" style={{ color: "#6B6560" }}>
                  {b.listings} listings
                </span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

// ---------- B — GALLERY WHITE CUBE ----------

function StyleB() {
  return (
    <div className={`${spaceGrotesk.className}`} style={{ backgroundColor: "#FFFFFF", color: "#111111" }}>
      <header className="mx-auto max-w-7xl px-16 pt-24 pb-12">
        <h1 className="text-xs uppercase tracking-[0.3em]">Arch Books</h1>
      </header>

      <main className="mx-auto max-w-7xl px-16 pb-24">
        <section className="mb-24 max-w-3xl">
          <p className="text-xs uppercase tracking-[0.25em] mb-10" style={{ color: "#9A9A9A" }}>
            01 / Le Corbusier
          </p>
          <h2 className="text-6xl font-normal leading-[1.05] tracking-tight mb-10">
            Charles-Édouard<br/>Jeanneret
          </h2>
          <div className="w-16 h-px bg-black mb-10" />
          <p className="text-base leading-[1.6] max-w-xl" style={{ color: "#333333" }}>
            {BIO}
          </p>
          <p className="text-xs uppercase tracking-[0.25em] mt-10" style={{ color: "#9A9A9A" }}>
            Source — Wikipedia
          </p>
        </section>

        <div className="h-px bg-black mb-12" />
        <div className="flex items-baseline justify-between mb-10">
          <h3 className="text-xs uppercase tracking-[0.3em]">Titles</h3>
          <span className="text-xs uppercase tracking-[0.25em]" style={{ color: "#9A9A9A" }}>
            41 works
          </span>
        </div>

        <ul className="grid grid-cols-4 gap-12">
          {BOOKS.slice(0, 4).map((b) => (
            <li key={b.title}>
              <div className="aspect-[3/4] mb-6" style={{ backgroundColor: "#F2F2F2" }} />
              <h4 className="text-base leading-snug mb-2">{b.title}</h4>
              <p className="text-xs uppercase tracking-[0.15em] mb-4" style={{ color: "#777777" }}>
                {b.author}
              </p>
              <p className="text-xs" style={{ color: "#555555" }}>
                {b.publisher}, {b.year}
              </p>
              <p className="text-xs font-mono mt-4">
                ${b.minPrice.toFixed(2)} — {b.maxPrice.toFixed(2)}
              </p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

// ---------- C — BAUHAUS-CODED ----------

function StyleC() {
  return (
    <div className={`${spaceGrotesk.className}`} style={{ backgroundColor: "#EAE7DF", color: "#111111" }}>
      <header className="border-b-2 border-black">
        <div className="mx-auto max-w-7xl px-10 py-6 grid grid-cols-12 gap-4 items-center">
          <h1 className={`${archivoBlack.className} text-3xl uppercase col-span-3`}>Arch/<br/>Books</h1>
          <div className="col-span-6 text-xs uppercase tracking-widest" style={{ color: "#1D3C6E" }}>
            — An index of architecture books —
          </div>
          <div className="col-span-3 text-right text-xs uppercase tracking-widest">
            Vol.01 / №12.2026
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-10 py-16">
        <section className="mb-20 grid grid-cols-12 gap-6">
          <div className="col-span-3">
            <div className={`${archivoBlack.className} text-sm uppercase`} style={{ color: "#1D3C6E" }}>
              Subject
            </div>
            <div className={`${archivoBlack.className} text-3xl uppercase mt-2`}>
              Le<br/>Corbusier
            </div>
            <div className="mt-4 inline-block px-2 py-1 text-xs uppercase font-bold" style={{ backgroundColor: "#1D3C6E", color: "#EAE7DF" }}>
              41 titles
            </div>
          </div>
          <div className="col-span-9">
            <div className={`${archivoBlack.className} text-xs uppercase mb-3`} style={{ color: "#1D3C6E" }}>
              → Biography
            </div>
            <p className="text-base leading-relaxed">
              {BIO}
            </p>
          </div>
        </section>

        <div className="flex items-end justify-between mb-6 border-b-2 border-black pb-2">
          <h3 className={`${archivoBlack.className} text-2xl uppercase`}>Titles /</h3>
          <div className={`${archivoBlack.className} text-sm uppercase`} style={{ color: "#1D3C6E" }}>
            06 of 41 →
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-0 border-l-2 border-t-2 border-black">
          {BOOKS.map((b, i) => (
            <li key={b.title} className="border-r-2 border-b-2 border-black p-5" style={{ backgroundColor: i % 2 === 0 ? "#EAE7DF" : "#E0DCD2" }}>
              <div className="flex items-start justify-between mb-4">
                <span className={`${archivoBlack.className} text-xs`} style={{ color: "#1D3C6E" }}>
                  №{String(i + 1).padStart(2, "0")}
                </span>
                <span className="text-xs uppercase tracking-wide font-bold">{b.listings} LISTINGS</span>
              </div>
              <div className="aspect-[3/4] mb-4 border-2 border-black" style={{ backgroundColor: "#D5D0C4" }} />
              <h4 className={`${archivoBlack.className} text-base uppercase leading-tight mb-2`}>
                {b.title}
              </h4>
              <p className="text-xs uppercase tracking-wide mb-1">{b.author}</p>
              <p className="text-xs" style={{ color: "#555" }}>
                {b.publisher} · {b.year}
              </p>
              <div className="mt-4 pt-3 border-t-2 border-black flex justify-between items-baseline">
                <span className={`${archivoBlack.className} text-lg`} style={{ color: "#1D3C6E" }}>
                  ${b.minPrice.toFixed(0)}
                </span>
                <span className="text-xs uppercase">→ View</span>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
