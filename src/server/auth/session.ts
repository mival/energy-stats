import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "../db/client";
import { sessions, type User, users } from "../db/schema";
import { env } from "../env";

const DAY_MS = 24 * 60 * 60 * 1000;

export function secureCookies() {
  return env().APP_PUBLIC_URL?.startsWith("https://") ?? false;
}

function cookieName() {
  // The __Host- prefix makes the browser refuse the cookie without HTTPS, a path of "/" and no domain.
  return secureCookies() ? "__Host-session" : "session";
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const ttlMs = env().SESSION_TTL_DAYS * DAY_MS;
  const expiresAt = new Date(Date.now() + ttlMs);
  await db()
    .insert(sessions)
    .values({ id: hashToken(token), userId, expiresAt });
  // Remove old sessions of all users. The table stays small.
  await db().delete(sessions).where(lt(sessions.expiresAt, new Date()));
  (await cookies()).set(cookieName(), token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(cookieName())?.value;
  if (token)
    await db()
      .delete(sessions)
      .where(eq(sessions.id, hashToken(token)));
  jar.delete(cookieName());
}

export type CurrentUser = Pick<
  User,
  "id" | "email" | "name" | "isAdmin" | "locale"
>;

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) return null;
  const rows = await db()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      isAdmin: users.isAdmin,
      locale: users.locale,
      expiresAt: sessions.expiresAt,
      sessionId: sessions.id,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.id, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const ttlMs = env().SESSION_TTL_DAYS * DAY_MS;
  // Extend the session when less than half of its time is left.
  if (row.expiresAt.getTime() - Date.now() < ttlMs / 2) {
    await db()
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + ttlMs) })
      .where(eq(sessions.id, row.sessionId));
  }
  const { expiresAt: _e, sessionId: _s, ...user } = row;
  return user;
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/");
  return user;
}
