"use client";

import { type ComponentProps, type ReactNode, useId } from "react";
import { Button } from "./ui";

/** Invoker command attributes. React types do not list them yet, React passes them to the DOM. */
function invoke(command: string, target: string) {
  return { command, commandfor: target } as ComponentProps<"button">;
}

/**
 * A button that opens a native modal <dialog> to confirm a destructive action.
 * Put it inside the <form> of the action: the confirm button in the dialog submits that form.
 */
export function ConfirmButton({
  message,
  confirmLabel,
  cancelLabel,
  children,
  compact = false,
}: {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  children: ReactNode;
  compact?: boolean;
}) {
  const id = useId();
  const dialogId = `confirm-${id}`;
  const titleId = `${dialogId}-title`;
  return (
    <>
      <Button
        type="button"
        variant="danger"
        className={compact ? "px-2 py-0.5" : undefined}
        {...invoke("show-modal", dialogId)}
      >
        {children}
      </Button>
      <dialog
        id={dialogId}
        aria-labelledby={titleId}
        closedby="any"
        className="confirm-dialog m-auto w-[min(26rem,calc(100dvw-2rem))] rounded-lg border border-border bg-surface p-5 text-foreground"
      >
        <h1 id={titleId} className="mb-4 text-lg font-semibold text-balance">
          {message}
        </h1>
        <div className="flex flex-wrap justify-end gap-2">
          {/* type="button" with a command: closes the dialog, does not submit the form. */}
          <Button
            type="button"
            variant="secondary"
            {...invoke("close", dialogId)}
            autoFocus
          >
            {cancelLabel}
          </Button>
          <Button type="submit" variant="danger">
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
