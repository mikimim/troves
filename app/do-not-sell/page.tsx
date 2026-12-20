import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Do Not Sell or Share My Personal Information",
  description:
    "CCPA/CPRA disclosure: Troves does not sell or share personal information for cross-context behavioral advertising.",
};

export default function DoNotSellPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 md:px-10 py-20 md:py-28 text-[#222] leading-[1.6]">
      <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
        Your California Privacy Rights
      </p>
      <h1 className="text-4xl md:text-5xl font-normal leading-[1.1] tracking-tight mb-10">
        Do Not Sell or Share My Personal Information
      </h1>

      <p className="text-base mb-6">
        Under the California Consumer Privacy Act (CCPA) and California
        Privacy Rights Act (CPRA), you have the right to opt out of the
        &ldquo;sale&rdquo; or &ldquo;sharing&rdquo; of your personal
        information.
      </p>

      <p className="text-base mb-6">
        <strong>Troves does not sell your personal information.</strong> We
        also do not &ldquo;share&rdquo; it for cross-context behavioral
        advertising. We don&apos;t run ads, and we don&apos;t allow third-party
        advertising trackers.
      </p>

      <p className="text-base mb-6">
        The only optional data collection on Troves is Vercel Analytics,
        which records anonymized visit metrics — and only if you accepted
        the consent banner. You can revoke that consent anytime by clicking{" "}
        <em>Cookie settings</em> in the footer and selecting Reject.
      </p>

      <p className="text-base mb-10">
        For a full list of what we do collect and your other privacy rights,
        see the{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          Privacy Policy
        </Link>
        .
      </p>

      <p className="text-base">
        Questions or requests:{" "}
        <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
          mimimail@gmail.com
        </a>
      </p>
    </main>
  );
}
