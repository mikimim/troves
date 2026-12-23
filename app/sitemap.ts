import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { CATEGORIES } from "@/lib/architects";
import { readDiscoverCache } from "@/lib/discover";
import { bookHref } from "@/lib/book-href";

export default function sitemap(): MetadataRoute.Sitemap {
  const cache = readDiscoverCache();
  const now = new Date();

  const staticUrls: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/discover`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];

  const categoryUrls: MetadataRoute.Sitemap = CATEGORIES.map((cat) => ({
    url: `${SITE_URL}/discover?category=${encodeURIComponent(cat)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  // One browse page per architect that has at least one cached book.
  const nameSet = new Set<string>();
  for (const e of cache) nameSet.add(e.name);
  const architectUrls: MetadataRoute.Sitemap = Array.from(nameSet).map((name) => ({
    url: `${SITE_URL}/browse?q=${encodeURIComponent(name)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.6,
  }));

  // One detail page per cached book.
  const bookUrls: MetadataRoute.Sitemap = cache.map((e) => ({
    url: `${SITE_URL}${bookHref(e.slug, e.name)}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [...staticUrls, ...categoryUrls, ...architectUrls, ...bookUrls];
}
