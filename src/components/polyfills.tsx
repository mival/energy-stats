"use client";

import { useEffect } from "react";

/** Loads polyfills only in browsers without the native feature. */
export function Polyfills() {
  useEffect(() => {
    // Invoker commands (command / commandfor) open the confirmation dialogs.
    if (!("commandForElement" in HTMLButtonElement.prototype)) {
      import("invokers-polyfill");
    }
  }, []);
  return null;
}
