"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { mailEnabled, sendMail } from "@/server/mail";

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

export async function setEmailReminders(formData: FormData) {
  const user = await requireUser();
  await db()
    .update(users)
    .set({ emailReminders: formData.get("emailReminders") === "on" })
    .where(eq(users.id, user.id));
  redirect("/account?saved=1");
}

export async function sendTestMail() {
  const user = await requireUser();
  if (!mailEnabled()) redirect("/account?error=mail");
  const { t } = await getT();
  try {
    await sendMail({
      to: user.email,
      subject: t("mail.testSubject"),
      text: `${t("mail.hello", { name: user.name })}\n\n${t("mail.testBody")}`,
    });
  } catch (error) {
    console.error("Test email failed:", error);
    redirect("/account?error=mail");
  }
  redirect("/account?mailSent=1");
}
