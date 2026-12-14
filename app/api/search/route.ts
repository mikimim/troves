import { NextResponse } from "next/server";
import { searchArchitectureBooks } from "@/lib/ebay";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "architecture book";
  const limit = Number(searchParams.get("limit") ?? "24");

  try {
    const listings = await searchArchitectureBooks(q, limit);
    return NextResponse.json({ listings });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
