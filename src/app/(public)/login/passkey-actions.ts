"use server";

import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  type PublicKeyCredentialRequestOptionsJSON,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { eq } from "drizzle-orm";
import { clientIp } from "@/server/auth/client-ip";
import {
  relyingParty,
  saveChallenge,
  takeChallenge,
} from "@/server/auth/passkeys";
import {
  clearFailures,
  isBlocked,
  recordFailure,
} from "@/server/auth/rate-limit";
import { createSession } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { passkeys } from "@/server/db/schema";

/** Options for a login with a discoverable passkey. The user does not type the email first. */
export async function passkeyLoginOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const { rpID } = await relyingParty();
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: [],
    userVerification: "preferred",
  });
  await saveChallenge(options.challenge, null);
  return options;
}

export type PasskeyLoginResult = "ok" | "unknown" | "failed" | "limit";

/** Checks the signed challenge and starts a session. "unknown" = the server does not have this passkey. */
export async function passkeyLogin(
  response: AuthenticationResponseJSON,
): Promise<PasskeyLoginResult> {
  const limitKeys = [`ip:${await clientIp()}`];
  if (isBlocked(limitKeys)) return "limit";
  const challenge = await takeChallenge(null);
  if (!challenge || typeof response?.id !== "string") {
    recordFailure(limitKeys);
    return "failed";
  }
  const [passkey] = await db()
    .select()
    .from(passkeys)
    .where(eq(passkeys.id, response.id));
  if (!passkey) {
    recordFailure(limitKeys);
    return "unknown";
  }
  const { rpID, origin } = await relyingParty();
  let verified = false;
  let newCounter = passkey.counter;
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      // The options ask for "preferred". Authenticators without a screen lock must work too.
      requireUserVerification: false,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: passkey.transports as AuthenticatorTransport[],
      },
    });
    verified = result.verified;
    newCounter = result.authenticationInfo.newCounter;
  } catch (error) {
    console.warn("Passkey login failed:", error);
  }
  if (!verified) {
    recordFailure(limitKeys);
    return "failed";
  }
  clearFailures(limitKeys);
  await db()
    .update(passkeys)
    .set({ counter: newCounter, lastUsedAt: new Date() })
    .where(eq(passkeys.id, passkey.id));
  await createSession(passkey.userId);
  return "ok";
}
