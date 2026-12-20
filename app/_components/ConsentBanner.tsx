"use client";

import Link from "next/link";
import { useConsent } from "./useConsent";

// Sticky banner that only appears when the user has not yet made a choice.
// Accepting enables Vercel Analytics (see ConditionalAnalytics); rejecting
// keeps it disabled. Decision persists in localStorage and can be changed
// later via the "Cookie settings" link in the footer.
export function ConsentBanner() {
  const [state, set] = useConsent();

  if (state !== "unset") return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie and tracking consent"
      className="fixed inset-x-0 bottom-0 z-40 bg-white border-t border-black shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.1)]"
    >
      <div className="mx-auto max-w-7xl px-6 md:px-10 py-5 flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
        <p className="flex-1 text-sm text-[#222] leading-[1.55]">
          Troves uses a required cookie to keep you signed in and, with your
          permission, anonymized traffic analytics to understand how the
          archive is used. See our{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
        <div className="flex gap-3 shrink-0">
          <button
            type="button"
            onClick={() => set("rejected")}
            className="text-xs uppercase tracking-[0.2em] text-[#555] hover:text-black hover:underline px-3 py-2"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => set("accepted")}
            className="text-xs uppercase tracking-[0.25em] font-medium bg-black text-white px-5 py-2 hover:bg-[#222]"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
