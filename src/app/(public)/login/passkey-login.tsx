"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import {
  clientCapabilities,
  signalUnknown,
  webAuthnReady,
} from "@/lib/webauthn-client";
import {
  type PasskeyLoginResult,
  passkeyLogin,
  passkeyLoginOptions,
} from "./passkey-actions";

type Labels = {
  button: string;
  failed: string;
  unknown: string;
  limit: string;
};

/**
 * Login with a passkey: autofill in the email field (conditional mediation) and a button.
 * The button shows only in browsers with WebAuthn.
 */
export function PasskeyLogin({ labels }: { labels: Labels }) {
  const [supported, setSupported] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const autofill = useRef<AbortController | null>(null);

  async function run(mediation?: "conditional") {
    const json = await passkeyLoginOptions();
    const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(
      json as unknown as PublicKeyCredentialRequestOptionsJSON,
    );
    const controller = new AbortController();
    if (mediation) autofill.current = controller;
    let credential: PublicKeyCredential;
    try {
      credential = (await navigator.credentials.get({
        publicKey,
        signal: controller.signal,
        mediation,
      })) as PublicKeyCredential;
    } catch (error) {
      // NotAllowedError = the user closed the dialog. AbortError = the app stopped the request.
      if (!(error instanceof DOMException)) console.error(error);
      return false;
    }
    setBusy(true);
    const encoded = credential.toJSON();
    let result: PasskeyLoginResult;
    try {
      result = await passkeyLogin(encoded as never);
    } catch {
      result = "failed";
    }
    setBusy(false);
    if (result === "ok") {
      window.location.assign("/");
      return true;
    }
    if (result === "unknown" && json.rpId) {
      await signalUnknown(json.rpId, encoded.id);
    }
    setMessage(labels[result]);
    return false;
  }

  async function startAutofill() {
    const caps = await clientCapabilities();
    if (caps.conditionalGet) run("conditional");
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: start the autofill one time on load.
  useEffect(() => {
    webAuthnReady().then((ok) => {
      setSupported(ok);
      if (ok) startAutofill();
    });
    return () => autofill.current?.abort();
  }, []);

  if (!supported) return null;
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          // Stop the autofill request first. A browser permits only one request.
          autofill.current?.abort();
          setMessage("");
          const ok = await run();
          if (!ok) startAutofill();
        }}
      >
        {labels.button}
      </Button>
      {message ? (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}
    </div>
  );
}
