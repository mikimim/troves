import { NextResponse } from "next/server";
import { searchArchitectureBooks } from "@/lib/ebay";
import { groupListings } from "@/lib/group";
import { hashAndFetchDetailsClustered } from "@/lib/pre-cluster";
import { isPublication, listingMatchesPublication } from "@/lib/publication";
import { readBlocklist } from "@/lib/discover";
import { normalizeTitle } from "@/lib/normalize";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return NextResponse.json({ error: "Missing q" }, { status: 400 });
  }

  try {
    const queryIsPublication = isPublication(q);
    const fetchLimit = queryIsPublication ? 100 : 50;
    const listings = await searchArchitectureBooks(q, fetchLimit);
    // Cluster by cover first so we only fetch details for one representative
    // per unique book — cuts ~50 Item API calls per request down to ~10.
    const { phashes, details } = await hashAndFetchDetailsClustered(listings);

    // Drop any listing that matches the admin blocklist. A listing is blocked
    // if its itemId, its ISBN (from details), or its normalized title (from
    // details.title or the search-result title) matches a blocklist entry.
    const blocklist = readBlocklist();
    const blockedItemIds = new Set(blocklist.map((b) => b.itemId).filter(Boolean) as string[]);
    const blockedIsbns = new Set(blocklist.map((b) => b.isbn).filter(Boolean) as string[]);
    const blockedTitleKeys = new Set(blocklist.map((b) => b.titleKey).filter(Boolean));

    const notBlocked = listings.filter((l) => {
      if (l.itemId && blockedItemIds.has(l.itemId)) return false;
      const d = details.get(l.itemId);
      if (d?.isbn && blockedIsbns.has(d.isbn)) return false;
      const key = normalizeTitle(d?.title ?? l.title);
      if (key && blockedTitleKeys.has(key)) return false;
      return true;
    });

    const filteredListings = queryIsPublication
      ? notBlocked.filter((l) => {
          const d = details.get(l.itemId);
          return listingMatchesPublication(q, d?.publisher, d?.title ?? l.title);
        })
      : notBlocked;
    const groups = groupListings(filteredListings, phashes, details);
    return NextResponse.json({ groups });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
