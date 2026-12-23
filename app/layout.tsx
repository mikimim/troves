import type { Metadata } from "next";
import { Suspense } from "react";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { TopNav } from "./_components/TopNav";
import { CollectionCTA } from "./_components/CollectionCTA";
import { ConsentBanner } from "./_components/ConsentBanner";
import { ConditionalAnalytics } from "./_components/ConditionalAnalytics";
import { CookieSettingsLink } from "./_components/CookieSettingsLink";
import { CollectibilityFooterKey } from "./_components/CollectibilityFooterKey";
import { ARCHITECT_ENTRIES } from "@/lib/architects";
import { readCachedNames, readPublication } from "@/lib/discover";
import {
  SITE_NAME,
  SITE_TAGLINE,
  SITE_URL,
  formatPublication,
} from "@/lib/site";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "optional",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "optional",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_NAME,
    template: `${SITE_NAME} | %s`,
  },
  description: SITE_TAGLINE,
  keywords: [
    "architecture books",
    "design books",
    "architecture theory",
    "architect monographs",
    "second-hand architecture books",
    "rare architecture books",
    "Troves",
  ],
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: `${SITE_NAME} — an archive of architecture books`,
    description: SITE_TAGLINE,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — an archive of architecture books`,
    description: SITE_TAGLINE,
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const cached = readCachedNames();
  const available = ARCHITECT_ENTRIES.filter((e) =>
    cached.has(e.name.toLowerCase()),
  );
  const publication = readPublication();
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        {/* Impact/AbeBooks site-ownership verification. Must be in the
            server-rendered <head> so Impact's crawler can detect it on
            every route, including /signin when the preview gate is on. */}
        <script
          type="text/javascript"
          dangerouslySetInnerHTML={{
            __html:
              "(function(i,m,p,a,c,t){c.ire_o=p;c[p]=c[p]||function(){(c[p].a=c[p].a||[]).push(arguments)};t=a.createElement(m);var z=a.getElementsByTagName(m)[0];t.async=1;t.src=i;z.parentNode.insertBefore(t,z)})('https://utt.impactcdn.com/P-A8510051-0187-46ba-9f03-4d668ee8d7f71.js','script','impactStat',document,window);impactStat('transformLinks');impactStat('trackImpression');",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-white text-[#111] font-[family-name:var(--font-sans)]">
        <Suspense fallback={null}>
          <TopNav architects={available} />
        </Suspense>
        {children}
        <CollectionCTA />
        <footer className="mt-auto border-t border-black">
          {/* Masthead line */}
          <div className="mx-auto max-w-7xl px-6 md:px-10 pt-10 pb-4">
            <div className="text-xs uppercase tracking-[0.3em] text-[#111]">
              {SITE_NAME}
              <span className="ml-3 text-[#9A9A9A]">
                {formatPublication(publication.volume, publication.publishedAt)}
              </span>
            </div>
          </div>

          <CollectibilityFooterKey />

          {/* Legal rail — links on the left, AI disclaimer aligned right
              with Cookie Settings on wider screens. */}
          <div className="mx-auto max-w-7xl px-6 md:px-10 pb-10 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-y-3 gap-x-8">
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-[11px] uppercase tracking-[0.3em] text-[#9A9A9A]">
              <Link href="/about" className="hover:text-black">
                About
              </Link>
              <Link href="/privacy" className="hover:text-black">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-black">
                Terms
              </Link>
              <Link href="/do-not-sell" className="hover:text-black">
                Do Not Sell or Share
              </Link>
              <CookieSettingsLink className="hover:text-black uppercase tracking-[0.3em]" />
            </div>
            <p className="text-[11px] italic text-[#9A9A9A] leading-[1.6] sm:text-right max-w-sm">
              Built and maintained with AI tools, under human review.
            </p>
          </div>
        </footer>
        <ConsentBanner />
        <ConditionalAnalytics />
      </body>
    </html>
  );
}
