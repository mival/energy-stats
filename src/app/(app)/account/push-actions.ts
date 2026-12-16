"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { pushSubscriptions } from "@/server/db/schema";
import { pushEnabled, sendPush } from "@/server/push";

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(2000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

/** Saves the push subscription of this device for the current user. */
export async function savePushSubscription(json: unknown): Promise<boolean> {
  const user = await requireUser();
  if (!pushEnabled()) return false;
  const data = subscriptionSchema.safeParse(json);
  if (!data.success) return false;
  const { endpoint, keys } = data.data;
  await db()
    .insert(pushSubscriptions)
    .values({ userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth },
    });
  return true;
}

/** Removes the push subscription of this device. */
export async function deletePushSubscription(endpoint: string) {
  const user = await requireUser();
  await db()
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, String(endpoint)),
        eq(pushSubscriptions.userId, user.id),
      ),
    );
}

/** Sends a test notification to all devices of the current user. Returns the number of devices. */
export async function sendTestPush(): Promise<number> {
  const user = await requireUser();
  const { t } = await getT();
  return sendPush([user.id], {
    title: t("push.testTitle"),
    body: t("push.testBody"),
    url: "/account",
  });
}
