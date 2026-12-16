import type { Metadata } from "next";
import { readBlocklist, readDiscoverCache } from "@/lib/discover";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  const entries = readDiscoverCache();
  const blocklist = readBlocklist();
  return <AdminClient entries={entries} blocklist={blocklist} />;
}
