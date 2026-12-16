"use client";

import { useEffect, useState } from "react";

const KEY = "troves:adminMode";

// Simple localStorage-backed flag. When on, public pages render inline admin
// controls (e.g., the per-card Block button). Toggle lives on /admin.
export function useAdminMode(): [boolean, (v: boolean) => void] {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(localStorage.getItem(KEY) === "1");
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setEnabled(e.newValue === "1");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const set = (v: boolean) => {
    localStorage.setItem(KEY, v ? "1" : "0");
    setEnabled(v);
  };

  return [enabled, set];
}
