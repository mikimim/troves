import type { Metadata } from "next";
import { Suspense } from "react";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { TopNav } from "./_components/TopNav";
import { CollectionCTA } from "./_components/CollectionCTA";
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
      <body className="min-h-full flex flex-col bg-white text-[#111] font-[family-name:var(--font-sans)]">
        <Suspense fallback={null}>
          <TopNav architects={available} />
        </Suspense>
        {children}
        <CollectionCTA />
        <footer className="mt-auto border-t border-black">
          <div className="mx-auto max-w-7xl px-6 md:px-10 py-6 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
            <div className="text-xs uppercase tracking-[0.25em] text-[#555]">
              {SITE_NAME} ·{" "}
              {formatPublication(publication.volume, publication.publishedAt)}
            </div>
            <div className="text-[11px] italic text-[#777] leading-[1.5] sm:text-right">
              This website and its content are built and maintained with AI
              tools, under human review.
            </div>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
