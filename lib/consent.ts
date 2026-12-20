// Shared constants for the consent banner + analytics gate. Consent is
// stored in localStorage only — no cookie, no server round-trip — so this
// module is safe for both client and server imports.

export const CONSENT_KEY = "troves:consent";

export type ConsentState = "accepted" | "rejected" | "unset";

export function parseConsent(raw: string | null): ConsentState {
  if (raw === "accepted" || raw === "rejected") return raw;
  return "unset";
}
