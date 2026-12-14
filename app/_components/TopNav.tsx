"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ArchitectEntry, Category } from "@/lib/architects";
import { CATEGORIES } from "@/lib/architects";
import { onBookshelfChange, readBookshelf } from "@/lib/bookshelf";

function isCategory(value: string | null | undefined): value is Category {
  if (!value) return false;
  return (CATEGORIES as readonly string[]).includes(value);
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function firstLetter(name: string): string {
  const c = name[0]?.toUpperCase() ?? "";
  return /[A-Z]/.test(c) ? c : "#";
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function TopNav({ architects }: { architects: readonly ArchitectEntry[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category");
  const category: Category | "All" = isCategory(categoryParam) ? categoryParam : "All";

  const setCategory = (next: Category | "All") => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "All") params.delete("category");
    else params.set("category", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const [openLetter, setOpenLetter] = useState<string | null>(null);
  const [shelfCount, setShelfCount] = useState<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setShelfCount(readBookshelf().length);
    return onBookshelfChange(() => setShelfCount(readBookshelf().length));
  }, []);

  const scoped = useMemo(() => {
    if (category === "All") return architects;
    return architects.filter((e) => e.category === category);
  }, [architects, category]);

  const byLetter = useMemo(() => {
    const map = new Map<string, ArchitectEntry[]>();
    for (const e of scoped) {
      const l = firstLetter(e.name);
      const arr = map.get(l) ?? [];
      arr.push(e);
      map.set(l, arr);
    }
    return map;
  }, [scoped]);

  useEffect(() => {
    if (!openLetter) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenLetter(null);
    };
    const onClick = (e: MouseEvent) => {
      if (!panelRef.current) return;
      if (panelRef.current.contains(e.target as Node)) return;
      setOpenLetter(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [openLetter]);

  const openList = openLetter ? byLetter.get(openLetter) ?? [] : [];

  return (
    <div ref={panelRef} className="sticky top-0 z-30 bg-white border-b border-black">
      <div className="mx-auto max-w-7xl px-10 py-4 flex items-center justify-between gap-6">
        <Link href="/" className="text-xs uppercase tracking-[0.3em] font-medium shrink-0">
          Troves
        </Link>

        <form action="/browse" method="get" className="hidden md:flex items-center flex-1 max-w-md mx-6">
          <input
            name="q"
            placeholder="Search architect or title"
            className="flex-1 bg-transparent border-b border-black px-0 py-1.5 text-sm placeholder:text-[#9A9A9A] outline-none focus:border-b-2"
          />
          <button
            type="submit"
            className="ml-4 text-xs uppercase tracking-[0.2em] font-medium hover:underline"
          >
            Search →
          </button>
        </form>

        <nav className="flex items-center gap-6 text-xs uppercase tracking-[0.25em] shrink-0">
          <Link href="/discover" className="text-[#555] hover:text-black hover:underline">
            Discover
          </Link>
          <Link href="/browse" className="text-[#555] hover:text-black hover:underline">
            Browse
          </Link>
          <Link
            href="/bookshelf"
            className="text-[#555] hover:text-black hover:underline"
          >
            Bookshelf
            {shelfCount !== null && shelfCount > 0 && (
              <span className="ml-1.5 text-[#111]">({shelfCount})</span>
            )}
          </Link>
          <Link href="/#colophon" className="text-[#555] hover:text-black hover:underline hidden sm:inline">
            Colophon
          </Link>
        </nav>
      </div>

      <div className="mx-auto max-w-7xl px-10 py-2 border-t border-[#E5E5E5] flex items-center gap-6 overflow-x-auto">
        <select
          value={category}
          onChange={(e) => {
            const next = e.target.value as Category | "All";
            setCategory(next);
            setOpenLetter(null);
          }}
          className="text-xs uppercase tracking-[0.2em] bg-transparent border-none outline-none cursor-pointer pr-4 shrink-0"
        >
          <option value="All">All · {architects.length}</option>
          {CATEGORIES.map((cat) => {
            const count = architects.filter((e) => e.category === cat).length;
            if (count === 0) return null;
            return (
              <option key={cat} value={cat}>
                {cat} · {count}
              </option>
            );
          })}
        </select>

        <div className="w-px h-4 bg-[#E5E5E5] shrink-0" />

        <div className="flex gap-1 flex-1">
          {ALPHABET.map((letter) => {
            const count = byLetter.get(letter)?.length ?? 0;
            const enabled = count > 0;
            const active = openLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                disabled={!enabled}
                onClick={() => setOpenLetter(active ? null : letter)}
                className={
                  "min-w-[1.75rem] h-7 flex items-center justify-center text-xs font-medium transition-colors " +
                  (active
                    ? "bg-black text-white"
                    : enabled
                      ? "text-[#555] hover:bg-[#F2F2F2] hover:text-black"
                      : "text-[#CCC] cursor-default")
                }
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>

      {openLetter && (
        <div className="border-t border-[#E5E5E5] bg-white">
          <div className="mx-auto max-w-7xl px-10 py-8">
            <div className="flex items-baseline justify-between mb-6">
              <h4 className="text-5xl leading-none tracking-tight font-normal">
                {openLetter}
              </h4>
              <div className="flex items-baseline gap-6">
                <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
                  {openList.length} {openList.length === 1 ? "name" : "names"}
                  {category !== "All" && ` · ${category}`}
                </span>
                <button
                  type="button"
                  onClick={() => setOpenLetter(null)}
                  aria-label="Close panel"
                  className="text-xs uppercase tracking-[0.25em] text-[#555] hover:text-black hover:underline"
                >
                  Close ×
                </button>
              </div>
            </div>
            <ul className="columns-2 sm:columns-3 lg:columns-4 gap-x-8 gap-y-1">
              {openList.map((entry) => (
                <li key={entry.name} className="break-inside-avoid">
                  <Link
                    href={`/browse?q=${encodeURIComponent(entry.name)}`}
                    onClick={() => setOpenLetter(null)}
                    className="block py-1 text-sm text-[#555] hover:text-black hover:underline underline-offset-4"
                  >
                    {entry.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
