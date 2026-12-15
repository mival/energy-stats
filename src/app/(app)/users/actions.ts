"use server";

import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword } from "@/server/auth/password";
import { requireAdmin } from "@/server/auth/session";
import { parseId } from "@/server/data/access";
import { db } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";

const password = z.string().min(10).max(200);

export async function createUser(formData: FormData) {
  await requireAdmin();
  const data = z
    .object({
      email: z.email().trim().max(200),
      name: z.string().trim().min(1).max(200),
      password,
      isAdmin: z.boolean(),
    })
    .safeParse({
      email: String(formData.get("email") ?? ""),
      name: String(formData.get("name") ?? ""),
      password: String(formData.get("password") ?? ""),
      isAdmin: formData.get("isAdmin") === "on",
    });
  if (!data.success) redirect("/users?error=invalid");
  const [existing] = await db()
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${data.data.email})`)
    .limit(1);
  if (existing) redirect("/users?error=exists");
  await db()
    .insert(users)
    .values({
      email: data.data.email,
      name: data.data.name,
      isAdmin: data.data.isAdmin,
      passwordHash: await hashPassword(data.data.password),
    });
  redirect("/users?saved=1");
}

export async function resetPassword(formData: FormData) {
  await requireAdmin();
  const userId = parseId(formData.get("userId"));
  const parsed = password.safeParse(String(formData.get("password") ?? ""));
  if (!parsed.success) redirect("/users?error=invalid");
  await db()
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data) })
    .where(eq(users.id, userId));
  // Log out the user on all devices.
  await db().delete(sessions).where(eq(sessions.userId, userId));
  redirect("/users?saved=1");
}

export async function deleteUser(formData: FormData) {
  const admin = await requireAdmin();
  const userId = parseId(formData.get("userId"));
  if (userId === admin.id) redirect("/users?error=self");
  await db().delete(users).where(eq(users.id, userId));
  redirect("/users?saved=1");
}
