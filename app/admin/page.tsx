import type { Metadata } from "next";
import { filterBlockedBooks } from "@/lib/blocked";
import { readBlocklist, readDiscoverCacheUnfiltered } from "@/lib/discover";
import { readRelevanceReviewQueue } from "@/lib/relevance-review";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  const blocklist = readBlocklist();
  // Admin keeps held-for-review books visible, but still hides blocked ones.
  const entries = filterBlockedBooks(readDiscoverCacheUnfiltered(), blocklist);
  const reviewQueue = readRelevanceReviewQueue();
  return (
    <AdminClient
      entries={entries}
      blocklist={blocklist}
      reviewQueue={reviewQueue}
    />
  );
}
