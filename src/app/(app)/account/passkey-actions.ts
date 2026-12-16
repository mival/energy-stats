"use server";

import { randomBytes } from "node:crypto";
import {
  generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type RegistrationResponseJSON,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  providerName,
  relyingParty,
  saveChallenge,
  takeChallenge,
} from "@/server/auth/passkeys";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { passkeys, users } from "@/server/db/schema";

/** The WebAuthn user handle of the user. The app makes a random one at the first passkey. */
async function passkeyUserId(userId: number): Promise<string> {
  const [row] = await db()
    .select({ passkeyUserId: users.passkeyUserId })
    .from(users)
    .where(eq(users.id, userId));
  if (row?.passkeyUserId) return row.passkeyUserId;
  const id = randomBytes(32).toString("base64url");
  await db()
    .update(users)
    .set({ passkeyUserId: id })
    .where(eq(users.id, userId));
  return id;
}

export async function passkeyRegistrationOptions(): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const user = await requireUser();
  const { rpID, rpName } = await relyingParty();
  const existing = await db()
    .select({ id: passkeys.id, transports: passkeys.transports })
    .from(passkeys)
    .where(eq(passkeys.userId, user.id));
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: user.email,
    userDisplayName: user.name,
    userID: isoBase64URL.toBuffer(await passkeyUserId(user.id)),
    attestationType: "none",
    // No authenticatorAttachment: the settings page also permits security keys.
    authenticatorSelection: {
      residentKey: "required",
      requireResidentKey: true,
      userVerification: "preferred",
    },
    excludeCredentials: existing.map((p) => ({
      id: p.id,
      transports: p.transports,
    })),
  });
  await saveChallenge(options.challenge, user.id);
  return options;
}

export async function registerPasskey(
  response: RegistrationResponseJSON,
): Promise<boolean> {
  const user = await requireUser();
  const challenge = await takeChallenge(user.id);
  if (!challenge) return false;
  const { rpID, origin } = await relyingParty();
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
    if (!result.verified) return false;
    const info = result.registrationInfo;
    await db()
      .insert(passkeys)
      .values({
        id: info.credential.id,
        userId: user.id,
        publicKey: Buffer.from(info.credential.publicKey),
        counter: info.credential.counter,
        deviceType: info.credentialDeviceType,
        backedUp: info.credentialBackedUp,
        transports: info.credential.transports ?? [],
        aaguid: info.aaguid,
        name: providerName(info.aaguid) ?? "Passkey",
      });
  } catch (error) {
    console.warn("Passkey registration failed:", error);
    return false;
  }
  revalidatePath("/account");
  return true;
}

export async function renamePasskey(formData: FormData) {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 100);
  if (name) {
    await db()
      .update(passkeys)
      .set({ name })
      .where(
        and(
          eq(passkeys.id, String(formData.get("id") ?? "")),
          eq(passkeys.userId, user.id),
        ),
      );
  }
  redirect("/account?saved=1#passkeys");
}

export async function deletePasskey(formData: FormData) {
  const user = await requireUser();
  await db()
    .delete(passkeys)
    .where(
      and(
        eq(passkeys.id, String(formData.get("id") ?? "")),
        eq(passkeys.userId, user.id),
      ),
    );
  redirect("/account?saved=1#passkeys");
}
