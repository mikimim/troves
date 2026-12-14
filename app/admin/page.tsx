import { readDiscoverCache } from "@/lib/discover";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  const entries = readDiscoverCache();
  return <AdminClient entries={entries} />;
}
