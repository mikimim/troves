"use server";

import { revalidatePath } from "next/cache";
import {
  deleteCacheEntry,
  updateCacheEntry,
  type DiscoverEntry,
} from "@/lib/discover";

type UpdatePayload = Partial<Omit<DiscoverEntry, "name">>;

export async function deleteEntry(name: string): Promise<{ ok: boolean }> {
  const ok = deleteCacheEntry(name);
  if (ok) {
    revalidatePath("/");
    revalidatePath("/discover");
    revalidatePath("/admin");
  }
  return { ok };
}

export async function updateEntry(
  name: string,
  patch: UpdatePayload,
): Promise<{ ok: boolean; entry: DiscoverEntry | null }> {
  const entry = updateCacheEntry(name, patch);
  if (entry) {
    revalidatePath("/");
    revalidatePath("/discover");
    revalidatePath("/admin");
  }
  return { ok: !!entry, entry };
}
