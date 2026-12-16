import { NextResponse } from "next/server";
import { searchArchitectureBooks, fetchItemDetails } from "@/lib/ebay";
import { groupListings } from "@/lib/group";
import { hashImages } from "@/lib/phash";
import { isPublication, listingMatchesPublication } from "@/lib/publication";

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
    const [phashes, details] = await Promise.all([
      hashImages(listings.map((l) => l.image)),
      fetchItemDetails(listings.map((l) => l.itemId)),
    ]);
    const filteredListings = queryIsPublication
      ? listings.filter((l) => {
          const d = details.get(l.itemId);
          return listingMatchesPublication(q, d?.publisher, d?.title ?? l.title);
        })
      : listings;
    const groups = groupListings(filteredListings, phashes, details);
    const group = groups.find((g) => g.slug === slug) ?? null;
    return NextResponse.json({ group });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
