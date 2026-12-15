"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";

export async function setLocale(formData: FormData) {
  const user = await requireUser();
  const locale = formData.get("locale");
  if (isLocale(locale)) {
    await db().update(users).set({ locale }).where(eq(users.id, user.id));
  }
  revalidatePath("/", "layout");
  redirect("/account?saved=1");
}

export async function changePassword(formData: FormData) {
  const user = await requireUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("password") ?? "");
  if (next.length < 10 || next.length > 200) redirect("/account?error=invalid");
  const [row] = await db()
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id));
  if (!row || !(await verifyPassword(current, row.passwordHash))) {
    redirect("/account?error=password");
  }
  await db()
    .update(users)
    .set({ passwordHash: await hashPassword(next) })
    .where(eq(users.id, user.id));
  redirect("/account?saved=1");
}
