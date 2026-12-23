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
  const [mobileOpen, setMobileOpen] = useState(false);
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

  // Esc closes the deepest open layer first (letter → overlay).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (openLetter) setOpenLetter(null);
      else if (mobileOpen) setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openLetter, mobileOpen]);

  // Desktop-only: click outside the sticky nav closes the letter panel.
  // Skipped while the mobile overlay is open (the overlay is its own full-
  // screen surface and manages its own closing).
  useEffect(() => {
    if (!openLetter || mobileOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!panelRef.current) return;
      if (panelRef.current.contains(e.target as Node)) return;
      setOpenLetter(null);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [openLetter, mobileOpen]);

  // Close the mobile dropdown on route change (safety net; name links also
  // close it explicitly in their onClick).
  useEffect(() => {
    setMobileOpen(false);
    setOpenLetter(null);
  }, [pathname]);

  const openList = openLetter ? byLetter.get(openLetter) ?? [] : [];

  const closeMobile = () => {
    setMobileOpen(false);
    setOpenLetter(null);
  };

  return (
    <div ref={panelRef} className="sticky top-0 z-30 bg-white border-b border-black">
      <div className="mx-auto max-w-7xl px-4 md:px-10 py-4 flex items-center justify-between gap-4 md:gap-6">
        <Link href="/" className="text-xs uppercase tracking-[0.3em] font-medium shrink-0">
          Troves
        </Link>

        {/* Desktop inline search */}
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

        <nav className="flex items-center gap-4 md:gap-6 text-xs uppercase tracking-[0.25em] shrink-0">
          <Link href="/discover" className="text-[#555] hover:text-black hover:underline">
            Discover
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
          <Link href="/about" className="text-[#555] hover:text-black hover:underline">
            About
          </Link>
        </nav>
      </div>

      {/* Mobile-only: persistent search bar. Focus opens the A–Z dropdown. */}
      <div className="md:hidden px-4 py-2.5 border-t border-[#E5E5E5]">
        <form
          action="/browse"
          method="get"
          onSubmit={(e) => {
            // Tapping the magnifier (or hitting enter) with an empty field
            // used to submit "?q=" and land on a default search. Instead,
            // open the A–Z dropdown so the user can pick an architect.
            const input = e.currentTarget.elements.namedItem("q");
            const value =
              input instanceof HTMLInputElement ? input.value.trim() : "";
            if (!value) {
              e.preventDefault();
              setMobileOpen(true);
              input instanceof HTMLInputElement && input.focus();
            }
          }}
          className="flex items-center border-b border-black"
        >
          <input
            name="q"
            placeholder="Search architect or title"
            onFocus={() => setMobileOpen(true)}
            className="flex-1 min-w-0 bg-transparent px-0 py-1.5 text-sm placeholder:text-[#9A9A9A] outline-none"
          />
          <button
            type="submit"
            aria-label="Search"
            className="shrink-0 p-1.5 -mr-1.5 text-[#111]"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </button>
        </form>
      </div>

      {/* Desktop persistent category + alphabet row */}
      <div className="hidden md:flex mx-auto max-w-7xl px-10 py-2 border-t border-[#E5E5E5] items-center gap-6 overflow-x-auto">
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

      {/* Desktop: letter panel appears inline below the sticky nav */}
      {openLetter && !mobileOpen && (
        <div className="hidden md:block border-t border-[#E5E5E5] bg-white">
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

      {/* Mobile dropdown: opens below the search bar when the input is focused.
          Keeps the search bar visible/typable while the user browses A–Z. */}
      {mobileOpen && (
        <div className="md:hidden absolute left-0 right-0 top-full bg-white border-b border-black shadow-sm max-h-[70vh] overflow-y-auto">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5E5E5]">
            {openLetter ? (
              <button
                type="button"
                onClick={() => setOpenLetter(null)}
                className="text-xs uppercase tracking-[0.25em] text-[#555] hover:text-black hover:underline"
              >
                ← A–Z
              </button>
            ) : (
              <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
                Browse A–Z
              </span>
            )}
            <button
              type="button"
              onClick={closeMobile}
              aria-label="Close"
              className="text-2xl leading-none text-[#555] hover:text-black px-2 -mr-2"
            >
              ×
            </button>
          </div>

          {openLetter === null ? (
            <div className="px-4 py-6">
              <div className="grid grid-cols-5 gap-x-4 gap-y-6 justify-items-center">
                {ALPHABET.map((letter) => {
                  const count = byLetter.get(letter)?.length ?? 0;
                  const enabled = count > 0;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={!enabled}
                      onClick={() => setOpenLetter(letter)}
                      className={
                        "text-3xl font-normal leading-none transition-opacity " +
                        (enabled
                          ? "text-[#111] active:opacity-40"
                          : "text-[#CCC] cursor-default")
                      }
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="px-4 py-4">
              <div className="flex items-baseline justify-between mb-4">
                <h4 className="text-4xl leading-none tracking-tight font-normal">
                  {openLetter}
                </h4>
                <span className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
                  {openList.length} {openList.length === 1 ? "name" : "names"}
                </span>
              </div>
              <ul>
                {openList.map((entry) => (
                  <li key={entry.name}>
                    <Link
                      href={`/browse?q=${encodeURIComponent(entry.name)}`}
                      onClick={closeMobile}
                      className="block py-3 text-base border-b border-[#E5E5E5] text-[#111]"
                    >
                      {entry.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
