"use client";

import { useConsent } from "./useConsent";

// Footer link that re-opens the consent banner so a visitor who already
// accepted or rejected can change their mind. Resets state to "unset",
// which causes <ConsentBanner /> to re-render itself.
export function CookieSettingsLink({ className }: { className?: string }) {
  const [, , reset] = useConsent();
  return (
    <button
      type="button"
      onClick={reset}
      className={className}
    >
      Cookie settings
    </button>
  );
}
