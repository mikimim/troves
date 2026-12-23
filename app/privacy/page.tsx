import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What Troves collects, why, who processes it, and your rights under GDPR, CCPA, and COPPA.",
};

const LAST_UPDATED = "December 23, 2026";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 md:px-10 py-20 md:py-28 text-[#222] leading-[1.6]">
      <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
        Privacy
      </p>
      <h1 className="text-4xl md:text-5xl font-normal leading-[1.1] tracking-tight mb-4">
        Privacy Policy
      </h1>
      <p className="text-sm text-[#777] mb-12">Last updated: {LAST_UPDATED}</p>

      <section className="mb-12">
        <p className="text-base mb-4">
          Troves is a small, personal publication cataloguing secondhand
          architecture, design, and theory books. This page explains, in
          plain English, what we collect, why, who it&apos;s shared with, and
          what you can ask us to do with it.
        </p>
        <p className="text-base">
          If you have questions or want to exercise your rights, email{" "}
          <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
            mimimail@gmail.com
          </a>
          . We respond within 30 days.
        </p>
      </section>

      <Section title="Who we are">
        <p>
          Troves is operated by Mimi Kim as an independent project. Contact:{" "}
          <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
            mimimail@gmail.com
          </a>
          .
        </p>
      </Section>

      <Section title="What we collect">
        <p className="mb-4">
          We only collect what&apos;s needed to operate the site. There are no
          user accounts and no tracking that follows you across other sites.
        </p>
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <strong>Sign-in cookie</strong> (essential) — a cookie named
            <code className="font-[family-name:var(--font-mono)] text-[13px] bg-[#F2F2F2] px-1.5 mx-1">troves_auth</code>
            that keeps you signed in during the preview. It contains a hash
            derived from the preview password, not your password itself.
            Cleared when you clear your browser or on the next password
            rotation.
          </li>
          <li>
            <strong>Analytics</strong> (optional, off by default) — if you
            accept, we load Vercel Analytics, which records anonymized page
            views, referrer, device type, and approximate country. No
            cookies are set, and IP addresses are not stored. If you reject,
            or ignore the banner, no analytics tag is loaded at all.
          </li>
          <li>
            <strong>Bookshelf / Admin mode</strong> (functional, local only)
            — the Bookshelf feature stores your saved books in your
            browser&apos;s localStorage. Admin mode (if you use it) stores a
            similar flag. Both stay on your device and never reach our
            servers.
          </li>
          <li>
            <strong>Email you send us</strong> — if you email{" "}
            <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
              mimimail@gmail.com
            </a>
            , we receive your email address and message contents via Gmail.
          </li>
        </ul>
      </Section>

      <Section title="Why we collect it (legal basis under GDPR)">
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <strong>Sign-in cookie</strong>: legitimate interest — required
            to operate a password-gated preview.
          </li>
          <li>
            <strong>Analytics</strong>: consent — loaded only when you click
            Accept on the banner.
          </li>
          <li>
            <strong>Email you send</strong>: legitimate interest — to reply
            to you.
          </li>
        </ul>
      </Section>

      <Section title="Who processes it (sub-processors)">
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <strong>Vercel</strong> — hosting, bandwidth logs (retained ~30
            days for abuse protection), and Vercel Analytics (only if you
            accept).
          </li>
          <li>
            <strong>GitHub</strong> — code and curated book catalogue are
            open-source on GitHub.
          </li>
          <li>
            <strong>xAI</strong> — if a Wikipedia summary isn&apos;t available
            for an architect, the site may call xAI&apos;s Grok API to generate
            a short bio. The same API may also write a short book summary from
            retrieved bibliographic facts. No visitor data is sent — only the
            architect&apos;s name, or the book&apos;s title, catalogue name,
            and author, publisher, year, and ISBN when those fields are known.
          </li>
          <li>
            <strong>Open Library</strong> — book pages may look up public
            bibliographic records by ISBN or title and author so summaries stay
            grounded in published metadata.
          </li>
          <li>
            <strong>Google Books</strong> — book pages may look up public
            volume metadata by ISBN or title and author for the same summaries.
          </li>
          <li>
            <strong>eBay</strong> — book links point to live eBay listings.
            Once you click through, eBay&apos;s own privacy policy applies.
          </li>
          <li>
            <strong>Google (Gmail)</strong> — processes emails you send to
            our contact address.
          </li>
        </ul>
      </Section>

      <Section title="Your rights">
        <p className="mb-4">
          Depending on where you live, you have some or all of the following
          rights. We honor them regardless of jurisdiction:
        </p>
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <strong>Know / access</strong> — ask what we have about you.
          </li>
          <li>
            <strong>Delete</strong> — ask us to delete it.
          </li>
          <li>
            <strong>Correct</strong> — ask us to fix inaccuracies.
          </li>
          <li>
            <strong>Portability</strong> — ask for a copy in a portable
            format.
          </li>
          <li>
            <strong>Withdraw consent</strong> — change your analytics choice
            anytime via <em>Cookie settings</em> in the footer.
          </li>
          <li>
            <strong>Object / restrict processing</strong>.
          </li>
          <li>
            <strong>Non-discrimination</strong> — we won&apos;t treat you
            differently for exercising these rights.
          </li>
          <li>
            <strong>Lodge a complaint</strong> with your local data
            protection authority.
          </li>
        </ul>
        <p className="mt-4">
          To exercise any of these, email{" "}
          <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
            mimimail@gmail.com
          </a>
          . We may need to verify your identity first.
        </p>
      </Section>

      <Section title="California residents (CCPA/CPRA)">
        <p className="mb-4">
          California residents have the rights listed above. Troves does{" "}
          <strong>not sell or share</strong> personal information for
          cross-context behavioral advertising. We do not use personal
          information for profiling in ways that produce legal or similarly
          significant effects. See also our{" "}
          <Link href="/do-not-sell" className="underline underline-offset-2">
            Do Not Sell or Share
          </Link>{" "}
          page.
        </p>
        <p>
          Authorized agents may submit requests on your behalf by emailing
          us with documented permission.
        </p>
      </Section>

      <Section title="Children (COPPA)">
        <p className="mb-4">
          Troves is not directed at children under 13, and we do not
          knowingly collect personal information from children under 13. If
          you are a parent or guardian and believe your child has provided
          us with personal information, email{" "}
          <a href="mailto:mimimail@gmail.com" className="underline underline-offset-2">
            mimimail@gmail.com
          </a>{" "}
          and we will delete it promptly.
        </p>
      </Section>

      <Section title="International transfers">
        <p>
          Vercel and our other processors may store or process data in the
          United States and other countries. For EU/UK visitors, Vercel and
          similar providers rely on Standard Contractual Clauses to safeguard
          transfers.
        </p>
      </Section>

      <Section title="Data retention">
        <p>
          Sign-in cookies last up to 30 days or until you clear them.
          Analytics records (if you accepted) are retained by Vercel per
          their published policy — currently rolling windows of up to 12
          months. Emails you send live in Gmail indefinitely unless you ask
          us to delete them.
        </p>
      </Section>

      <Section title="Security">
        <p>
          The site runs over HTTPS. Admin access is additionally
          password-gated and only writes to our local development
          environment, not to the production hosting provider.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          We may update this policy. Material changes will be reflected in
          the &ldquo;Last updated&rdquo; date above and, when meaningful, in
          the consent banner.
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
