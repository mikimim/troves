import type { Metadata } from "next";
import { CollectibilityPips } from "@/app/_components/CollectibilityPips";
import {
  COLLECTIBILITY_GUIDE,
  collectibilityGuideResult,
} from "@/lib/collectibility";
import { SITE_NAME, SHOW_COLLECTIBILITY } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: SHOW_COLLECTIBILITY
    ? "What Troves is, and how the five-point collectibility pip scale is scored from observed market signals."
    : "What Troves is — an evolving archive of secondhand architecture, design, and theory books.",
};

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 md:px-10 py-20 md:py-28 text-[#222] leading-[1.6]">
      <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
        About
      </p>
      <h1 className="text-4xl md:text-5xl font-normal leading-[1.1] tracking-tight mb-8">
        {SITE_NAME}
      </h1>
      <p className="text-base mb-4">
        Troves is an evolving archive of secondhand architecture, design, and
        theory books. Each weekly issue gathers titles currently circulating on
        the secondary market and presents them as a quiet catalogue — covers,
        bibliographic facts, and live seller copies.
      </p>
      {SHOW_COLLECTIBILITY && (
        <>
          <p className="text-base mb-16">
            The five-point collectibility scale below is the same pip row shown on
            catalogue cards and book pages. It is a reading of observed market
            signals for that title, not a certificate for any single copy.
          </p>

          <section id="collectibility" className="scroll-mt-36">
            <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
              Collectibility
            </p>
            <h2 className="text-3xl md:text-4xl font-normal leading-[1.1] tracking-tight mb-6">
              A five-point pip scale
            </h2>
            <p className="text-base mb-12">
              Each title carries one to five pips. The labels are editorial
              shorthand for how a book is circulating now: widely available trade
              copies at one end, rare landmark editions at the other.
            </p>

            <ol className="mb-12">
              {COLLECTIBILITY_GUIDE.map((tier) => (
                <li
                  key={tier.score}
                  className="border-t border-black py-8 first:pt-8"
                >
                  <div className="flex items-baseline gap-4 mb-3">
                    <span className="font-[family-name:var(--font-mono)] text-xs text-[#9A9A9A] tabular-nums">
                      {String(tier.score).padStart(2, "0")}
                    </span>
                    <CollectibilityPips
                      result={collectibilityGuideResult(tier.score)}
                      variant="detail"
                    />
                  </div>
                  <p className="text-base pl-10">{tier.description}</p>
                </li>
              ))}
            </ol>

            <h3 className="text-xl font-medium mb-4 border-t border-black pt-6">
              How a rating is made
            </h3>
            <p className="text-base">
              Troves scores each title from observed market signals in the current
              catalogue: the count of active eBay listings, median and floor
              secondary-market prices, whether the book comes from a specialty or
              small-press imprint, publication age considered together with market
              pricing, and verified copy-level cues in listing text such as signed,
              slipcase, or first edition. Ratings reflect current market signals
              only — they do not guarantee resale value or certify that an
              individual seller&apos;s copy is a first edition.
            </p>
          </section>
        </>
      )}
    </main>
  );
}
