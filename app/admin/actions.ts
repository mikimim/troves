"use server";

// Dynamic imports inside each action keep lib/discover (which uses node:fs)
// out of Turbopack's static module graph for the client bundle. Static import
// of revalidatePath is fine — Turbopack treats Next.js server primitives
// correctly.

import { revalidatePath } from "next/cache";
import type { DiscoverEntry } from "@/lib/discover-types";

type UpdatePayload = Partial<Omit<DiscoverEntry, "name">>;

export async function deleteEntry(
  name: string,
): Promise<{ ok: boolean; title?: string }> {
  const {
    addToBlocklist,
    blockedListingFromBook,
    deleteCacheEntry,
    pruneBlockedFromDiscoverCache,
    readDiscoverCacheUnfiltered,
  } = await import("@/lib/discover");
  const { pruneBlockedSummaries, summaryKey } = await import("@/lib/book-summary");
  const { ebayItemUrl } = await import("@/lib/ebay-url");

  const entry = readDiscoverCacheUnfiltered().find(
    (e) => e.name.toLowerCase() === name.toLowerCase(),
  );
  if (!entry) return { ok: false };

  // Persist ISBN(s) and the normalized title so a later listing of the same
  // book is caught even if eBay assigns a new item ID.
  addToBlocklist(
    blockedListingFromBook({
      itemId: entry.itemId ?? null,
      isbn: entry.isbn ?? null,
      title: entry.title,
      slug: entry.slug,
      name: entry.name,
      url: entry.url ?? ebayItemUrl(entry.itemId),
    }),
  );

  deleteCacheEntry(name);
  pruneBlockedFromDiscoverCache();
  const remaining = readDiscoverCacheUnfiltered();
  pruneBlockedSummaries(remaining.map((item) => summaryKey(item)));
  revalidatePath("/");
  revalidatePath("/discover");
  revalidatePath("/browse");
  revalidatePath("/book");
  revalidatePath(`/book/${entry.slug}`);
  revalidatePath("/admin");
  return { ok: true, title: entry.title };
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

export async function keepFlaggedBook(
  name: string,
): Promise<{ ok: boolean; title?: string }> {
  const { readDiscoverCacheUnfiltered } = await import("@/lib/discover");
  const { keepSummaryReview } = await import("@/lib/book-summary");

  const entry = readDiscoverCacheUnfiltered().find(
    (e) => e.name.toLowerCase() === name.toLowerCase(),
  );
  if (!entry) return { ok: false };

  const ok = keepSummaryReview(entry);
  if (ok) {
    revalidatePath("/");
    revalidatePath("/discover");
    revalidatePath("/browse");
    revalidatePath("/book");
    revalidatePath(`/book/${entry.slug}`);
    revalidatePath("/admin");
  }
  return { ok, title: entry.title };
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
