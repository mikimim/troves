"use client";

import { useEffect, useState } from "react";
import { CONSENT_KEY, parseConsent, type ConsentState } from "@/lib/consent";

// Dispatched manually when the current tab writes/clears consent, since the
// native `storage` event only fires in OTHER tabs.
const SAME_TAB_EVENT = "troves:consent-changed";

export function useConsent(): [
  ConsentState,
  (next: Exclude<ConsentState, "unset">) => void,
  () => void,
] {
  const [state, setState] = useState<ConsentState>("unset");

  useEffect(() => {
    const read = () => setState(parseConsent(localStorage.getItem(CONSENT_KEY)));
    read();
    const onStorage = (e: StorageEvent) => {
      if (e.key === CONSENT_KEY) read();
    };
    const onSameTab = () => read();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SAME_TAB_EVENT, onSameTab);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SAME_TAB_EVENT, onSameTab);
    };
  }, []);

  const set = (next: Exclude<ConsentState, "unset">) => {
    localStorage.setItem(CONSENT_KEY, next);
    setState(next);
    window.dispatchEvent(new Event(SAME_TAB_EVENT));
  };

  const reset = () => {
    localStorage.removeItem(CONSENT_KEY);
    setState("unset");
    window.dispatchEvent(new Event(SAME_TAB_EVENT));
  };

  return [state, set, reset];
}
