// Canonical absolute site URL. NEXT_PUBLIC_SITE_URL overrides everything
// (set it once you move to troves.app). Otherwise Vercel provides VERCEL_URL
// on every deploy. Falls back to localhost for dev.
export const SITE_URL: string = (() => {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
})();

export const SITE_NAME = "Troves";
export const SITE_TAGLINE =
  "An archive of architecture, design, and theory books.";

/**
 * Feature flag to show/hide collectibility ratings site-wide.
 * Set to `true` once AbeBooks data is available.
 */
export const SHOW_COLLECTIBILITY = false;

export function formatPublishedDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

// "Vol. 3 · Dec 20, 2026" (or "Vol. 1" while waiting on a first issue).
export function formatPublication(
  volume: number,
  publishedAt: string | null,
): string {
  const date = formatPublishedDate(publishedAt);
  return date ? `Vol. ${volume} · ${date}` : `Vol. ${volume}`;
}
