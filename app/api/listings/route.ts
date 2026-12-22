import { NextResponse } from "next/server";
import { findCachedBook } from "@/lib/book-resolve";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const slug = searchParams.get("slug")?.trim() ?? "";

  if (!q || !slug) {
    return NextResponse.json({ error: "Missing q or slug" }, { status: 400 });
  }

  const entry = findCachedBook(slug, q);
  return NextResponse.json({ entry: entry ?? null });
}
