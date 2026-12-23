import { NextResponse } from "next/server";
import { isBlockedBook } from "@/lib/blocked";
import { findCachedBook } from "@/lib/book-resolve";
import { readBlocklist } from "@/lib/discover";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const slug = searchParams.get("slug")?.trim() ?? "";

  if (!q || !slug) {
    return NextResponse.json({ error: "Missing q or slug" }, { status: 400 });
  }

  const entry = findCachedBook(slug, q);
  if (entry && isBlockedBook(entry, readBlocklist())) {
    return NextResponse.json({ entry: null });
  }
  return NextResponse.json({ entry: entry ?? null });
}
