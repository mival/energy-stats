"use server";

import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  type PublicKeyCredentialRequestOptionsJSON,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { and, eq } from "drizzle-orm";
import {
  relyingParty,
  saveChallenge,
  takeChallenge,
} from "@/server/auth/passkeys";
import { markReauthenticated, requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { passkeys } from "@/server/db/schema";

/** Options to confirm the identity with one of the passkeys of the user. Null when the user has none. */
export async function reauthOptions(): Promise<PublicKeyCredentialRequestOptionsJSON | null> {
  const user = await requireUser();
  const list = await db()
    .select({ id: passkeys.id, transports: passkeys.transports })
    .from(passkeys)
    .where(eq(passkeys.userId, user.id));
  if (list.length === 0) return null;
  const { rpID } = await relyingParty();
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: list.map((p) => ({
      id: p.id,
      transports: p.transports as AuthenticatorTransport[],
    })),
    // A destructive action: the authenticator must check the user (PIN, fingerprint, face).
    userVerification: "required",
  });
  await saveChallenge(options.challenge, user.id);
  return options;
}

/** Checks the signed challenge. On success, deletes are allowed in this session for 5 minutes. */
export async function reauthVerify(
  response: AuthenticationResponseJSON,
): Promise<boolean> {
  const user = await requireUser();
  const challenge = await takeChallenge(user.id);
  if (!challenge || typeof response?.id !== "string") return false;
  const [passkey] = await db()
    .select()
    .from(passkeys)
    .where(and(eq(passkeys.id, response.id), eq(passkeys.userId, user.id)));
  if (!passkey) return false;
  const { rpID, origin } = await relyingParty();
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: passkey.transports as AuthenticatorTransport[],
      },
    });
    if (!result.verified) return false;
    await db()
      .update(passkeys)
      .set({
        counter: result.authenticationInfo.newCounter,
        lastUsedAt: new Date(),
      })
      .where(eq(passkeys.id, passkey.id));
  } catch (error) {
    console.warn("Passkey confirmation failed:", error);
    return false;
  }
  await markReauthenticated();
  return true;
}
