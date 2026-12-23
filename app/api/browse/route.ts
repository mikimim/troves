import { NextResponse } from "next/server";
import { filterBlockedBooks } from "@/lib/blocked";
import { findCachedBooksForQuery } from "@/lib/book-resolve";
import { readBlocklist } from "@/lib/discover";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return NextResponse.json({ error: "Missing q" }, { status: 400 });
  }

  return NextResponse.json({
    entries: filterBlockedBooks(findCachedBooksForQuery(q), readBlocklist()),
  });
}
