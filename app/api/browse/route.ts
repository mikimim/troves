import { NextResponse } from "next/server";
import { findCachedBooksForQuery } from "@/lib/book-resolve";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return NextResponse.json({ error: "Missing q" }, { status: 400 });
  }

  return NextResponse.json({ entries: findCachedBooksForQuery(q) });
}
