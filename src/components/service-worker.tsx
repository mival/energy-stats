"use client";

import { useEffect } from "react";

/** Registers the service worker. With `clearPages`, it also removes the offline copies of the pages. */
export function ServiceWorker({
  clearPages = false,
}: {
  clearPages?: boolean;
}) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async () => {
        if (!clearPages) return;
        const registration = await navigator.serviceWorker.ready;
        registration.active?.postMessage("clear-pages");
      })
      .catch((error) => console.warn("Service worker:", error));
  }, [clearPages]);
  return null;
}
