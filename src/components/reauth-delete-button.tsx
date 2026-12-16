"use client";

import { type ComponentProps, useId, useRef, useState } from "react";
import {
  reauthOptions,
  reauthVerify,
} from "@/app/(app)/account/reauth-actions";
import { webAuthnReady } from "@/lib/webauthn-client";
import { Button, Input } from "./ui";

function invoke(command: string, target: string) {
  return { command, commandfor: target } as ComponentProps<"button">;
}

/**
 * A delete button for a place or a meter. Its modal dialog asks for the identity again:
 * the password, or a passkey of the user. Put it inside the <form> of the delete action.
 */
export function ReauthDeleteButton({
  label,
  message,
  hint,
  passwordLabel,
  passkeyLabel,
  passkeyFailed,
  cancelLabel,
  hasPasskey,
}: {
  label: string;
  message: string;
  hint: string;
  passwordLabel: string;
  passkeyLabel: string;
  passkeyFailed: string;
  cancelLabel: string;
  hasPasskey: boolean;
}) {
  const id = useId();
  const dialogId = `reauth-${id}`;
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function withPasskey() {
    setFailed(false);
    if (!(await webAuthnReady())) return setFailed(true);
    setBusy(true);
    try {
      const json = await reauthOptions();
      if (!json) return setFailed(true);
      const credential = (await navigator.credentials.get({
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
          json as unknown as PublicKeyCredentialRequestOptionsJSON,
        ),
      })) as PublicKeyCredential;
      if (await reauthVerify(credential.toJSON() as never)) {
        ref.current?.closest("form")?.requestSubmit();
      } else {
        setFailed(true);
      }
    } catch {
      // NotAllowedError = the user closed the passkey dialog.
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={ref}>
      <Button
        type="button"
        variant="danger"
        {...invoke("show-modal", dialogId)}
      >
        {label}
      </Button>
      <dialog
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        closedby="any"
        className="confirm-dialog m-auto w-[min(26rem,calc(100dvw-2rem))] rounded-lg border border-border bg-surface p-5 text-foreground"
      >
        <h1
          id={`${dialogId}-title`}
          className="mb-2 text-lg font-semibold text-balance"
        >
          {message}
        </h1>
        <p className="mb-3 text-sm text-muted">{hint}</p>
        {hasPasskey ? (
          <Button
            type="button"
            variant="secondary"
            className="mb-3 w-full"
            disabled={busy}
            onClick={withPasskey}
          >
            {passkeyLabel}
          </Button>
        ) : null}
        <label className="mb-1 block text-sm" htmlFor={`${dialogId}-password`}>
          {passwordLabel}
        </label>
        <Input
          id={`${dialogId}-password`}
          type="password"
          name="password"
          autoComplete="current-password"
          className="mb-3 w-full"
        />
        {failed ? (
          <p role="alert" className="mb-3 text-sm text-danger">
            {passkeyFailed}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            {...invoke("close", dialogId)}
            autoFocus
          >
            {cancelLabel}
          </Button>
          <Button type="submit" variant="danger" disabled={busy}>
            {label}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
