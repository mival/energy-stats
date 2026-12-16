import "server-only";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { users } from "../db/schema";
import { verifyPassword } from "./password";
import { clearFailures, isBlocked, recordFailure } from "./rate-limit";
import {
  type CurrentUser,
  markReauthenticated,
  recentlyReauthenticated,
} from "./session";

/**
 * Checks the identity before a destructive action.
 * It is true after a passkey confirmation in the last 5 minutes, or with the correct password of the user.
 */
export async function confirmIdentity(
  user: CurrentUser,
  password: FormDataEntryValue | null,
): Promise<boolean> {
  if (await recentlyReauthenticated()) return true;
  if (typeof password !== "string" || password === "") return false;
  const keys = [`reauth:${user.id}`];
  if (isBlocked(keys)) return false;
  const [row] = await db()
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id));
  if (!row || !(await verifyPassword(password, row.passwordHash))) {
    recordFailure(keys);
    return false;
  }
  clearFailures(keys);
  await markReauthenticated();
  return true;
}
