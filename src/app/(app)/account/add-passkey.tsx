"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import {
  clientCapabilities,
  signalAccepted,
  signalUnknown,
  webAuthnReady,
} from "@/lib/webauthn-client";
import { passkeyRegistrationOptions, registerPasskey } from "./passkey-actions";

type Labels = { add: string; exists: string; failed: string; added: string };

/** Creates a passkey for the logged-in user. Hidden in browsers without WebAuthn. */
export function AddPasskey({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [supported, setSupported] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    webAuthnReady().then(async (ok) => {
      if (!ok) return;
      const caps = await clientCapabilities();
      // A security key also works without a platform authenticator, so hybrid or a key is enough.
      setSupported(
        caps.passkeyPlatformAuthenticator !== false ||
          caps.hybridTransport === true,
      );
    });
  }, []);

  async function add() {
    setMessage("");
    setBusy(true);
    try {
      const json = await passkeyRegistrationOptions();
      const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(
        json as unknown as PublicKeyCredentialCreationOptionsJSON,
      );
      let credential: PublicKeyCredential;
      try {
        credential = (await navigator.credentials.create({
          publicKey,
        })) as PublicKeyCredential;
      } catch (error) {
        if (
          error instanceof DOMException &&
          error.name === "InvalidStateError"
        ) {
          setMessage(labels.exists);
        }
        // NotAllowedError = the user closed the dialog. No message.
        return;
      }
      const encoded = credential.toJSON();
      let ok = false;
      try {
        ok = await registerPasskey(encoded as never);
      } catch {
        ok = false;
      }
      if (!ok) {
        await signalUnknown(json.rp.id ?? "", encoded.id);
        setMessage(labels.failed);
        return;
      }
      setMessage(labels.added);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (!supported) return null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button type="button" variant="secondary" disabled={busy} onClick={add}>
          {labels.add}
        </Button>
      </div>
      {message ? (
        <p role="status" className="text-sm text-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}

/** Keeps the password manager in step with the passkeys on the server. */
export function PasskeySync({
  rpId,
  userId,
  ids,
}: {
  rpId: string;
  userId: string;
  ids: string[];
}) {
  const key = ids.join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: key holds the list of ids.
  useEffect(() => {
    webAuthnReady().then((ok) => {
      if (ok) signalAccepted(rpId, userId, ids);
    });
  }, [rpId, userId, key]);
  return null;
}
