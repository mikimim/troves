"use client";

import { Analytics } from "@vercel/analytics/next";
import { useConsent } from "./useConsent";

// Vercel Analytics only renders when the visitor has explicitly accepted
// via the consent banner. Default state ("unset") and "rejected" both
// result in no analytics tag being mounted — opt-in posture for GDPR.
export function ConditionalAnalytics() {
  const [state] = useConsent();
  if (state !== "accepted") return null;
  return <Analytics />;
}
