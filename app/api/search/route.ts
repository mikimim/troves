import { NextResponse } from "next/server";
import { filterBlockedBooks } from "@/lib/blocked";
import { findCachedBooksForQuery } from "@/lib/book-resolve";
import { readBlocklist } from "@/lib/discover";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "architecture book";
  const limit = Number(searchParams.get("limit") ?? "24");
  const entries = filterBlockedBooks(
    findCachedBooksForQuery(q),
    readBlocklist(),
  ).slice(0, Number.isFinite(limit) && limit > 0 ? limit : 24);
  return NextResponse.json({ listings: entries });
}
