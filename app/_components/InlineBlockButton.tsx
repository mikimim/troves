"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteEntry } from "@/app/admin/actions";
import { useAdminMode } from "./useAdminMode";

// Overlay button that only renders when admin mode is on. Positioned by the
// caller — wrap this in a container with `relative` and expect the button to
// place itself. Clicking blocks the listing (same action as /admin's Delete).
// Writes to data/discover-cache.json, so it fails on Vercel's read-only fs —
// treat this as a local-dev curation tool.
export function InlineBlockButton({
  name,
  title,
}: {
  name: string;
  title: string;
}) {
  const [enabled] = useAdminMode();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (!enabled) return null;

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Block "${title}" (${name})?`)) return;
    startTransition(async () => {
      try {
        const result = await deleteEntry(name);
        if (!result.ok) {
          alert(`Block failed — entry "${name}" not found in cache.`);
          return;
        }
        router.refresh();
      } catch (err) {
        alert(
          `Block failed: ${err instanceof Error ? err.message : "Unknown error"}. ` +
            "This action writes to data/discover-cache.json and won't work on Vercel.",
        );
      }
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isPending}
      aria-label={`Block ${title}`}
      title={`Block ${title}`}
      className="absolute top-2 right-2 z-10 bg-white/95 text-[#B00] text-[10px] uppercase tracking-[0.2em] px-2 py-1 border border-[#B00] hover:bg-[#B00] hover:text-white disabled:opacity-50"
    >
      × Block
    </button>
  );
}
