"use server";

// Dynamic imports inside each action keep lib/discover (which uses node:fs)
// out of Turbopack's static module graph for the client bundle. Without this,
// AdminClient.tsx → ./actions → @/lib/discover pulls fs into the browser
// chunk and Turbopack errors with "chunking context does not support external
// modules". Static import of revalidatePath is fine — it's a Next.js server
// primitive and Turbopack treats it correctly.

import { revalidatePath } from "next/cache";
import type { DiscoverEntry } from "@/lib/discover-types";

type UpdatePayload = Partial<Omit<DiscoverEntry, "name">>;

export async function deleteEntry(name: string): Promise<{ ok: boolean }> {
  const {
    addToBlocklist,
    deleteCacheEntry,
    readDiscoverCache,
    titleKeyFor,
  } = await import("@/lib/discover");
  const { ebayItemUrl } = await import("@/lib/ebay-url");

  const entry = readDiscoverCache().find(
    (e) => e.name.toLowerCase() === name.toLowerCase(),
  );
  if (!entry) return { ok: false };

  // Block before delete, so the next warmup won't re-pick this listing.
  addToBlocklist({
    itemId: entry.itemId ?? null,
    isbn: entry.isbn ?? null,
    titleKey: titleKeyFor(entry.title),
    name: entry.name,
    title: entry.title,
    url: entry.url ?? ebayItemUrl(entry.itemId),
    blockedAt: new Date().toISOString(),
  });

  const ok = deleteCacheEntry(name);
  if (ok) {
    revalidatePath("/");
    revalidatePath("/discover");
    revalidatePath("/admin");
  }
  return { ok };
}

export async function unblockListing(signature: {
  itemId: string | null;
  isbn: string | null;
  titleKey: string;
  name: string;
}): Promise<{ ok: boolean }> {
  const { removeFromBlocklist } = await import("@/lib/discover");
  const ok = removeFromBlocklist(signature);
  if (ok) revalidatePath("/admin");
  return { ok };
}

export async function updateEntry(
  name: string,
  patch: UpdatePayload,
): Promise<{ ok: boolean; entry: DiscoverEntry | null }> {
  const { updateCacheEntry } = await import("@/lib/discover");
  const entry = updateCacheEntry(name, patch);
  if (entry) {
    revalidatePath("/");
    revalidatePath("/discover");
    revalidatePath("/admin");
  }
  return { ok: !!entry, entry };
}
