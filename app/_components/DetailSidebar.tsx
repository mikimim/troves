"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { ArchitectEntry, Category } from "@/lib/architects";
import { CATEGORIES } from "@/lib/architects";

function isCategory(value: string | null | undefined): value is Category {
  if (!value) return false;
  return (CATEGORIES as readonly string[]).includes(value);
}

export function DetailSidebar({
  architects,
  activeName,
}: {
  architects: readonly ArchitectEntry[];
  activeName: string;
}) {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category");
  const category: Category | "All" = isCategory(categoryParam) ? categoryParam : "All";

  const filtered = useMemo(() => {
    if (category === "All") return architects;
    return architects.filter((e) => e.category === category);
  }, [architects, category]);

  return (
    <aside className="hidden lg:block lg:w-52 lg:shrink-0">
      <div className="lg:sticky lg:top-40">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-xs uppercase tracking-[0.3em]">Index</h3>
          <span className="text-xs uppercase tracking-[0.2em] text-[#9A9A9A]">
            {category === "All" ? filtered.length : category.split(",")[0]}
          </span>
        </div>
        <nav className="max-h-[70vh] overflow-y-auto pr-3 -mr-3">
          <ul className="space-y-0">
            {filtered.map((entry) => {
              const active = entry.name.toLowerCase() === activeName.toLowerCase();
              return (
                <li key={entry.name}>
                  <Link
                    href={`/browse?q=${encodeURIComponent(entry.name)}${
                      category !== "All"
                        ? `&category=${encodeURIComponent(category)}`
                        : ""
                    }`}
                    className={
                      "block py-1 text-sm transition-colors " +
                      (active
                        ? "font-medium underline underline-offset-4"
                        : "text-[#555] hover:text-black")
                    }
                  >
                    {entry.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </aside>
  );
}
