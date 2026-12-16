// Browser helpers for passkeys. They use the native WebAuthn API.
// The polyfill loads only when the browser has WebAuthn but not the JSON helpers or getClientCapabilities.

type SignalApi = {
  signalUnknownCredential?: (o: {
    rpId: string;
    credentialId: string;
  }) => Promise<void>;
  signalAllAcceptedCredentials?: (o: {
    rpId: string;
    userId: string;
    allAcceptedCredentialIds: string[];
  }) => Promise<void>;
};

/** False when the browser has no WebAuthn. Else it loads the polyfill when necessary. */
export async function webAuthnReady(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return false;
  }
  const pkc = PublicKeyCredential as unknown as Record<string, unknown>;
  if (
    !pkc.parseCreationOptionsFromJSON ||
    !pkc.parseRequestOptionsFromJSON ||
    !pkc.getClientCapabilities ||
    !("toJSON" in PublicKeyCredential.prototype)
  ) {
    await import("webauthn-polyfills");
  }
  return true;
}

export async function clientCapabilities(): Promise<Record<string, boolean>> {
  try {
    return await PublicKeyCredential.getClientCapabilities();
  } catch {
    return {};
  }
}

function isBase64Url(value: string) {
  return (
    value.length > 0 && value.length % 4 !== 1 && /^[A-Za-z0-9_-]+$/.test(value)
  );
}

/** Tells the password manager that the server does not know this passkey. */
export async function signalUnknown(rpId: string, credentialId: string) {
  const api = PublicKeyCredential as unknown as SignalApi;
  if (!api.signalUnknownCredential || !isBase64Url(credentialId)) return;
  try {
    await api.signalUnknownCredential({ rpId, credentialId });
  } catch (error) {
    console.warn("signalUnknownCredential:", error);
  }
}

/** Tells the password manager which passkeys of the user the server still accepts. */
export async function signalAccepted(
  rpId: string,
  userId: string,
  ids: string[],
) {
  const api = PublicKeyCredential as unknown as SignalApi;
  if (!api.signalAllAcceptedCredentials) return;
  if (!rpId || !isBase64Url(userId) || !ids.every(isBase64Url)) return;
  try {
    await api.signalAllAcceptedCredentials({
      rpId,
      userId,
      allAcceptedCredentialIds: ids,
    });
  } catch (error) {
    console.warn("signalAllAcceptedCredentials:", error);
  }
}
