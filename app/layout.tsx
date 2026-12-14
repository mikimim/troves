import type { Metadata } from "next";
import { Suspense } from "react";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { TopNav } from "./_components/TopNav";
import { ARCHITECT_ENTRIES } from "@/lib/architects";
import { readCachedNames } from "@/lib/discover";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Troves — an archive of architecture books",
  description:
    "An archive of architecture, design, and theory books — sourced live from eBay.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const cached = readCachedNames();
  const available = ARCHITECT_ENTRIES.filter((e) =>
    cached.has(e.name.toLowerCase()),
  );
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
      </body>
    </html>
  );
}
