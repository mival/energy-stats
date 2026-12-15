"use client";

import { useEffect } from "react";

/** URL parameters that only show a one-time message. */
const FLASH = ["saved", "error", "imported"];

/**
 * Removes the one-time message parameters from the address bar.
 * The message stays on the page, but a reload or a shared link does not show it again.
 */
export function ClearFlash() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const found = FLASH.filter((name) => url.searchParams.has(name));
    if (found.length === 0) return;
    for (const name of found) url.searchParams.delete(name);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  });
  return null;
}
