import type { Metadata } from "next";
import { readDiscoverCache } from "@/lib/discover";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  const entries = readDiscoverCache();
  return <AdminClient entries={entries} />;
}
