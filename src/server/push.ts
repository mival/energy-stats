import "server-only";
import { eq, inArray } from "drizzle-orm";
import { sendNotification, type VapidDetails } from "web-push";
import { db } from "./db/client";
import { pushSubscriptions } from "./db/schema";
import { env } from "./env";

function vapid(): VapidDetails | null {
  const e = env();
  const subject = e.VAPID_SUBJECT ?? e.APP_PUBLIC_URL;
  if (!e.VAPID_PUBLIC_KEY || !e.VAPID_PRIVATE_KEY || !subject) return null;
  return {
    subject,
    publicKey: e.VAPID_PUBLIC_KEY,
    privateKey: e.VAPID_PRIVATE_KEY,
  };
}

/** True when the VAPID keys are set. Without them the app sends no push notification. */
export function pushEnabled(): boolean {
  return vapid() !== null;
}

/** The public key for PushManager.subscribe(). */
export function pushPublicKey(): string | null {
  return vapid()?.publicKey ?? null;
}

export type PushMessage = { title: string; body: string; url: string };

/**
 * Sends a notification to all devices of the users. It deletes the subscriptions that the push service
 * does not know any more (HTTP 404 or 410). Returns the number of devices that got it.
 */
export async function sendPush(
  userIds: number[],
  message: PushMessage,
): Promise<number> {
  const details = vapid();
  if (!details || userIds.length === 0) return 0;
  const list = await db()
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, userIds));
  let sent = 0;
  for (const s of list) {
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(message),
        { vapidDetails: details, TTL: 24 * 60 * 60, timeout: 10_000 },
      );
      sent++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await db()
          .delete(pushSubscriptions)
          .where(eq(pushSubscriptions.id, s.id));
      } else {
        console.warn("Push notification failed:", status ?? error);
      }
    }
  }
  return sent;
}
