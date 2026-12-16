// Shared constants + session-token derivation used by both the middleware
// (Edge runtime) and the /signin server action (Node). Kept dependency-free
// so the Edge runtime can import it.

export const AUTH_COOKIE_NAME = "troves_auth";
// 30 days — long enough that friends don't have to re-enter, short enough
// that rotating SITE_PASSWORD meaningfully invalidates sessions.
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

// Deterministic SHA-256 of the password plus a scheme tag. Changing
// SITE_PASSWORD on the server automatically invalidates every outstanding
// cookie (the derived token changes). Using Web Crypto so the same code
// runs in Edge middleware and Node server actions.
export async function sessionToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`troves-v1:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
