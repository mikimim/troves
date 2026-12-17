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
  const slug = searchParams.get("slug")?.trim() ?? "";

  if (!q || !slug) {
    return NextResponse.json({ error: "Missing q or slug" }, { status: 400 });
  }

  try {
    const queryIsPublication = isPublication(q);
    const listings = await searchArchitectureBooks(q, queryIsPublication ? 100 : 50);
    // Cluster by cover first; fetch details only for one representative per
    // unique book. ~5x fewer eBay calls per live-listings load.
    const { phashes, details } = await hashAndFetchDetailsClustered(listings);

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
    const group = groups.find((g) => g.slug === slug) ?? null;
    return NextResponse.json({ group });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
