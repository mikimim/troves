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
  "An archive of architecture, design, and theory books — sourced live from eBay.";
