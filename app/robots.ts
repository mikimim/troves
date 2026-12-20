import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // When the whole site is password-gated, tell crawlers to stay out entirely
  // — Basic-auth 401s would already stop them, but making it explicit avoids
  // confusing index reports later.
  if (process.env.SITE_PASSWORD) {
    // Site is password-gated, but policy pages stay public and indexable so
    // crawlers (and prospective visitors) can review them before engaging.
    return {
      rules: [
        {
          userAgent: "*",
          allow: ["/privacy", "/terms", "/do-not-sell"],
          disallow: "/",
        },
      ],
      host: SITE_URL,
    };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/bookshelf"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
