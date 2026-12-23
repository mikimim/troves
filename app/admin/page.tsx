import type { Metadata } from "next";
import { readBlocklist, readDiscoverCacheUnfiltered } from "@/lib/discover";
import { readRelevanceReviewQueue } from "@/lib/relevance-review";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  const entries = readDiscoverCacheUnfiltered();
  const blocklist = readBlocklist();
  const reviewQueue = readRelevanceReviewQueue();
  return (
    <AdminClient
      entries={entries}
      blocklist={blocklist}
      reviewQueue={reviewQueue}
    />
  );
}
