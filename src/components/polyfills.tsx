"use client";

import { useEffect } from "react";

/** Loads polyfills only in browsers without the native feature. */
export function Polyfills() {
  useEffect(() => {
    // Invoker commands (command / commandfor) open the confirmation dialogs.
    if (!("commandForElement" in HTMLButtonElement.prototype)) {
      import("invokers-polyfill");
    }
    // Popover: the account menu and the tooltips.
    if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
      import("@oddbird/popover-polyfill");
    }
    // Interest invokers (interestfor) open the tooltips of icon buttons.
    if (!("interestForElement" in HTMLButtonElement.prototype)) {
      import("interestfor");
    }
  }, []);
  return null;
}
