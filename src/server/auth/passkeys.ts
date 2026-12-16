import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { db } from "../db/client";
import { authChallenges } from "../db/schema";
import { env } from "../env";
import { secureCookies } from "./session";

const CHALLENGE_COOKIE = "passkey_challenge";
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/** The relying party: the app domain and its origin. APP_PUBLIC_URL sets them in production. */
export async function relyingParty() {
  const url = env().APP_PUBLIC_URL;
  if (url) {
    const u = new URL(url);
    return { rpID: u.hostname, origin: u.origin, rpName: "Energie" };
  }
  const h = await headers();
  const host = h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return {
    rpID: host.split(":")[0],
    origin: `${proto}://${host}`,
    rpName: "Energie",
  };
}

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Keeps the challenge on the server. The cookie has only a random token. */
export async function saveChallenge(challenge: string, userId: number | null) {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  await db()
    .delete(authChallenges)
    .where(lt(authChallenges.expiresAt, new Date(now)));
  await db()
    .insert(authChallenges)
    .values({
      id: hash(token),
      challenge,
      userId,
      expiresAt: new Date(now + CHALLENGE_TTL_MS),
    });
  (await cookies()).set(CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "strict",
    path: "/",
    maxAge: CHALLENGE_TTL_MS / 1000,
  });
}

/** Returns the challenge one time and deletes it. Null when it is missing, old or of another user. */
export async function takeChallenge(userId: number | null) {
  const jar = await cookies();
  const token = jar.get(CHALLENGE_COOKIE)?.value;
  jar.delete(CHALLENGE_COOKIE);
  if (!token) return null;
  const [row] = await db()
    .delete(authChallenges)
    .where(
      and(
        eq(authChallenges.id, hash(token)),
        gt(authChallenges.expiresAt, new Date()),
      ),
    )
    .returning();
  if (!row || row.userId !== userId) return null;
  return row.challenge;
}

// Names of common passkey providers, from the community AAGUID list
// (github.com/passkeydeveloper/passkey-authenticator-aaguids). Only for display.
const providers: Record<string, string> = {
  "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4": "Google Password Manager",
  "fbfc3007-154e-4ecc-8c0b-6e020557d7bd": "iCloud Keychain",
  "dd4ec289-e01d-41c9-bb89-70fa845d4bf2": "iCloud Keychain",
  "08987058-cadc-4b81-b6e1-30de50dcbe96": "Windows Hello",
  "9ddd1817-af5a-4672-a2b9-3e3dd95000a9": "Windows Hello",
  "6028b017-b1d4-4c02-b4b3-afcdafc96bb2": "Windows Hello",
  "bada5566-a7aa-401f-bd96-45619a55120d": "1Password",
  "d548826e-79b4-db40-a3d8-11116f7e8349": "Bitwarden",
  "531126d6-e717-415c-9320-3d9aa6981239": "Dashlane",
  "adce0002-35bc-c60a-648b-0b25f1f05503": "Chrome on Mac",
  "53414d53-554e-4700-0000-000000000000": "Samsung Pass",
};

/** A display name for a new passkey. Null when the provider is not known. */
export function providerName(aaguid: string): string | null {
  return providers[aaguid] ?? null;
}
