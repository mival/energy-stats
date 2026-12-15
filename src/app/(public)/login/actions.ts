"use server";

import { sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n";
import { LOCALE_COOKIE } from "@/i18n/server";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import {
  clearFailures,
  isBlocked,
  recordFailure,
} from "@/server/auth/rate-limit";
import { createSession, destroySession } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";

// A hash of a random password. Unknown emails take the same time as a wrong password.
const dummyHash = hashPassword("dummy-password-for-timing");

/** The client IP. The reverse proxy (Traefik in Dokploy) sets X-Real-Ip. */
async function clientIp() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return h.get("x-real-ip") ?? forwarded ?? "unknown";
}

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const limitKeys = [`email:${email.toLowerCase()}`, `ip:${await clientIp()}`];
  if (isBlocked(limitKeys)) redirect("/login?error=limit");
  const [user] = await db()
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${email})`)
    .limit(1);
  const ok = await verifyPassword(
    password,
    user?.passwordHash ?? (await dummyHash),
  );
  if (!user || !ok) {
    recordFailure(limitKeys);
    redirect("/login?error=1");
  }
  clearFailures(limitKeys);
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setGuestLocale(formData: FormData) {
  const locale = formData.get("locale");
  if (isLocale(locale)) {
    (await cookies()).set(LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }
  redirect("/login");
}
