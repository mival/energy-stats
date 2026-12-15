"use client";

import type { ReactNode } from "react";
import { Button } from "./ui";

/** A submit button that asks for confirmation first. */
export function ConfirmButton({
  message,
  children,
  compact = false,
}: {
  message: string;
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <Button
      variant="danger"
      className={compact ? "px-2 py-0.5" : undefined}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
