import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { blockReviewItems, keepReviewItems } from "@/lib/review-actions";
import { readRelevanceReviewQueue } from "@/lib/relevance-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ReviewAction = "keep" | "block";

function isReviewAction(value: unknown): value is ReviewAction {
  return value === "keep" || value === "block";
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const payload = body as { action?: unknown; keys?: unknown };
  if (!isReviewAction(payload.action)) {
    return NextResponse.json(
      { error: "Action must be keep or block." },
      { status: 400 },
    );
  }
  if (
    !Array.isArray(payload.keys) ||
    payload.keys.some((key) => typeof key !== "string")
  ) {
    return NextResponse.json(
      { error: "Keys must be an array of review item keys." },
      { status: 400 },
    );
  }

  const keys = payload.keys.map((key) => key.trim()).filter(Boolean);
  if (keys.length === 0) {
    return NextResponse.json(
      { error: "Select at least one review item." },
      { status: 400 },
    );
  }

  const result =
    payload.action === "keep" ? keepReviewItems(keys) : blockReviewItems(keys);

  revalidatePath("/");
  revalidatePath("/discover");
  revalidatePath("/browse");
  revalidatePath("/book");
  revalidatePath("/admin");

  return NextResponse.json({
    ok: result.failed.length === 0,
    action: payload.action,
    succeeded: result.succeeded,
    failed: result.failed,
    queue: readRelevanceReviewQueue(),
  });
}
