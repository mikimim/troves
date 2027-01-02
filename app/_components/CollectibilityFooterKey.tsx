import Link from "next/link";
import { CollectibilityPips } from "./CollectibilityPips";
import {
  COLLECTIBILITY_GUIDE,
  collectibilityGuideResult,
} from "@/lib/collectibility";
import { SHOW_COLLECTIBILITY } from "@/lib/site";

// Quiet site-wide index of the five collectibility pip levels.
// Kept as its own module so it can be restyled or removed without
// touching the rest of the footer.
export function CollectibilityFooterKey() {
  if (!SHOW_COLLECTIBILITY) return null;

  return (
    <div className="mx-auto max-w-7xl px-6 md:px-10 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between gap-x-8 gap-y-3">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#9A9A9A] md:gap-x-3">
          {COLLECTIBILITY_GUIDE.map((tier, index) => (
            <li key={tier.score} className="inline-flex items-center gap-1.5">
              {index > 0 && (
                <span
                  aria-hidden
                  className="mr-1.5 hidden text-[#C8C8C8] md:inline"
                >
                  ·
                </span>
              )}
              <CollectibilityPips
                result={collectibilityGuideResult(tier.score)}
              />
              <span>{tier.label}</span>
            </li>
          ))}
        </ul>
        <Link
          href="/about#collectibility"
          className="shrink-0 text-[11px] uppercase tracking-[0.25em] text-[#9A9A9A] hover:text-black hover:underline underline-offset-4"
        >
          How ratings work →
        </Link>
      </div>
    </div>
  );
}
