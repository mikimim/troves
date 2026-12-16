"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { sizedEbayImage } from "@/lib/ebay";
import type { BookGroup } from "@/lib/group";

type State =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "ok"; group: BookGroup | null }
  | { phase: "error"; message: string };

export function LiveListings({ slug, query }: { slug: string; query: string }) {
  const [state, setState] = useState<State>({ phase: "idle" });

  useEffect(() => {
    let alive = true;
    setState({ phase: "loading" });
    const url = `/api/listings?q=${encodeURIComponent(query)}&slug=${encodeURIComponent(slug)}`;
    fetch(url)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) {
          setState({ phase: "error", message: body.error ?? `HTTP ${res.status}` });
          return;
        }
        setState({ phase: "ok", group: body.group ?? null });
      })
      .catch((err) => {
        if (!alive) return;
        setState({
          phase: "error",
          message: err instanceof Error ? err.message : "Network error",
        });
      });
    return () => {
      alive = false;
    };
  }, [slug, query]);

  if (state.phase === "loading" || state.phase === "idle") {
    return (
      <div className="border-t border-black py-10">
        <p className="text-xs uppercase tracking-[0.25em] text-[#9A9A9A]">
          Loading live listings…
        </p>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="border-t border-b border-black py-10">
        <p className="text-xs uppercase tracking-[0.25em] mb-3">
          Live listings temporarily unavailable
        </p>
        <p className="text-sm text-[#555] leading-[1.6]">
          Couldn&apos;t load sellers right now. This is usually transient — try
          again in a few minutes.
        </p>
      </div>
    );
  }

  const { group } = state;
  if (!group) {
    return (
      <div className="border-t border-black py-10">
        <p className="text-xs uppercase tracking-[0.25em] mb-3">No active sellers</p>
        <p className="text-sm text-[#555] leading-[1.6]">
          No current listings matched this title. Check back in a few days — the
          archive reshuffles as new copies come up.
        </p>
      </div>
    );
  }

  return (
    <>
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
    </>
  );
}
