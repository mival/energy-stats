"use client";

import { type ComponentProps, type ReactNode, useId } from "react";
import { Icon, type IconName, iconControl, Tooltip } from "./icons";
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
  icon,
}: {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** The button text. With an icon, it is the accessible name and the tooltip. */
  children: ReactNode;
  /** Show only this icon on the button. */
  icon?: IconName;
}) {
  const id = useId();
  const dialogId = `confirm-${id}`;
  const titleId = `${dialogId}-title`;
  const tip = `${dialogId}-tip`;
  return (
    <>
      {icon ? (
        <>
          <button
            type="button"
            aria-label={String(children)}
            className={`${iconControl} cursor-pointer hover:text-danger`}
            {...invoke("show-modal", dialogId)}
            {...({ interestfor: tip } as ComponentProps<"button">)}
          >
            <Icon name={icon} />
          </button>
          <Tooltip id={tip}>{String(children)}</Tooltip>
        </>
      ) : (
        <Button
          type="button"
          variant="danger"
          {...invoke("show-modal", dialogId)}
        >
          {children}
        </Button>
      )}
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
