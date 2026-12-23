import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Terms for using the Troves archive — plain English, short, no surprises.",
};

const LAST_UPDATED = "December 23, 2026";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 md:px-10 py-20 md:py-28 text-[#222] leading-[1.6]">
      <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
        Terms
      </p>
      <h1 className="text-4xl md:text-5xl font-normal leading-[1.1] tracking-tight mb-4">
        Terms of Use
      </h1>
      <p className="text-sm text-[#777] mb-12">Last updated: {LAST_UPDATED}</p>

      <section className="mb-12">
        <p>
          These terms govern your use of Troves. By using the site you
          accept them. If you don&apos;t, please don&apos;t use the site.
        </p>
      </section>

      <Section title="What Troves is">
        <p>
          Troves is a curated index of secondhand books available on eBay. It
          is not a store. We do not fulfill orders, hold inventory, or
          process payments. Every book links out to a third-party eBay
          listing where any transaction takes place.
        </p>
      </Section>

      <Section title="No warranty">
        <p>
          The site, its listings, prices, availability, and book metadata
          are provided &ldquo;as is.&rdquo; We don&apos;t guarantee accuracy,
          availability, or fitness for any purpose. Listings change on eBay
          constantly; cached information may be stale.
        </p>
      </Section>

      <Section title="Third-party links">
        <p>
          Troves links to eBay listings. Transactions there are governed by
          eBay&apos;s terms and policies, not ours. We may earn affiliate
          commissions on eBay Partner Network links (none configured yet;
          this term is here for future use). We do not endorse any
          particular seller.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p className="mb-4">
          Don&apos;t scrape the site at volumes that burden our eBay API
          quota, don&apos;t attempt to bypass the password gate, and don&apos;t
          use the site to harass or defame anyone.
        </p>
      </Section>

      <Section title="Intellectual property">
        <p>
          Site code is open source on GitHub. Book metadata and cover images
          are sourced from public eBay listings and belong to their
          respective owners. Troves&apos; own editorial choices — the curated
          list of names, the categorization, the design — are &copy; Mimi
          Kim.
        </p>
      </Section>

      <Section title="Takedown">
        <p>
          If a book link, cover image, bio text, or book summary should not appear here —
          because of rights, accuracy, or anything else — email{" "}
          <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
            mimimail@gmail.com
          </a>{" "}
          and we&apos;ll remove it promptly.
        </p>
      </Section>

      <Section title="Limitation of liability">
        <p>
          To the fullest extent allowed by law, Troves and its operator are
          not liable for indirect, incidental, or consequential damages
          arising from your use of the site, including transactions you
          undertake on eBay via links from Troves.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          We may update these terms. Material changes will be reflected in
          the &ldquo;Last updated&rdquo; date above.
        </p>
      </Section>

      <Section title="Privacy">
        <p>
          See the{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy Policy
          </Link>{" "}
          for how we handle data.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
            mimimail@gmail.com
          </a>
        </p>
      </Section>
    </main>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-12">
      <h2 className="text-xl font-medium mb-4 border-t border-black pt-6">
        {title}
      </h2>
      <div className="text-base">{children}</div>
    </section>
  );
}
